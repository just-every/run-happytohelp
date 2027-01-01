import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {startedConversationsJourney} from './started-conversations.mjs'
import {customerFactsJourney} from './customer-facts.mjs'
import {optOutsJourney} from './opt-outs.mjs'
import {accessToken,autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const reply='happytohelp.conversations.reply',publish='happytohelp.articles.publish'
const resend='https://api.resend.com/emails'
const sender='support@example.test',inbound='support-inbound@example.test'
export const externalMailEdge=request=>request.url===resend?Response.json({id:'fixture-'+randomUUID()}):null

export async function externalActionsJourney({app,native,call,rpc,adopt,context,owner,person,reviewerSub,reviewerId}){
 const project=owner.projectId
 const resultOf=response=>{assert.ok(response.data.result,JSON.stringify(response.data));return response.data.result}
 const standing=async kind=>(await app.first('SELECT id FROM agent_door_standing_approvals WHERE surface=? AND revoked_at IS NULL',kind))?.id
 // One whole ask to the owner: what he sees, and his answer on it.
 const ask=async(name,args)=>{
  const held=resultOf(await rpc('tools/call',{name,arguments:args}))
  assert.equal(held.resultType,'input_required',JSON.stringify(held))
  const path='/agents/api/approvals/'+held._meta['com.runeditrun/approval'].id
  const view=(await person(path,undefined,'h2h_session='+owner.token)).data.approval
  assert.deepEqual(view.approvers,['person:'+context.person.sub])
  return {path,view}
 }
 const answer=({path,view},verb='approve',until)=>person(path+'/'+verb,{revision:view.revision,summary_sha256:view.summary_sha256,yes:view.yes,until},'h2h_session='+owner.token)
 const mail=()=>app.requests.filter(request=>request.url===resend).map(request=>JSON.parse(request.body))
 const bindings={EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:sender,INBOUND_EMAIL_TOKEN:'synthetic-inbound'}
 await app.configure(bindings)
 const priorSettings=await app.first('SELECT * FROM email_settings WHERE project_id=?',project)
 await app.db.prepare("INSERT OR REPLACE INTO email_settings VALUES(?,'Support',?,?,1,1)").bind(project,sender,inbound).run()
 const receive=({messageId=`<${randomUUID()}@example.test>`,...mail})=>app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},body:{to:inbound,messageId,...mail}})
 const ticket=async(suffix)=>{
  const from=`fixture-${suffix}@example.test`,messageId=`<fixture-${suffix}@example.test>`
  const {conversationId:id}=await receive({from,messageId,subject:'Order question '+suffix,text:'Could you check my order?'})
  const row=(await call('happytohelp.conversations.read',{id})).result.ticket
  return {args:{id,revision:row.revision,last_message_id:row.last_message_id,money:'none',idempotency_key:randomUUID()},from,messageId}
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
 assert.equal((await publicArticle(article.slug)).status,404)
 // His /1 policy lets the reply run, yet the tool holds the first reply for his yes on the exact words; nothing leaves before it.
 const ownerCookie='h2h_session='+owner.token,ownerPage=(path,body)=>person(path,body,ownerCookie)
 const settle=async()=>{await app.drainJobs();await app.scheduled()}
 const firstAsk=await ask(reply,args)
 assert.ok(firstAsk.view.summary.items.some(item=>item.includes(args.content)),'he sees the exact words')
 assert.deepEqual(firstAsk.view.summary.recipients,[first.from])
 assert.equal(firstAsk.view.yes,'standing')
 const {surface,until,until_choices}=firstAsk.view.standing
 assert.equal(surface,reply+'.customer')
 assert.ok(until_choices.includes(until))
 const end=until_choices.find(date=>date!==until)
 assert.ok(end>new Date().toISOString().slice(0,10))
 assert.equal((await call(reply,args)).outcome,'pending','a replay before his yes asks nothing new')
 await settle()
 const carrying=text=>mail().filter(item=>item.text?.includes(text))
 assert.equal(carrying(args.content).length,0,'nothing reaches the customer before his yes')
 assert.equal((await answer(firstAsk,'approve',end)).data.approval.state,'executed')
 const sent=await call(reply,args)
 assert.equal(sent.outcome,'done',JSON.stringify(sent))
 assert.equal((await call(reply,args)).result.message.id,sent.result.message.id)
 assert.equal((await call(reply,{...args,content:'Changed after sending'})).code,'idempotency_conflict')
 assert.equal(carrying(args.content).length,1)
 const [delivery]=carrying(args.content)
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
 const prepared=transcript.messages.at(-1).prepared_by
 assert.deepEqual({...prepared,approvers:prepared.approvers.map(person=>person.name)},{agent:'Agent door conformance',sponsor:'Morgan Support',approvers:['Morgan Support']})
 assert.equal(transcript.attachments[0].id,attachment.data.id)
 const replies=await standing(reply+'.customer')
 assert.ok(replies,'his yes stands for replies')
 const grant=(await ownerPage('/agents/api/standing')).data.standing.find(row=>row.id===replies)
 assert.deepEqual([grant.until,grant.ended,grant.in_force],[end,false,true])

 // Later replies send under his standing yes, once each and with no new ask; the receipt names it.
 const second=await ticket('standing'),secondArgs={...second.args,content:'Your parcel is on its way.'}
 const again=resultOf(await rpc('tools/call',{name:reply,arguments:secondArgs}))
 assert.equal(again.isError,false,JSON.stringify(again))
 assert.equal(again._meta['com.runeditrun/receipt'].standing_approval,replies)
 assert.deepEqual(carrying(secondArgs.content).map(item=>item.to),[[second.from]])

 // Standing consent to send does not authorize a refund promise.
 const refund=await ticket('refund'),offer='We will refund £36 for the cracked tray.'
 const refundAsk=await ask(reply,{...refund.args,content:offer,money:'decides'})
 assert.equal(refundAsk.view.yes,'once')
 await settle()
 assert.equal(carrying(offer).length,0)
 assert.equal((await answer(refundAsk,'reject')).data.approval.state,'rejected')
 assert.equal(await standing(reply+'.customer'),replies)

 // An article is its own kind: it still asks, and his yes publishes it and stands for articles.
 const pageAsk=await ask(publish,publication)
 assert.match(pageAsk.view.standing.words,/publish help articles from now on/)
 assert.equal((await publicArticle(article.slug)).status,404)
 assert.equal((await answer(pageAsk)).data.approval.state,'executed')
 assert.equal((await call(publish,publication)).result.article.status,'published')
 assert.equal((await call(publish,publication)).result.article.id,id)
 assert.equal((await publicArticle(article.slug)).data.content,article.content)
 const next=await draft('shipping-standing')
 assert.equal((await call(publish,{id:next.id,source_revision:next.source_revision,idempotency_key:next.idempotency_key})).outcome,'done','the next article publishes under his yes')

 // Stop refuses a reply even with his standing yes; Resume restores it with nothing to verify again.
 const stopped=await ticket('stopped'),stoppedArgs={...stopped.args,content:'Held while stopped.'}
 await adopt(autonomousPolicy(),{paused:true})
 assert.equal((await call(reply,stoppedArgs)).code,'agents_paused')
 await adopt()
 assert.equal(await standing(reply+'.customer'),replies)
 assert.equal((await call(reply,{...stoppedArgs,idempotency_key:randomUUID()})).outcome,'done')
 await settle()
 assert.equal(carrying('Held while stopped.').length,1)

 // Take back is one act; the next reply asks again, and a rejected one never leaves.
 const taken=await ownerPage('/agents/api/standing/'+replies+'/take-back',{})
 assert.ok(taken.data.standing.revoked_at,JSON.stringify(taken.data))
 const third=await ticket('taken-back'),thirdArgs={...third.args,content:'Your replacement is on its way.'}
 const thirdAsk=await ask(reply,thirdArgs)
 assert.equal((await ownerPage(thirdAsk.path+'/reject',{revision:thirdAsk.view.revision,summary_sha256:thirdAsk.view.summary_sha256})).data.approval.state,'rejected')
 await settle()
 assert.equal(carrying(thirdArgs.content).length,0)

 // A workflow notice the manager's ticket change triggers is a customer kind too: the first change asks with the notice's
 // words and nothing is mailed; his yes makes the change and the workflow mails the customer; later changes need no ask.
 const rules=`/api/dashboard/projects/${project}/workflow-rules`,noticeText='We have raised the priority of your request.'
 const {rule}=await native(rules,{body:{kind:'event',name:'Tell the customer about priority',event_kind:'changed',
  conditions:{all:[{field:'priority',op:'eq',value:'urgent'}]},actions:[{type:'notify',kind:'customer_update',message:noticeText}]}})
 await native(rules+'/'+rule.id+'/publish',{body:{}})
 const notices=()=>carrying(noticeText)
 // A tag can set off a customer notice as well, so adding one asks too; his no leaves neither the tag nor a mail.
 const tagText='We have filed your request.',{rule:tagRule}=await native(rules,{body:{kind:'event',name:'Tell the customer about a tag',event_kind:'changed',
  conditions:{all:[{field:'tags',op:'exists'}]},actions:[{type:'notify',kind:'customer_update',message:tagText}]}})
 await native(rules+'/'+tagRule.id+'/publish',{body:{}})
 const tagged=await ticket('notice-tag'),{ticket_version}=(await call('happytohelp.conversations.read',{id:tagged.args.id})).result.ticket
 const tagAsk=await ask('happytohelp.conversations.update',{id:tagged.args.id,version:ticket_version,add_tags:['Stock question'],idempotency_key:randomUUID()})
 for(const words of ['Add tag: Stock question',tagText])assert.ok(tagAsk.view.summary.items.some(item=>item.includes(words)),JSON.stringify(tagAsk.view.summary))
 assert.equal((await ownerPage(tagAsk.path+'/reject',{revision:tagAsk.view.revision,summary_sha256:tagAsk.view.summary_sha256})).data.approval.state,'rejected')
 await settle()
 assert.equal(carrying(tagText).length,0)
 assert.deepEqual((await call('happytohelp.conversations.read',{id:tagged.args.id})).result.ticket.tags,[])
 await native(rules+'/'+tagRule.id+'/pause',{body:{}})
 const urgent=async label=>{const t=await ticket(label);const row=(await call('happytohelp.conversations.read',{id:t.args.id})).result.ticket
  return {from:t.from,args:{id:t.args.id,version:row.ticket_version,priority:'urgent',idempotency_key:randomUUID()}}}
 const firstNotice=await urgent('notice-first')
 const noticeAsk=await ask('happytohelp.conversations.update',firstNotice.args)
 assert.ok(noticeAsk.view.summary.items.some(item=>item.includes(noticeText)),JSON.stringify(noticeAsk.view.summary))
 assert.match(noticeAsk.view.standing.words,/customer notices/)
 await settle()
 assert.equal(notices().length,0,'no notice before his yes')
 assert.equal((await answer(noticeAsk)).data.approval.state,'executed')
 await settle()
 assert.deepEqual(notices().map(item=>item.to),[[firstNotice.from]])
 const secondNotice=await urgent('notice-second')
 assert.equal((await call('happytohelp.conversations.update',secondNotice.args)).outcome,'done')
 await settle()
 assert.deepEqual(notices().map(item=>item.to),[[firstNotice.from],[secondNotice.from]])
 // His own per-call rule is stricter than his standing yes: the change asks again, and his yes to it makes the change.
 const thirdNotice=await urgent('notice-strict'),fourthNotice=await urgent('notice-each-time')
 await adopt({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'autonomous'},{id:'ask-tickets',class:'standard',do:'approval',approver:['person:'+context.person.sub],wait:'PT1H'}]})
 const strictAsk=await ask('happytohelp.conversations.update',thirdNotice.args)
 assert.equal(strictAsk.view.standing,undefined,'a per-call ask is not a first ask')
 const strictYes=await answer(strictAsk)
 assert.equal(strictYes.data.approval.state,'executed',JSON.stringify(strictYes.data))
 await settle()
 assert.deepEqual(notices().map(item=>item.to).at(-1),[thirdNotice.from])
 // Without a lasting yes either, his yes to this one change still sends the notice its request showed him.
 const notice='happytohelp.workflows.notice.customer'
 await ownerPage('/agents/api/standing/'+await standing(notice)+'/take-back',{})
 assert.equal((await answer(await ask('happytohelp.conversations.update',fourthNotice.args))).data.approval.state,'executed')
 await settle()
 assert.equal(await standing(notice),undefined)
 assert.deepEqual(notices().map(item=>item.to).slice(3),[[fourthNotice.from]])
 await adopt()
 await native(rules+'/'+rule.id+'/pause',{body:{}})
 // After a take-back his next yes stands the kind again, from its own first ask.
 const fourth=await ticket('stands-again'),fourthArgs={...fourth.args,content:'Your order is back in stock.'}
 assert.equal((await answer(await ask(reply,fourthArgs))).data.approval.state,'executed')
 const restood=await standing(reply+'.customer')
 assert.ok(restood&&restood!==replies)
 await settle()
 assert.equal(carrying(fourthArgs.content).length,1)
 // A take-back that lands while a reply is being written refuses that reply whole.
 const raced=await ticket('raced'),racedArgs={...raced.args,content:'This reply loses the race with the take-back.'}
 const lost=resultOf(await rpc('tools/call',{name:reply,arguments:racedArgs},undefined,{'x-test-statement':'INSERT INTO messages',
  'x-test-before-statement':`UPDATE agent_door_standing_approvals SET revoked_at='2026-12-19T00:00:00.000Z',revoked_by='race' WHERE id='${restood}'`}))
 assert.equal(lost._meta['com.runeditrun/error']?.code,'standing_approval_withdrawn',JSON.stringify(lost))
 await settle()
 assert.equal(carrying(racedArgs.content).length,0,'nothing half-sent')
 assert.equal(await standing(reply+'.customer'),undefined)
 // His next yes stands replies again for the rest of this journey.
 const fifth=await ticket('stands-once-more')
 assert.equal((await answer(await ask(reply,{...fifth.args,content:'Thank you for your patience.'}))).data.approval.state,'executed')

 // What one minute's pass leaves for the queue is done before the next. Only mail over the limit keeps waiting.
 const emptied=()=>app.until(async()=>!await app.first('SELECT 1 FROM conversation_outbox WHERE delivered_at IS NULL'),{timeout:5000}).catch(()=>{})
 const settled=async()=>{await settle();await emptied();await settle();await emptied()}
 await startedConversationsJourney({app,native,call,rpc,context,owner,adopt,ask,answer,mail,carrying,settle:settled,standing,inbound:receive,bindings})
 await customerFactsJourney({app,native,call,rpc,context,owner,adopt,ask,answer,mail,carrying,settle:settled,inbound:receive})
 await optOutsJourney({app,native,call,rpc,context,owner,ask,answer,inbound:receive})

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
 assert.ok(pendingReply.view.summary.items.some(item=>item.includes(heldArgs.content)))
 assert.ok(pendingArticle.view.summary.items.includes(heldArticle.content))
 assert.equal((await call(reply,heldArgs)).outcome,'pending')
 assert.equal(mail().length,beforeApproval)
 const heldBefore=(await native(`/api/conversations/${held.args.id}/messages`)).messages
 assert.equal(heldBefore.length,1)
 assert.equal((await publicArticle(heldArticle.slug)).status,404)
 const approve=({path,view})=>person(path+'/approve',{revision:view.revision,summary_sha256:view.summary_sha256,yes:view.yes})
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
