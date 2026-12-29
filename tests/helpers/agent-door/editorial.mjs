import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const publish='happytohelp.articles.publish',unpublish='happytohelp.articles.unpublish',withdraw='happytohelp.articles.withdraw'
const read='happytohelp.articles.read'
const code=result=>result._meta?.['com.runeditrun/error']?.code
const otherAgent=()=>({claims:{act:{sub:randomUUID(),name:'Second editor',specialist:'support agent'}}})
const fresh=args=>({...args,idempotency_key:randomUUID()})

async function needsGrant({request},name,args){
 const response=await request(name,fresh(args),{},{scopes:[read]})
 assert.deepEqual([response.status,response.data.error.data.code],[403,'insufficient_scope'])
}

// Discard the response at the client boundary and stop the actual worker.
// A retry must find the durable outcome without doing the work again.
async function loseResponse({request,app},name,args){
 const response=await request(name,args,{},{stream:true})
 assert.equal(response.status,200)
 await response.body.cancel()
 await app.configure({})
}

async function publicReads({app,owner},guide,visible){
 const path='/api/knowledge/public/'+owner.projectId
 const page=await guide.page()
 assert.equal(page.status,visible?200:404)
 if(visible)assert.equal(page.data.content,guide.body.content)
 for(const suffix of ['/articles','/search?q='+guide.body.slug]){
  const rows=await app.ok(path+suffix)
  assert.equal(rows.some(item=>item.id===guide.id),visible,suffix)
 }
 await publicHtml(app,owner.projectId,guide.body.slug,visible,guide.body.content)
}

export async function publicHtml(app,project,slug,visible,content){
 // Route through the public site in the journey worker, as the server does.
 const headers={'x-test-door':'public'},home='/help/'+project,link=home+'/'+slug
 const html=await app.call(link,{headers})
 assert.equal(html.status,visible?200:404)
 if(content)assert.equal(html.data.includes(content),visible)
 for(const address of [home,home+'/search?keyword='+slug]){
  const listing=await app.call(address,{headers,status:200})
  assert.equal(listing.data.includes('href="'+link+'"'),visible,address)
 }
}

export async function takeDownJourney(work,guide,published){
 const {app,owner,f,mcp,article}=work,{id}=guide
 await publicReads(work,guide,true)
 const current=await article(id)
 assert.equal(current.publication_operation,published.structuredContent.operation)
 const args=fresh({id,source_revision:current.source_revision,publication_operation:current.publication_operation})
 const other=otherAgent()
 assert.equal((await mcp(read,{id},{},other)).structuredContent.article.publication_operation,null)
 assert.equal(code(await mcp(unpublish,fresh(args),{},other)),'publication_not_owned')
 assert.equal(code(await mcp(unpublish,fresh({...args,publication_operation:randomUUID()}))),'publication_not_owned')
 await needsGrant(work,unpublish,args)
 assert.equal(code(await mcp(unpublish,fresh({...args,source_revision:guide.args.source_revision}))),'revision_conflict')
 await f.setPaused(true)
 assert.equal(code(await mcp(unpublish,fresh(args))),'agents_paused')
 await f.setPaused(false)
 await app.configure({})
 await publicReads(work,guide,true)
 await loseResponse(work,unpublish,args)
 await publicReads(work,guide,false)
 const result=await mcp(unpublish,args)
 assert.equal(code(result),undefined)
 assert.deepEqual(result.structuredContent.article,{id,status:'draft'})
 const operation=await mcp('happytohelp.operations.read',{id:result.structuredContent.operation})
 assert.equal(operation.structuredContent.operation.tool,unpublish)
 await publicReads(work,guide,false)
 await app.configure({})
 assert.deepEqual((await mcp(unpublish,args)).structuredContent,result.structuredContent)
 assert.deepEqual((await guide.call()).structuredContent,published.structuredContent)
 await publicReads(work,guide,false)
 const back=await article(id)
 assert.equal(back.content,guide.body.content)
 assert.equal(back.status,'draft')
 assert.equal(back.public_url,null)
 assert.equal(back.publication_operation,null)
 const history=await f.native('/api/knowledge/'+owner.projectId+'/articles/'+id+'/history')
 assert.ok(history.versions.some(row=>row.snapshot.status==='published'&&row.snapshot.content===back.content))
 assert.equal(history.versions[0].snapshot.status,'draft')
 await guide.edit()
 assert.equal((await article(id)).content,'Changed after review.')
 assert.equal(code(await mcp(unpublish,fresh(args))),'revision_conflict')
}

export async function withdrawArticleJourney(work){
 const {app,draft,ask,mcp,article}=work
 const old=await draft('early'),request=await ask(old),id=old.id
 const args=fresh({id,approval_id:request.id})
 const info=async approval=>(await article(id)).publication_requests.find(row=>row.approval_id===approval)
 assert.equal((await info(request.id)).current_draft,true)
 assert.equal(code(await mcp(withdraw,fresh(args))),'current_draft')
 // A new save can have exactly the same words. It still has a new revision
 // and a different key cannot turn the old review into permission.
 await work.f.native('/api/knowledge/'+work.owner.projectId+'/articles',{body:{...old.body,id}})
 const copy=await article(id),same=copy.publication_requests.find(row=>row.approval_id===request.id)
 assert.deepEqual([same.same_text,same.current_draft,same.withdrawable],[true,false,true])
 assert.equal(code(await mcp(publish,fresh({id,source_revision:copy.source_revision,money:'none'}))),'publication_pending')
 await old.edit()
 const later=await article(id)
 const next=await mcp(publish,fresh({id,source_revision:later.source_revision}))
 const nextId=next._meta['com.runeditrun/approval'].id
 const stale=await info(request.id)
 assert.deepEqual([stale.withdrawable,stale.same_text,stale.current_draft],[true,false,false])
 assert.equal((await info(nextId)).current_draft,true)
 const other=otherAgent()
 assert.deepEqual((await mcp(read,{id},{},other)).structuredContent.article.publication_requests,[])
 assert.equal((await mcp(read,{id},{},{scopes:[read]})).structuredContent.article.publication_requests,undefined)
 assert.equal(code(await mcp(withdraw,fresh(args),{},other)),'not_found')
 await needsGrant(work,withdraw,args)
 assert.equal(code(await mcp(withdraw,fresh({...args,id:(await draft('wrong-article')).id}))),'not_found')
 const audit=async()=>JSON.stringify(await app.first(`SELECT a.saved,a.approvals,d.row,d.evidence
  FROM agent_door_approvals a JOIN agent_door_audit d ON d.id=json_extract(a.saved,'$.decision_id') WHERE a.id=?`,request.id))
 const before=await audit()
 assert.notEqual(before,'null')
 const status=(await request.view()).publication
 assert.deepEqual([status.requested_revision,status.current_revision,status.current_draft,status.same_text],
  [old.args.source_revision,later.source_revision,false,false])
 const page=async()=>(await work.person('/agents/approvals/'+request.id)).data
 assert.match(await page(),/The text has changed.*This request cannot publish the current version/)
 await loseResponse(work,withdraw,args)
 const result=await mcp(withdraw,args)
 assert.equal(code(result),undefined)
 assert.deepEqual(result.structuredContent.withdrawn,{id,approval_id:request.id})
 await app.configure({})
 assert.deepEqual((await mcp(withdraw,args)).structuredContent,result.structuredContent)
 assert.equal(code(await mcp(withdraw,fresh(args))),'already_answered')
 assert.equal((await info(request.id)).state,'withdrawn')
 assert.equal((await info(nextId)).state,'pending')
 assert.equal((await request.view()).code,'withdrawn_by_agent')
 const claim=await app.first("SELECT state,json_extract(outcome,'$.code') code FROM agent_door_calls WHERE decision_id=(SELECT json_extract(saved,'$.decision_id') FROM agent_door_approvals WHERE id=?)",request.id)
 assert.deepEqual(claim,{state:'refused',code:'withdrawn_by_agent'})
 assert.equal(code(await old.call()),'withdrawn_by_agent')
 assert.match(await page(),/The author withdrew this request/)
 assert.notEqual((await request.answer()).data.approval?.state,'executed')
 assert.ok(await audit()===before,'original approval, marks, audit and policy evidence are intact')
 assert.equal((await article(id)).content,later.content)
 assert.equal((await article(id)).source_revision,later.source_revision)
 await publicReads(work,old,false)

 const raced=await draft('withdraw-or-decline'),review=await ask(raced)
 await raced.edit()
 const [rejection,retirement]=await Promise.all([review.answer('reject'),mcp(withdraw,fresh({id:raced.id,approval_id:review.id}))])
 const outcome=await review.view()
 if(outcome.state==='rejected'){
  assert.equal(rejection.data.approval.state,'rejected')
  assert.ok(['already_answered','revision_conflict','decision_busy'].includes(code(retirement)))
 }else{
  assert.equal(outcome.code,'withdrawn_by_agent')
  assert.equal(retirement.structuredContent.withdrawn.approval_id,review.id)
  assert.notEqual(rejection.data.approval?.state,'rejected')
 }
 assert.equal((await article(raced.id)).content,'Changed after review.')
 assert.equal((await info(nextId)).state,'pending')
}

export async function ordinaryArticleJourney(work,waiting,request){
 const {app,owner,f,mcp,article,draft,ask,active}=work
 // A fresh ordinary page can go out beside an older first ask. Neither
 // re-signing the policy nor calling under a new key releases that ask.
 await f.advanceRevision()
 await app.configure({})
 const retry=async()=>mcp(publish,fresh({...waiting.args,money:'none'}))
 assert.equal(code(await retry()),'publication_pending')
 assert.equal((await waiting.call())._meta['com.runeditrun/approval'].id,request.id)
 const guide=await draft('track-parcels',{money:'none'})
 const [a,b]=await Promise.all([guide.call(),guide.call()])
 const published=[a,b].find(value=>value.structuredContent?.article)
 assert.ok(published,'one native publication')
 for(const result of [a,b]){
  if(code(result))assert.ok(['call_in_progress','decision_busy','revision_conflict'].includes(code(result)),code(result))
  else assert.deepEqual(result.structuredContent,published.structuredContent)
 }
 assert.equal((await app.first('SELECT count(*) n FROM h2h_agent_operations WHERE tool=? AND target_id=?',publish,guide.id)).n,1)
 assert.deepEqual((await article(guide.id)).publication_requests,[])
 assert.deepEqual(await active(),[])
 await takeDownJourney(work,guide,published)
 assert.equal((await request.view()).state,'pending')
 assert.equal(code(await retry()),'publication_pending')
 await publicReads(work,waiting,false)

 // Even an editor who preserves the words takes responsibility for a new
 // revision. Supplying that newer number cannot appropriate it.
 const changed=await draft('another-editor',{money:'none'})
 await changed.call()
 const live=await article(changed.id)
 await f.native('/api/knowledge/'+owner.projectId+'/articles',{body:{...changed.body,id:changed.id,status:'published'}})
 const edited=await article(changed.id)
 assert.equal(edited.publication_operation,null)
 for(const [revision,why] of [[live.source_revision,'revision_conflict'],[edited.source_revision,'publication_not_owned']])
  assert.equal(code(await mcp(unpublish,fresh({id:changed.id,source_revision:revision}))),why)
 await publicReads(work,changed,true)

 const translated=await draft('translated',{money:'none'})
 await loseResponse(work,publish,translated.args)
 await publicReads(work,translated,true)
 const version=await article(translated.id)
 assert.equal((await translated.call()).structuredContent.operation,version.publication_operation)
 await f.native('/api/knowledge/'+owner.projectId+'/experience',{method:'PUT',body:{defaultLocale:'en',locales:['en','fr']}})
 await f.native('/api/knowledge/'+owner.projectId+'/articles/'+translated.id+'/translations/fr',
  {method:'PUT',body:{title:'Livraisons',content:'Ouvrez la page des commandes.',reviewStatus:'draft'}})
 assert.equal((await article(translated.id)).publication_operation,null)
 assert.equal(code(await mcp(unpublish,fresh({id:translated.id,source_revision:version.source_revision}))),'publication_not_owned')
 await publicReads(work,translated,true)

 for(const [slug,money,content] of [['payment-change','decides','We waive the last instalment.'],['new-price','none','The Team plan costs €37 a month.']]){
  const page=await draft(slug,{money,content}),held=await ask(page)
  assert.equal(held.standing,undefined)
  assert.equal((await held.answer('reject')).data.approval.state,'rejected')
  assert.equal(code(await page.call()),'approval_rejected')
  assert.equal(code(await mcp(publish,fresh({...page.args,money:'none'}))),'approval_rejected')
  assert.equal(code(await mcp(withdraw,fresh({id:page.id,approval_id:held.id}))),'already_answered')
  await publicReads(work,page,false)
 }
 assert.deepEqual(await active(),[])
}

/** The sponsor's role changes while the same Business agent is at work. */
export async function selectedArticlesJourney({app,owner,f,mcp,request,article,draft,person}){
 const email='editor@example.test',sub=randomUUID(),password=randomUUID(),project=owner.projectId
 const manage='/api/management/projects/'+project
 const invite=(await f.native(manage+'/agents',{body:{email}})).data
 await app.ok('/api/identity/accept-token',{body:{token:new URL(invite.invitationUrl).searchParams.get('token'),name:'River Editor',password}})
 const member=await app.ok('/api/identity/login',{body:{email,password}})
 await f.setTeam([{id:sub,email,name:'River Editor',role:'member',invite:1}])
 const create='happytohelp.articles.draft',revise='happytohelp.articles.revise'
 const made=await mcp(create,fresh({title:'Track a parcel',content:'Open Orders and select Track.'}),{},{scopes:[create]})
 const {id}=made.structuredContent.article,current=await article(id),other=await draft('outside-selection')
 const role={name:'Selected help editor',base:'operator',permissions:['knowledge.read','knowledge.publish'],knowledgeArticleIds:[id]}
 const {id:roleId}=(await f.native(manage+'/roles',{body:role})).data
 const change=overrides=>f.native(manage+'/roles/'+roleId,{method:'PUT',body:{...role,...overrides}})
 await f.native(manage+'/agents/'+member.actor.id,{method:'PUT',body:{role:roleId}})
 const editor={claims:{...otherAgent().claims,sub,email,consent:randomUUID()},scopes:[publish,read,revise]}
 const edit=(name,args)=>mcp(name,args,{},editor)
 const selected=async()=>(await edit(read,{id})).structuredContent.article
 assert.equal(code(await edit(publish,fresh({...other.args,money:'none'}))),'not_found')
 const foreign=await app.seedWorkspace('second-company')
 const outsider=await app.ok('/api/knowledge/'+foreign.projectId+'/articles',{token:foreign.tokens.owner,
  body:{title:'Other company',content:'Unrelated page.',status:'draft'}})
 assert.equal(code(await edit(publish,fresh({id:outsider.id,source_revision:1,money:'none'}))),'not_found')
 const result=await edit(publish,fresh({id,source_revision:current.source_revision,money:'none'}))
 assert.equal(result.structuredContent.article.status,'published')
 const live=await selected(),args={id,source_revision:live.source_revision}
 assert.equal(live.publication_operation,result.structuredContent.operation)
 assert.equal((await article(id)).publication_operation,null)
 assert.equal(code(await mcp(unpublish,fresh(args))),'publication_not_owned')
 await change({knowledgeArticleIds:[other.id]})
 assert.equal(code(await edit(unpublish,fresh(args))),'not_found')
 await change({permissions:['knowledge.read']})
 assert.equal(code(await edit(unpublish,fresh(args))),'not_found')
 assert.equal((await selected()).publication_operation,undefined)
 await change({})
 assert.equal((await edit(unpublish,fresh(args))).structuredContent.article.status,'draft')

 // A request may still be pending after one of two reviewers has signed.
 // Even a newer draft cannot let the author erase that mark.
 const both=autonomousPolicy()
 both.rules.push({id:'two-editors',class:'external',do:'approval',approver:['person:'+f.context.person.sub,'person:'+sub],wait:'P1D'})
 await f.advanceRevision(both)
 const source_revision=(await selected()).source_revision
 const pair=await edit(publish,fresh({id,source_revision,money:'none'}))
 const markedId=pair._meta['com.runeditrun/approval'].id,path='/agents/api/approvals/'+markedId
 const view=async()=>(await person(path)).data.approval
 const {revision,summary_sha256,yes}=await view()
 const marked=(await person(path+'/approve',{revision,summary_sha256,yes})).data.approval
 assert.deepEqual([marked.state,marked.approvals.length],['pending',1])
 await edit(revise,fresh({id,source_revision,content:'Choose Track in Orders.'}))
 const partial=(await selected()).publication_requests.find(row=>row.approval_id===markedId)
 assert.deepEqual([partial.same_text,partial.withdrawable],[false,false])
 assert.equal(code(await edit(withdraw,fresh({id,approval_id:markedId}))),'already_answered')
 assert.deepEqual((await view()).approvals,marked.approvals)
 assert.equal((await view()).state,'pending')
 await f.advanceRevision(autonomousPolicy())

 const pending=await edit(publish,fresh({id,source_revision:(await selected()).source_revision,money:'decides'}))
 const approval_id=pending._meta['com.runeditrun/approval'].id
 await edit(revise,fresh({id,source_revision:(await selected()).source_revision,content:'Open Orders, choose a parcel, then Track.'}))
 assert.equal((await selected()).publication_requests.find(row=>row.approval_id===approval_id).withdrawable,true)
 await change({knowledgeArticleIds:[]})
 assert.equal(code(await edit(withdraw,fresh({id,approval_id}))),'not_found')
 const pendingState=()=>app.first('SELECT state,result FROM agent_door_approvals WHERE id=?',approval_id)
 assert.deepEqual(await pendingState(),{state:'pending',result:null})
 await change({})
 // A signed revocation expires this consent's pending calls in the door.
 // A later unauthorized request must not record a withdrawal in its place.
 await f.revokeConsent(editor.claims.consent)
 assert.deepEqual(await pendingState(),{state:'expired',result:null})
 assert.equal((await request(withdraw,fresh({id,approval_id}),{},editor)).status,401)
 assert.deepEqual(await pendingState(),{state:'expired',result:null})
 assert.equal((await article(id)).content,'Open Orders, choose a parcel, then Track.')
}
