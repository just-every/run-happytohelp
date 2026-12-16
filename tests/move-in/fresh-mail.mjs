import assert from 'node:assert/strict'
import {vendorSource,evidence,replyContext,importedCases,delta} from './vendor-reply-kit.mjs'

// After a Zendesk move-in, a customer's new unrelated email (no thread headers, no
// ticket number) must not land in a still-Open imported ticket: the source desk may
// have closed it since the export. Keyed replies still continue it, and once
// somebody has written in it here it is an ordinary live thread again. A teammate's
// refused keyed reply through a connected mailbox must not leave that mailbox's
// claim on the imported ticket, which would steer the mailbox's later fresh mail.
export async function freshMailAfterMoveIn(){
 const source=vendorSource('zendesk'),c=await replyContext(source)
 try{
  await c.apply(await c.review());await c.quiet()
  const cases=await importedCases(c,source),imported=new Set(cases.map(item=>item.id))
  const live=cases.find(item=>item.method==='headers'&&item.state==='open'&&!item.negative)
  const untouched=cases.find(item=>item.method==='number'&&item.state==='open')
  const seen={},fresh=(n,overrides={})=>c.receive(live,{headers:{},subject:`A new question ${n}`,...overrides})
  const note=(key,value)=>{seen[key]=value;console.log('FRESH_MAIL',key,JSON.stringify(value))}
  const outcome=(received,ticket)=>({state:received.result.state,conversation:received.result.conversationId,imported:imported.has(received.result.conversationId),tickets:received.after.tickets-received.before.tickets,messages:received.after.messages-received.before.messages,...ticket})

  // Bare support mailbox (workspace email settings, no connected mailbox).
  const first=await fresh(1);note('first',outcome(first))
  const second=await fresh(2);note('second',outcome(second))
  const auto=await c.receive(live,{headers:{...evidence(live).headers,'Auto-Submitted':'auto-replied'},text:'Away until Monday'})
  assert.equal(auto.result.conversationId,live.id);delta(auto.before,auto.after,0,1)
  assert.ok((await c.transcript(live.id)).messages.some(row=>row.content===auto.text&&row.origin?.automatic))
  const afterAuto=await fresh('after vacation notice');note('afterAuto',outcome(afterAuto))
  assert.equal(afterAuto.result.conversationId,first.result.conversationId,'an automatic reply alone cannot displace the live thread')
  delta(afterAuto.before,afterAuto.after,0,1)
  const keyed=await c.receive(live,evidence(live));note('keyed',outcome(keyed))
  const third=await fresh(3);note('third',outcome(third))

  // A connected mailbox, and a teammate whose ticket scope excludes ungrouped tickets.
  const mailbox='synthetic-forwarding-mailbox',desk='forwarding-desk@example.com',owner=c.workspace.tokens.owner
  await c.app.db.batch([
   c.app.db.prepare("INSERT INTO mailbox_connections(id,project_id,provider,status,address,created_at,updated_at,connected_by) VALUES(?,?,'forwarding','connected',?,1,1,?)").bind(mailbox,c.project,desk,c.workspace.users.owner),
   c.app.db.prepare('INSERT INTO mailbox_addresses(address,mailbox_id,project_id,can_send,is_primary) VALUES(?,?,?,0,1)').bind(desk,mailbox,c.project),
  ])
  const permissions=['conversations.manage','conversations.reply','conversations.notes','conversations.follow','contacts.manage','integrations.install','settings.manage']
  const role=(await c.app.ok(`${c.management}/roles`,{token:owner,body:{name:'Synthetic grouped only',base:'admin',permissions}})).data.id
  await c.app.ok(`${c.management}/agents/${c.workspace.users.operator}`,{token:owner,method:'PUT',body:{role}})
  await c.app.db.prepare('UPDATE project_roles SET ticket_scope_json=? WHERE project_id=? AND id=?').bind(JSON.stringify({groupIds:[c.group.id],includeUngrouped:false}),c.project,role).run()
  const teammate=(await c.app.first('SELECT email FROM users WHERE id=?',c.workspace.users.operator)).email
  const viaDesk=async(n,body)=>{
   const before=await c.counts(),response=await c.app.call('/api/integrations/email/inbound',{headers:{Authorization:'Bearer fixture-gateway'},body:{messageId:`forwarding-desk-${n}@example.test`,to:desk,text:`Desk mail ${n}`,...body}})
   await c.app.drainJobs();return {status:response.status,result:response.data??{},before,after:await c.counts()}
  }
  const mailboxOf=async id=>(await c.app.first('SELECT mailbox_id FROM conversations WHERE id=?',id)).mailbox_id
  const refused=await viaDesk(1,{from:teammate,...evidence(untouched)})
  note('refused',{status:refused.status,state:refused.result.state??null,messages:refused.after.messages-refused.before.messages,mailbox:await mailboxOf(untouched.id)})
  const steered=await viaDesk(2,{from:live.from,headers:{},subject:'A new question through the desk'})
  note('desk',{...outcome(steered),status:steered.status,mailbox:steered.result.conversationId?await mailboxOf(steered.result.conversationId):null})

  assert.equal(first.result.state,'delivered');assert.equal(seen.first.imported,false,'unrelated mail never joins an untouched imported ticket')
  delta(first.before,first.after,1,1)
  assert.equal(second.result.conversationId,first.result.conversationId,'the next fresh mail continues the live native thread');delta(second.before,second.after,0,1)
  assert.equal(keyed.result.conversationId,live.id,'a keyed reply continues its imported ticket');delta(keyed.before,keyed.after,0,1)
  assert.equal(third.result.conversationId,live.id,'once written in here, the imported ticket is a live thread and the latest one');delta(third.before,third.after,0,1)
  assert.notEqual(seen.refused.status,201);assert.equal(seen.refused.messages,0)
  assert.equal(seen.refused.mailbox,null,'a refused reply leaves no mailbox claim on the ticket')
  assert.equal(steered.status,201);assert.equal(seen.desk.imported,false);assert.equal(seen.desk.tickets,1)
  assert.equal(seen.desk.mailbox,mailbox,'the admitted desk mail claims its new thread for the desk')
  const wrong=await viaDesk(3,{from:'other-requester@example.test',...evidence(untouched)})
  assert.equal(wrong.result.state,'suspended');delta(wrong.before,wrong.after,0,0)
  assert.equal(await mailboxOf(untouched.id),null)
  const admitted=await viaDesk(4,{from:untouched.from,...evidence(untouched)})
  assert.equal(admitted.result.conversationId,untouched.id);delta(admitted.before,admitted.after,0,1)
  assert.equal(await mailboxOf(untouched.id),mailbox)
  note('assigned',outcome(admitted,{mailbox:await mailboxOf(untouched.id)}))

  const closed=cases.find(item=>item.method==='headers'&&item.state==='closed')
  const history=await c.transcript(closed.id)
  assert.equal(await mailboxOf(closed.id),null)
  const reply=await viaDesk(5,{from:closed.from,...evidence(closed)}),child=reply.result.conversationId
  assert.equal(reply.result.state,'delivered');delta(reply.before,reply.after,1,1)
  assert.notEqual(child,closed.id);assert.equal((await c.ticket(closed.id)).status_category,'closed')
  assert.deepEqual((await c.transcript(closed.id)).messages,history.messages)
  const links=await c.call(`${c.management}/conversations/${closed.id}/email-followups`)
  assert.ok(links.data.some(row=>row.parent_id===closed.id&&row.conversation_id===child))
  assert.equal(await mailboxOf(closed.id),mailbox);assert.equal(await mailboxOf(child),mailbox)
  note('followup',outcome(reply,{parent:closed.id,mailbox:await mailboxOf(child)}))
  await c.quiet()
  console.log('MOVE-IN-003 fresh mail: untouched imports take only keyed mail; live threads and keyed replies continue; refused mail leaves no mailbox claim')
 }finally{await c.close()}
 await freshMailAfterMerge()
}

async function freshMailAfterMerge(){
 const source=vendorSource('zendesk'),c=await replyContext(source)
 try{
  await c.apply(await c.review());await c.quiet()
  const cases=await importedCases(c,source)
  const [target,alias]=cases.filter(row=>row.state==='open'&&!row.negative).sort((a,b)=>a.id.localeCompare(b.id))
  const keyed=await c.receive(alias)
  assert.equal(keyed.result.conversationId,alias.id);delta(keyed.before,keyed.after,0,1)
  const path=`${c.dashboard}/conversations/${target.id}/merge`
  const body={source_id:alias.id,source_version:(await c.ticket(alias.id)).ticket_version,target_version:(await c.ticket(target.id)).ticket_version}
  await c.call(path+'/preview',body);await c.call(path,body);await c.quiet()

  const fresh=await c.receive(alias,{headers:{},subject:'A different request'})
  assert.equal(fresh.result.state,'delivered');delta(fresh.before,fresh.after,1,1)
  assert.ok(!cases.some(item=>item.id===fresh.result.conversationId),'neither the read-only source nor its untouched survivor takes fresh mail')
  console.log('FRESH_MAIL merged',JSON.stringify({source:alias.id,survivor:target.id,fresh:fresh.result.conversationId}))
 }finally{await c.close()}
}
