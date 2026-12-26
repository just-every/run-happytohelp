import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {startBuiltApp} from '../helpers/support-week/built-app.mjs'
import {connectZendesk,keptDesk} from './kept-desk.mjs'
import {playedFreshdesk} from './played-freshdesk.mjs'
import {playedZendesk} from './played-zendesk.mjs'

// After rer build on Linux with cc, run node --test tests/outside-desk/correction-identity.mjs.
// The emitted Worker runs its own queue and scheduled handler against the same clock as the played desk.
const day=86400000,learnName='happytohelp.outside_desk.learn'
async function until(check,what){
 for(let i=0;i<500;i++){
  if(await check())return
  await delay(20)
 }
 assert.fail('Timed out waiting for '+what)
}

const history=app=>app.sql('SELECT id,target_id,result_json FROM h2h_agent_operations WHERE tool=? ORDER BY id',learnName)
const receipts=app=>app.sql(`SELECT decision_id,expires_at FROM agent_door_calls
 WHERE decision_id IN (SELECT id FROM h2h_agent_operations WHERE tool=?) ORDER BY decision_id`,learnName)

// Only local write ids in the native result. Neither learn nor operations.read projects them.
async function checkRecord(f,records,result,writes){
 const {operation:id}=result,record=records.find(row=>row.id===id)
 assert.equal(record.target_id,result.rule.ticket)
 const saved=JSON.parse(record.result_json)
 assert.deepEqual(Object.keys(saved),['corrections'])
 assert.deepEqual(saved.corrections.toSorted(),writes.toSorted())
 const {operation}=await f.call('operations.read',{id})
 assert.equal(operation.id,id)
 assert.ok(!('result_json' in operation))
 for(const write of writes)assert.ok(!JSON.stringify([result,operation]).includes(write))
}

for(const [vendor,play] of [['Zendesk',playedZendesk],['Freshdesk',playedFreshdesk]])test(vendor+' retires just the corrections settled at learn',async t=>{
 const played=play({open:2,pending:0,closed:0}),f=await keptDesk({played,startWith:startBuiltApp}),{app,tool,page}=f
 const looked=async()=> (await app.first('SELECT looked_at FROM outside_desks')).looked_at
 const refresh=async()=>{
  const before=await looked()
  await page('/look',{method:'POST'})
  await until(async()=>await looked()>before,'desk refresh')
 }
 try{
  if(vendor==='Zendesk')await connectZendesk(f,played)
  else await page('/freshdesk/connect',{body:{account:played.account,key:played.key}})
  await until(looked,'connection')
  const tickets=Object.values(await f.waiting()).map(({id,number})=>({id,number,writes:[],key:randomUUID(),lesson:{id,rule:'Offer an exchange.'}}))
  assert.equal(tickets.length,2)
  const [overlap,control]=tickets
  const corrections=async()=> (await tool('list')).corrections
  const perTicket=rows=>tickets.map(({id})=>rows.filter(row=>row.id===id).length)
  const correct=async(content,sent)=>{
   for(const {id,number,writes} of tickets){
    if(writes.length)played.customerWrites(number,'And the next parcel?')
    const {ticket:{last_message_id,revision}}=await tool('read',{id})
    const {draft,operation}=await tool('draft',{id,last_message_id,revision,content,rests_on:{answers:[],rules:[]}})
    assert.equal(draft?.state,'written')
    writes.push(operation)
    played.staffAnswers(number,sent)
   }
  }
  await correct('Please send back the lamp.','Please send back the lamp for exchange.')
  await refresh()
  await correct('Keep the box.','We will exchange it.')
  await refresh()
  const last='We cover the return postage.'
  await correct('Please pay the return postage.',last)

  // One refresh for both tickets. Hold a thread at the network edge until one learn has committed.
  const answer=played.answers,release=Promise.withResolvers()
  let reading=false
  played.answers=async request=>{
   const response=await answer(request)
   if(new URL(request.url).pathname.endsWith('/tickets/'+overlap.number+(vendor==='Zendesk'?'/comments.json':'/conversations'))){
    reading=true
    await release.promise
   }
   return response
  }
  const learn=async ticket=>{
   ticket.learned=await tool('learn',ticket.lesson,ticket.key)
   assert.equal(ticket.learned.rule?.ticket,ticket.id)
  }
  const start=Date.now(),pending=refresh()
  try{
   await until(()=>reading,'third reply')
   assert.deepEqual(perTicket(await corrections()),[2,2])
   await learn(overlap)
  }finally{
   release.resolve()
   played.answers=answer
   await pending
  }
  assert.deepEqual(perTicket(await corrections()),[3,3])
  await learn(control)
  const counts=(await tool('report')).drafts
  assert.deepEqual([counts.written,counts.sent_changed,counts.thrown_away],[6,4,2])
  const remove=async result=>page('/rules/'+result.rule.id,{method:'DELETE'})
  for(const ticket of tickets){
   const times=await app.first('SELECT w.outcome_at,o.at FROM outside_writes w JOIN h2h_agent_operations o ON o.id=? WHERE w.id=?',ticket.learned.operation,ticket.writes[2])
   assert.ok(times.outcome_at<times.at)
   t.diagnostic((ticket===overlap?'overlap':'control')+' refresh started '+(times.at-times.outcome_at)+' ms before learn')
   await remove(ticket.learned)
  }
  const removed=await corrections(),original=await receipts(app)
  assert.equal(original.length,2)
  await app.configure({})
  for(const {lesson,key,learned} of tickets){
   assert.deepEqual(await tool('learn',lesson,key),learned)
   assert.equal((await tool('learn',{...lesson,rule:'Changed words.'},key)).refused?.code,'idempotency_conflict')
  }
  assert.deepEqual(await receipts(app),original,'replaying does not extend the window')
  assert.deepEqual((await tool('list')).rules,[])
  assert.deepEqual(await corrections(),removed)
  assert.equal((await tool('learn',control.lesson)).refused?.code,'no_correction_here')
  const second=await tool('learn',{id:overlap.id,rule:'Cover return postage.'})
  t.diagnostic('corrections after removal and replay [overlap, control] = '+JSON.stringify(perTicket(removed))+', second learn '+(second.refused?.code??'kept'))
  assert.deepEqual(removed.map(row=>[row.id,row.person_sent]),[[overlap.id,last]])
  assert.equal(second.rule?.ticket,overlap.id)
  assert.deepEqual(await corrections(),removed,'a second rule does not bring back evidence of the first')
  await remove(second)
  assert.deepEqual(await corrections(),[])
  assert.equal((await tool('learn',overlap.lesson)).refused?.code,'no_correction_here')
  assert.deepEqual((await tool('report')).drafts,counts)

  const records=await history(app)
  assert.equal(records.length,3)
  await checkRecord(f,records,overlap.learned,overlap.writes.slice(0,2))
  await checkRecord(f,records,control.learned,control.writes)
  await checkRecord(f,records,second,overlap.writes.slice(2))

  // Keep both tickets waiting and the desk current past the 30-day receipt window.
  // Run cleanup on a minute that checks expired calls, before any more MCP traffic.
  for(const {number} of tickets)played.customerWrites(number,'Where is the next parcel?')
  await refresh()
  const before=await receipts(app),lastExpiry=Math.max(...before.map(row=>row.expires_at))
  assert.equal(before.length,3)
  for(const {expires_at} of before)assert.ok(expires_at>=start+30*day&&expires_at<=Date.now()+30*day)
  // Scheduled discovery rotates four groups of checks, with receipt expiry in the first.
  const cycle=4*60000
  for(const days of [6,12,18,24,30]){
   const at=days===30?(Math.floor(lastExpiry/cycle)+1)*cycle:start+days*day
   app.setClock(at)
   assert.deepEqual(await receipts(app),before)
   await app.tick()
   await until(async()=>await looked()>=at,'scheduled desk refresh')
  }
  assert.deepEqual(await receipts(app),[])
  assert.deepEqual(await history(app),records)
  await f.resume()
  for(const {lesson,key} of tickets)assert.equal((await tool('learn',lesson,key)).refused?.code,'no_correction_here')
  assert.deepEqual(await corrections(),[])
  assert.deepEqual((await tool('report')).drafts,counts)
  // A desk unread for over a week forgets these tickets, including the links from learn.
  app.setClock(Date.now()+8*day)
  await app.tick()
  await until(async()=>!(await app.first('SELECT 1 FROM outside_tickets')),'ticket erasure')
  assert.deepEqual(await history(app),records.map(({id})=>({id,target_id:'',result_json:'{}'})))
  assert.deepEqual(played.unexpected,[])
  assert.ok(f.left().every(({url})=>new URL(url).origin===played.origin))
 }finally{await app.close()}
})
