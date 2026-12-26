import assert from 'node:assert/strict'
import {keptDesk} from './kept-desk.mjs'
import {playedFreshdesk} from './played-freshdesk.mjs'

/** Freshdesk with the key of somebody who is no administrator: it connects, it says what it may not do, and one ticket that its person can
 * no longer see stops nothing. */
export async function plainKeyJourney(options={}){
 await lookCoverageJourney(options)
 const played=playedFreshdesk({open:3}),f=await keptDesk({played,...options}),{tool,reads}=f,[plain,admin]=played.staff,rests_on={answers:[],rules:[]},notes=number=>played.ticket(number).comments.filter(row=>!row.public)
 const connect=(key,more={})=>f.app.call(f.desks+'/freshdesk/connect',{token:f.owner.token,body:{account:played.account,key},...more}),named=async()=>(await f.page()).answers_as.name
 const write=async(name,number,content)=>{const {id,last_message_id,revision}=await reads(number);return tool(name,{id,last_message_id,revision,content,rests_on,...(name==='answer'?{money:'none'}:{})})}
 try{
  assert.equal((await connect(played.key)).status,200);assert.deepEqual(played.asked.map(row=>row.path),['/api/v2/agents/me'],'connecting asks only whose key it is');await f.settle()
  const [moved,noted,answered]=played.numbers('open').map(String);assert.equal(Object.keys(await f.waiting()).length,3);assert.equal((await write('draft',moved,'We look into it.')).draft.state,'written')
  // Only the person who connected can be chosen, and the page learns why. An outage is not taken for that.
  assert.deepEqual(await f.page('/people'),{people:[{id:String(plain.id),name:plain.name}],alone:true});await f.page('/name',{method:'PUT',body:{id:String(admin.id)},ok:false}).then(()=>assert.fail('no other name'),error=>assert.match(error.message,/400/))
  played.fail(503,2);assert.equal((await f.app.call(f.desks+'/people',{token:f.owner.token})).status,503)
  // An administrator's key offers everybody. The name chosen with it goes when a key that may not use it takes its place, and stays for one that may.
  assert.equal((await connect(played.adminKey)).status,200);assert.deepEqual([(await f.page('/people')).people.map(({name})=>name).sort(),(await f.page('/people')).alone,await named()],[[plain.name,admin.name].sort(),false,plain.name])
  await f.page('/name',{method:'PUT',body:{id:String(admin.id)}});assert.equal(await named(),admin.name);assert.equal((await connect(played.key)).status,200);assert.equal(await named(),plain.name);await f.settle()

  // A ticket goes to a group that the person is not in. It leaves the list, every look goes on, and nobody says what became of the draft.
  played.moves(moved);const fresh=String(played.customerOpens('Written after that','Is anybody there?')),{address}=await f.page('/hook',{method:'POST'});await f.app.call(new URL(address).pathname,{body:{ticket_id:Number(moved)},status:204})
  const [row]=await f.app.sql('SELECT id FROM outside_tickets WHERE number=?',moved);await f.app.sql('UPDATE outside_desks SET looked_at=looked_at-1200000');await f.look()
  assert.deepEqual([(await f.page()).look_error,Object.keys(await f.waiting()).sort()],[null,[noted,answered,fresh].sort()]);const {drafts}=await tool('report');assert.deepEqual([drafts.waiting,drafts.thrown_away],[1,0])
  assert.equal((await tool('report')).waiting_now.unreadable,1)
  assert.equal((await f.app.first('SELECT state FROM outside_tickets WHERE id=?',row.id)).state,'waiting')
  const {refused}=await tool('read',{id:row.id});assert.equal(refused.code,'desk_refused');assert.match(refused.reason,/no longer see this ticket/);assert.equal((await tool('read',{number:moved})).refused.code,'desk_refused')
  played.moves(moved,false);await f.look();assert.equal((await f.waiting())[moved].has_draft,true)

  // Whoever may not delete notes still leaves a new one, which says that it takes the place of the old one.
  played.may.delete=false;assert.equal((await write('draft',noted,'The first reply.')).draft.state,'written');played.customerWrites(Number(noted),'One more thing.');await f.look()
  assert.equal((await write('draft',noted,'The second reply.')).draft.state,'written');assert.equal(notes(noted).length,2);assert.match(notes(noted)[1].text,/^Draft from HappyToHelp, in place of the earlier one:/)
  // A role that may not reply: the owner's yes sends nothing, and the agent hears why.
  played.may.reply=false;const asked=await write('answer',answered,'We come tomorrow.');await f.yes(asked.refused.approval.id)
  const [{answer,next}]=(await tool('list')).owner_answers;assert.equal(answer,'yes_not_sent');assert.match(next,/refused it to the person who connected/);assert.ok(!played.ticket(answered).comments.some(row=>row.text==='We come tomorrow.'))
  played.may.reply=true;assert.equal((await write('answer',answered,'We come on Friday.')).answer.state,'written');assert.equal(played.ticket(answered).comments.at(-1).text,'We come on Friday.')
  assert.deepEqual(played.unexpected,[])
 }finally{await f.app.close()}
}

/** A successful search is not evidence that every thread could be read. Only the network edge refuses. */
export async function lookCoverageJourney(options={}){
 const played=playedFreshdesk({open:1,closed:0}),f=await keptDesk({played,...options}),{app,tool}=f
 const [one]=played.numbers('open'),number=String(one),restricted=played.ticket(one)
 const fullLook=async()=>{await app.sql('UPDATE outside_desks SET looked_at=looked_at-1200000');await f.look()}
 const check=async(unreadable,numbers)=>{
  const page=await f.page(),list=await tool('list'),report=await tool('report')
  assert.equal(page.look_error,null);assert.ok(page.looked_at)
  assert.deepEqual(list.waiting.map(ticket=>ticket.number).sort(),numbers.map(String).sort())
  assert.deepEqual([list.unreadable,list.beyond],[unreadable,0])
  const {oldest_since_iso,...waiting}=report.waiting_now
  assert.deepEqual(waiting,page.report.waiting_now)
  assert.deepEqual([report.waiting_now.tickets,report.waiting_now.unreadable],[numbers.length,unreadable])
  if(!numbers.length)assert.equal(report.waiting_now.oldest_since,null)
  if(unreadable){
   const shown=JSON.stringify([page,list,report])
   for(const word of [restricted.subject,restricted.comments[0].text,'Restricted follow-up',...(numbers.length?[]:[restricted.customer.name]),restricted.customer.email,'/a/tickets/'+one])assert.ok(!shown.includes(word))
   assert.equal((await tool('read',{number})).refused.code,'desk_refused')
  }
  return list
 }
 try{
  played.refused.set(one,'detail')
  await f.page('/freshdesk/connect',{body:{account:played.account,key:played.key}});await f.settle()
  assert.equal(played.readTickets().size,0)
  assert.equal((await check(1,[])).open_there,1)
  assert.equal(await app.first('SELECT id FROM outside_tickets'),null)
  await app.configure({});await check(1,[])
  played.refused.set(one,'conversations');await f.look()
  assert.ok(played.readTickets().has(one));await check(1,[])
  // The ordinary changed list no longer reaches the old ticket. Access comes back without a new stamp.
  played.refused.clear();await f.look()
  const {waiting:[before]}=await check(0,[one])
  played.customerWrites(one,'Restricted follow-up');played.refused.set(one,'conversations')
  await f.look();await app.configure({});await check(1,[])
  assert.equal((await tool('read',{id:before.id})).refused.code,'desk_refused')
  assert.equal((await app.first('SELECT state FROM outside_tickets WHERE id=?',before.id)).state,'waiting')
  // Even with room for just one thread, another customer gets through.
  const two=played.customerOpens('A readable question','Is this in stock?')
  played.allow(100,45);await f.look();played.allow(null)
  await app.configure({})
  const {waiting:[other]}=await check(1,[two])
  assert.equal((await tool('read',{id:other.id})).ticket.subject,'A readable question')
  await fullLook();await check(1,[two])
  played.refused.clear();await f.look()
  const back=(await check(0,[one,two])).waiting.find(ticket=>ticket.number===number)
  assert.deepEqual([back.id,back.last_words],[before.id,'Restricted follow-up'])
  // A denial from the lookup for tickets missing from search says nothing about completion either.
  played.moves(one);await fullLook();await app.configure({});await check(1,[two])
  assert.equal((await app.first('SELECT state FROM outside_tickets WHERE id=?',before.id)).state,'waiting')
  assert.deepEqual(await f.heard().then(events=>events.map(event=>event.open.args.id)),[other.id])
  played.moves(one,false);await f.look();await check(0,[one,two])
  played.solve(one);played.solve(two);await fullLook();await app.configure({})
  assert.equal((await check(0,[])).open_there,0)
  assert.ok(played.asked.every(request=>request.method==='GET'));assert.deepEqual(played.unexpected,[])
 }finally{await app.close()}
}
