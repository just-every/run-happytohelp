import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

/** A look can miss a correction while it notices a private note on a different
 * ticket. Freshdesk gives both opening messages the same id. */
export async function draftHandoff({app,played,owner,desks,call,look,work,setTime}){
 const tool=(verb,args)=>call(look,'outside_desk.'+verb,args)
 const read=async number=>(await tool('read',{number})).ticket
 const sync=async()=>{assert.equal((await owner(desks+'/look',undefined,'POST')).status,202);await app.drainJobs()}
 const note=async({id,last_message_id,revision},fields)=>{
  const result=await call(work,'outside_desk.draft',{id,last_message_id,revision,...fields,idempotency_key:randomUUID()})
  assert.equal(result.draft?.state,'written')
 }
 const draft=(ticket,content)=>note(ticket,{content,rests_on:{answers:[],rules:[]}})
 const saved=async()=>{
  const start=app.requests.length,list=await tool('list'),page=(await owner(desks)).data,report=await tool('report')
  assert.deepEqual(page.report.drafts,report.drafts)
  assert.equal(report.recent_drafts,undefined)
  assert.equal(app.requests.length,start,'saved reports never ask the desk for these drafts')
  return {looked:list.looked_at,wait:n=>list.waiting.find(row=>row.number===n),note:n=>page.recent_drafts.find(row=>row.number===n)}
 }
 const at=Date.now()-240000,friday='Can I collect my parcel on Friday?',tuesday='Please change my pickup to Tuesday.'
 const start=played.asked.length
 try{
  setTime(at)
  const [changed,staff,later]=[0,1,2].map(i=>String(played.customerOpens('Pickup',friday,i)))
  setTime(at+30000)
  for(const n of [changed,staff])await draft(await read(n),'We can hold it for Friday.')
  await note(await read(later),{question:'Ask the counter team which day they can hold it until.'})
  await sync()
  const first=await saved()
  const question=first.wait(later)
  assert.deepEqual([question.question_stands,question.has_draft,question.latest_draft,first.note(later)],[true,false,null,undefined])
  setTime(at+60000)
  for(const n of [changed,later])played.customerWritesUnmoved(n,tuesday)
  played.staffAnswers(staff,'The parcel is on shelf eight.',{public:false})
  await app.configure({})
  const before=played.asked.length
  await sync()
  const next=await saved()
  assert.ok(next.looked>first.looked)
  const reads=played.asked.slice(before).filter(r=>r.path.endsWith('/conversations')).map(r=>String(r.ticketIds[0]))
  assert.ok(reads.includes(staff)&&!reads.includes(changed)&&!reads.includes(later))
  assert.deepEqual(next.wait(changed),first.wait(changed))
  assert.deepEqual(next.note(changed),first.note(changed))
  assert.ok(next.wait(staff).ticket_seen_at>first.wait(staff).ticket_seen_at)
  for(const n of [changed,staff]){
   const w=next.wait(n),row=next.note(n),{note_id,for_message_id,drafted_at}=row
   assert.deepEqual([w.last_words,w.has_draft,w.saved_message_id,row.saved_message_id,for_message_id,row.result],[friday,true,'0','0','0','waiting'])
   assert.equal(note_id,String(played.ticket(n).comments[1].id))
   const source=await app.first('SELECT t.seen_at,w.created_at FROM outside_tickets t JOIN outside_writes w ON w.ticket_id=t.id AND w.project_id=t.project_id WHERE t.id=? AND w.remote_id=?',w.id,note_id)
   assert.deepEqual([row.ticket_seen_at,drafted_at],[source.seen_at,source.created_at])
   assert.deepEqual([w.url,w.ticket_seen_at],[row.url,row.ticket_seen_at])
   assert.deepEqual(w.reopen,{tool:'happytohelp.outside_desk.read',args:{number:n}})
   assert.equal(w.ticket_seen_at_iso,new Date(row.ticket_seen_at).toISOString())
   assert.deepEqual(w.latest_draft,{note_id,for_message_id,drafted_at,drafted_at_iso:new Date(drafted_at).toISOString()})
  }
  const reopen=async n=>(await tool('read',next.wait(n).reopen.args)).ticket
  const current=await reopen(changed),unchanged=await reopen(staff)
  assert.equal(current.messages.at(-1).text,tuesday)
  assert.notEqual(current.last_message_id,next.note(changed).for_message_id)
  assert.equal(unchanged.last_message_id,next.note(staff).for_message_id)
  assert.deepEqual((await saved()).note(changed),next.note(changed),'a numbered read of a known ticket does not sync its saved row')

  // The reverse also happens: a fresh draft can be ahead of the saved queue.
  const corrected=await read(later)
  setTime(at+90000)
  await draft(corrected,'We can hold it for Tuesday.')
  const ahead=await saved()
  assert.deepEqual([ahead.note(later).for_message_id,ahead.wait(later).saved_message_id,ahead.wait(later).has_draft],[corrected.last_message_id,'0',false])
  assert.equal(ahead.wait(later).latest_draft.for_message_id,corrected.last_message_id)
  played.staffAnswers(changed,'Check the pickup day.',{public:false})
  await sync()
  const caught=await saved()
  assert.deepEqual([caught.wait(changed).last_words,caught.wait(changed).has_draft,caught.note(changed).saved_message_id,caught.note(changed).result],[tuesday,false,current.last_message_id,'overtaken'])
  assert.deepEqual(caught.wait(changed).latest_draft,first.wait(changed).latest_draft)
  assert.deepEqual([caught.wait(later).has_draft,caught.note(later).result,caught.wait(staff).has_draft],[true,'waiting',true])
  assert.deepEqual(played.asked.slice(start).filter(r=>r.method!=='GET').map(r=>r.path),[changed,staff,later,later].map(n=>`/api/v2/tickets/${n}/notes`))
  setTime(at+120000)
  for(const n of [changed,staff,later])played.solve(n)
  await sync()
 }finally{setTime(undefined)}
}
