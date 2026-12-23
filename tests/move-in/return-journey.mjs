import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {followInstallation} from './follow-installation.mjs'

/** A company went back to Zendesk with copies of its conversations and moves here again. Its own conversations are
 * recognised and listed, what was written in Zendesk since joins them, and undo takes only that away. */
export async function returnJourney(){
 const f=await followInstallation({bindings:{EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:'support@example.test',INBOUND_EMAIL_TOKEN:'synthetic-inbound'},outbound:()=>Response.json({id:randomUUID()})}),{desk,call,app,owner}=f
 try{
  await app.ok(`/api/management/projects/${owner.projectId}/email-settings`,{method:'PUT',token:owner.token,body:{from_name:'Synthetic Support',from_address:'support@example.test',inbound_address:'support@example.test',is_enabled:true}})
  const mail=async(from,subject,text,headers={})=>{const {data}=await app.call('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},body:{messageId:`<${randomUUID()}@example.test>`,to:'support@example.test',from,subject,text,headers}});await f.settle();return data.conversationId}
  const upload=async ids=>{const done=await f.upload(desk.file(ids));assert.equal(done.refused,undefined,JSON.stringify(done));assert.equal(done.job?.state,'completed');return done}
  const thread=id=>app.sql("SELECT m.content,m.actor_role,m.actor_id,m.created_at FROM messages m WHERE m.conversation_id=? AND m.actor_role<>'system' ORDER BY m.revision",id)
  const texts=async id=>(await thread(id)).map(row=>row.content)
  const note=(plan,ticket)=>plan.unmapped.find(row=>row.kind==='own_ticket'&&row.sourceId===String(ticket))?.reasons
  const counts=()=>app.first('SELECT (SELECT count(*) FROM conversations) conversations,(SELECT count(*) FROM messages) messages,(SELECT count(*) FROM contacts) contacts')
  // Dana and Eve first wrote here. Both conversations are copied to Zendesk with the times of their messages.
  const dana=desk.customer('Dana Synthetic'),eve=desk.customer('Eve Synthetic'),staff=desk.agent('Desk Owner'),address=id=>desk.users.get(id).record.email
  const ask=await mail(address(dana),'Blue kettle','Where is my kettle?'),short=await mail(address(eve),'Thanks','Thanks')
  assert.ok(ask&&short)
  const {ticket}=await call('conversations.read',{id:ask})
  assert.equal((await call('conversations.note',{id:ask,version:ticket.ticket_version,content:'Sent on Monday, tracking to follow'})).refused,undefined)
  const copy=async(id,requester,subject,mark,options)=>desk.copies(requester,subject,mark,[...(await thread(id)).map(row=>({by:row.actor_role==='contact'?requester:staff,text:row.content,at:row.created_at})),...(await app.sql('SELECT content,created_at FROM conversation_notes WHERE conversation_id=?',id)).map(row=>({by:staff,text:row.content,at:row.created_at,open:false}))],options)
  const danaThere=await copy(ask,dana,'Blue kettle','happytohelp:'+ask),eveThere=await copy(short,eve,'Thanks',short)
  // The same mark from another desk's records names nothing here: that ticket is an ordinary one.
  const foreign=desk.copies(eve,'From the old shop system','ORDER-4711',[{by:eve,text:'About order 4711',at:Date.parse('2024-02-01T09:00:00Z')}]),elsewhere=desk.copies(staff,'Another workspace','happytohelp:'+randomUUID(),[{by:staff,text:'Copied from another desk',at:Date.parse('2024-02-02T09:00:00Z')}],{status:'solved'})
  const before=await counts()
  const first=await upload([danaThere,eveThere])
  assert.deepEqual([first.plan.rejected,note(first.plan,danaThere),note(first.plan,eveThere)],[[],['copy_of_conversation_here:'+ask],['copy_of_conversation_here:'+short]])
  assert.deepEqual([await counts(),first.plan.own_conversations],[before,[[danaThere,ask],[eveThere,short]].map(([ticket,conversation_id])=>({ticket_id:String(ticket),conversation_id,messages_brought_in:0}))])
  // Work went on in Zendesk: an answer, a new question, a private note, and a second "Thanks".
  desk.writes(danaThere,staff,'It leaves today');desk.writes(danaThere,staff,'She sounds cross',{open:false});desk.writes(danaThere,dana,'It arrived broken')
  desk.writes(eveThere,eve,'Thanks');desk.sets(eveThere,'solved')
  const second=await upload([danaThere,eveThere,foreign,elsewhere])
  assert.deepEqual([second.plan.rejected,note(second.plan,danaThere),note(second.plan,eveThere)],[[],['copy_of_conversation_here:'+ask,'messages_brought_in:3'],['copy_of_conversation_here:'+short,'messages_brought_in:1']])
  assert.deepEqual(await texts(ask),['Where is my kettle?','It leaves today','It arrived broken']);assert.deepEqual(await texts(short),['Thanks','Thanks'])
  assert.equal(new Set((await thread(ask)).filter(row=>row.actor_role==='contact').map(row=>row.actor_id)).size,1,'one person wrote both')
  assert.ok((await f.waiting())[ask],'the question written in Zendesk waits here')
  assert.equal((await call('conversations.read',{id:short})).ticket.status_id,'solved')
  assert.equal((await app.first('SELECT count(*) n FROM move_in_conversations')).n,2,'both foreign tickets are ordinary ones')
  const settled=await counts();await upload([danaThere,eveThere,foreign,elsewhere]);assert.deepEqual(await counts(),settled)
  assert.equal((await call('import.undo',{vendor:'zendesk',planId:second.plan.planId})).job?.state,'undone')
  assert.deepEqual(await texts(ask),['Where is my kettle?']);assert.deepEqual(await texts(short),['Thanks']);assert.deepEqual(await counts(),before)
  await upload([danaThere,eveThere,foreign,elsewhere]);assert.deepEqual(await counts(),settled)
 }finally{await f.app.close()}
}
