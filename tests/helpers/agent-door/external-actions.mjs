import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {accessToken,autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const reply='happytohelp.conversations.reply',publish='happytohelp.articles.publish'
const resend='https://api.resend.com/emails'
const sender='support@example.test',inbound='support-inbound@example.test'
export const externalMailEdge=request=>request.url===resend?Response.json({id:'fixture-'+randomUUID()}):null

export async function externalActionsJourney({app,native,call,rpc,adopt,context,owner,person,reviewerSub,reviewerId}){
 const project=owner.projectId
 const mail=()=>app.requests.filter(request=>request.url===resend).map(request=>JSON.parse(request.body))
 const bindings={EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:sender,INBOUND_EMAIL_TOKEN:'synthetic-inbound'}
 await app.configure(bindings)
 const priorSettings=await app.first('SELECT * FROM email_settings WHERE project_id=?',project)
 await app.db.prepare("INSERT OR REPLACE INTO email_settings VALUES(?,'Support',?,?,1,1)").bind(project,sender,inbound).run()
 const ticket=async(suffix)=>{
  const from=`fixture-${suffix}@example.test`,messageId=`<fixture-${suffix}@example.test>`
  const received=await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},
   body:{from,to:inbound,messageId,subject:'Order question '+suffix,text:'Could you check my order?'}})
  const id=received.conversationId
  const row=(await call('happytohelp.conversations.read',{id})).result.ticket
  return {args:{id,revision:row.revision,last_message_id:row.last_message_id,idempotency_key:randomUUID()},from,messageId}
 }
 const draft=async(slug)=>{
  const title='Shipping check '+slug,content='Open Orders to see the expected ship date.'
  const {id}=await native(`/api/knowledge/${project}/articles`,{body:{title,slug,content,status:'draft'}})
  const row=(await call('happytohelp.articles.read',{id})).result.article
  return {id,content,slug,source_revision:row.source_revision,idempotency_key:randomUUID()}
 }
 const publicArticle=slug=>app.call(`/api/knowledge/public/${project}/articles/${slug}`)
 const first=await ticket('autonomous')
 const attachment=await app.call(`/api/conversations/${first.args.id}/media`,{
  method:'POST',token:owner.token,raw:true,headers:{'Content-Type':'text/plain','X-Filename':'order.txt'},body:'Order 4481\n',status:201,
 })
 const args={...first.args,content:'The order is ready to ship.',media_ids:[attachment.data.id]}
 const article=await draft('shipping-autonomous'),{id,source_revision,idempotency_key}=article
 const publication={id,source_revision,idempotency_key}
 const wrong=await accessToken(context,{scope:'happytohelp.conversations.draft happytohelp.articles.read'})
 for(const [name,arguments_] of [[reply,args],[publish,publication]]){
  const refused=await rpc('tools/call',{name,arguments:arguments_},wrong)
  assert.equal(refused.status,403);assert.equal(refused.data.error.data.code,'insufficient_scope')
  const signedOut=await app.call('/mcp',{body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:arguments_}},
   headers:{'Mcp-Method':'tools/call','Mcp-Name':name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28'}})
  assert.equal(signedOut.status,401)
 }
 const sentBefore=mail().length
 assert.equal((await publicArticle(article.slug)).status,404)
 const sent=await call(reply,args)
 assert.equal(sent.outcome,'done',JSON.stringify(sent))
 assert.equal((await call(reply,args)).result.message.id,sent.result.message.id)
 assert.equal((await call(reply,{...args,content:'Changed after sending'})).code,'idempotency_conflict')
 const [delivery]=mail().slice(sentBefore)
 assert.equal(mail().length,sentBefore+1)
 assert.deepEqual(delivery.to,[first.from])
 assert.equal(delivery.headers['In-Reply-To'],first.messageId)
 assert.equal(delivery.headers.References,first.messageId)
 assert.match(delivery.text,/The order is ready to ship/)
 assert.equal(delivery.attachments[0].filename,'order.txt')
 assert.equal(Buffer.from(delivery.attachments[0].content,'base64').toString(),'Order 4481\n')
 const inbox=(await native(`/api/dashboard/projects/${project}/conversations/${args.id}`)).data.last_message
 assert.equal(inbox.id,sent.result.message.id)
 assert.equal(inbox.agent.name,'Agent door conformance for Morgan Support')
 assert.equal(inbox.email_status.state,'sent')
 const transcript=(await call('happytohelp.conversations.read',{id:args.id})).result
 assert.deepEqual(transcript.messages.at(-1).prepared_by,{agent:'Agent door conformance',sponsor:'Morgan Support',approvers:[]})
 assert.equal(transcript.attachments[0].id,attachment.data.id)
 assert.equal((await call(publish,publication)).result.article.status,'published')
 assert.equal((await call(publish,publication)).result.article.id,id)
 assert.equal((await publicArticle(article.slug)).data.content,article.content)

 const held=await ticket('held'),heldArgs={...held.args,content:'Your order ships tomorrow.'}
 const stale=await ticket('recipient-change'),staleArgs={...stale.args,content:'This reply needs refreshed recipients.'}
 const heldArticle=await draft('shipping-held'),heldPublication={id:heldArticle.id,source_revision:heldArticle.source_revision,idempotency_key:heldArticle.idempotency_key}
 const beforeApproval=mail().length
 await adopt({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'autonomous'},{id:'hold',class:'external',do:'approval',approver:['person:'+reviewerSub],wait:'PT1H'}]})
 const hold=async(name,args,counterparty)=>{
  const pending=(await rpc('tools/call',{name,arguments:args})).data.result
  assert.equal(pending.resultType,'input_required',JSON.stringify(pending))
  assert.deepEqual(pending._meta['com.runeditrun/decision'].classes.map(({class:kind,facts})=>({kind,facts})),[{kind:'external',facts:{measure:1,counterparty}}])
  const path='/agents/api/approvals/'+pending._meta['com.runeditrun/approval'].id
  return {path,view:(await person(path)).data.approval}
 }
 const pendingReply=await hold(reply,heldArgs,'known')
 const pendingArticle=await hold(publish,heldPublication,'public')
 const staleReply=await hold(reply,staleArgs,'known')
 assert.deepEqual(pendingReply.view.summary.recipients,[held.from])
 assert.ok(pendingReply.view.summary.items.includes(heldArgs.content))
 assert.ok(pendingArticle.view.summary.items.includes(heldArticle.content))
 assert.equal((await call(reply,heldArgs)).outcome,'pending')
 assert.equal(mail().length,beforeApproval)
 const heldBefore=(await native(`/api/conversations/${held.args.id}/messages`)).messages
 assert.equal(heldBefore.length,1)
 assert.equal((await publicArticle(heldArticle.slug)).status,404)
 const approve=({path,view})=>person(path+'/approve',{revision:view.revision,summary_sha256:view.summary_sha256})
 const contact=(await native(`/api/conversations/${stale.args.id}`)).contact_id
 await native(`/api/management/projects/${project}/contacts/${contact}`,{method:'PUT',body:{provided_email:'different-destination@example.test'}})
 const refused=await approve(staleReply)
 assert.equal(refused.data.approval.code,'approval_evidence_changed',JSON.stringify(refused.data))
 assert.equal(mail().length,beforeApproval)

 for(const pending of [pendingReply,pendingArticle])for(let attempt=0;attempt<2;attempt++){
  const approved=await approve(pending)
  assert.equal(approved.data.approval.state,'executed',JSON.stringify(approved.data))
 }
 await app.configure({})
 const replay=await call(reply,heldArgs)
 assert.equal(replay.outcome,'done',JSON.stringify(replay))
 assert.equal(mail().length,beforeApproval+1)
 assert.deepEqual(mail().at(-1).to,[held.from])
 const after=(await native(`/api/dashboard/projects/${project}/conversations/${held.args.id}`)).data.last_message
 assert.equal(after.id,replay.result.message.id)
 assert.deepEqual(after.prepared_by.approvers.map(person=>person.id),[reviewerId])
 assert.equal(after.email_status.state,'sent')
 assert.equal((await publicArticle(heldArticle.slug)).data.content,heldArticle.content)
 assert.equal((await call(publish,heldPublication)).result.article.id,heldArticle.id)
 await adopt()
 const requester=(await native(`/api/conversations/${args.id}`)).contact_id
 await native(`/api/management/projects/${project}/contacts/${requester}/erase`,{body:{}})
 const receipt=await app.first('SELECT result_json FROM h2h_agent_operations WHERE id=?',sent.result.operation)
 assert.deepEqual(JSON.parse(receipt.result_json),{message_id:sent.result.message.id})
 assert.equal((await call(reply,args)).code,'subject_erased')
 assert.equal(mail().length,beforeApproval+1)
 await app.configure(Object.fromEntries(Object.keys(bindings).map(name=>[name,undefined])))
 if(priorSettings)await app.db.prepare('INSERT OR REPLACE INTO email_settings VALUES(?,?,?,?,?,?)').bind(...Object.values(priorSettings)).run()
 else await app.db.prepare('DELETE FROM email_settings WHERE project_id=?').bind(project).run()
}
