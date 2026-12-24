import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {firstAskWaitJourney} from '../helpers/agent-door/first-ask-wait.mjs'
import {firstYesFromBusinessJourney,unprovenOwnerJourney} from '../helpers/agent-door/owner-door.mjs'
import {sponsorBindingFixture} from '../helpers/agent-door/sponsor-binding-fixture.mjs'
import {autonomousPolicy, policyEnvelope, seconds, signJws} from '../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const publish='happytohelp.articles.publish', surface=publish+'.public'
const read='happytohelp.articles.read', operation='happytohelp.operations.read'
const error=result=>result._meta['com.runeditrun/error']?.code
const receipt=result=>result._meta['com.runeditrun/receipt']
const approval=result=>result._meta['com.runeditrun/approval']?.id

async function setup(t,effects=false){
 const document=effects?JSON.parse(await readFile(new URL('../fixtures/business-effect-policy.json',import.meta.url))):autonomousPolicy()
 const sub=effects?document.rules.find(rule=>rule.class==='customer-send').approver[0].slice(7):undefined
 const f=await sponsorBindingFixture({document,sub,withTicket:false})
 const {app,owner,context,native}=f
 t.after(async()=>{await app.close();assert.deepEqual(app.requests,[])})
 await f.connect()
 if(effects){
  const {door}=await f.advanceRevision()
  assert.ok(door.effects.surfaces.includes(surface))
 }else await f.adopt()
 const cookie='h2h_session='+owner.token
 const person=(path,body,headers={})=>app.call(path,{body,headers:{Origin:app.origin,Cookie:cookie,...headers}})
 const mcp=async(name,args,headers={})=>{
  const method='tools/call',version=headers['MCP-Protocol-Version']??'2026-07-28',scopes=[publish,read,operation]
  const token=effects?await f.boundBearer(scopes,context.consent):await f.bearer(scopes)
  const response=await app.call('/mcp',{token,headers:{'Mcp-Method':method,'Mcp-Name':name,
   'MCP-Protocol-Version':version,Accept:'application/json, text/event-stream',...headers},
   body:{jsonrpc:'2.0',id:randomUUID(),method,params:{name,arguments:args,_meta:{
    'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
  assert.ok(response.data.result,JSON.stringify(response.data))
  return response.data.result
 }
 const article=async id=>(await mcp(read,{id})).structuredContent.article
 const draft=async slug=>{
  const body={title:'Guide for '+slug,slug,content:'Open the shipping tab for '+slug+'.',status:'draft'}
  const save=body=>native('/api/knowledge/'+owner.projectId+'/articles',{body})
  const {id}=await save(body)
  const args={id,source_revision:(await article(id)).source_revision,idempotency_key:randomUUID()}
  return {id,args,body,edit:()=>save({...body,id,content:'Changed after review.'}),
   page:()=>app.call('/api/knowledge/public/'+owner.projectId+'/articles/'+slug),
   call:headers=>mcp(publish,args,headers)}
 }
 const ask=async guide=>{
  const pending=await guide.call()
  assert.equal(pending.resultType,'input_required',JSON.stringify(pending))
  const id=approval(pending),path='/agents/api/approvals/'+id
  const view=async()=>(await person(path)).data.approval
  const {revision,summary_sha256,summary,approvers,standing,yes}=await view()
  assert.deepEqual(approvers,['person:'+context.person.sub])
  assert.ok(summary.items.includes(guide.body.content))
  assert.equal((await guide.page()).status,404)
  const answer=(action='approve',headers)=>person(path+'/'+action,{revision,summary_sha256,yes},headers)
  return {id,path,view,answer,standing,summary,revision,summary_sha256}
 }
 const relay=async()=>{
  const {issuer,installationId,kid,privateKey}=context.signer,iat=seconds()
  const pull=await signJws(privateKey,kid,'rer-standing-approvals-read+jwt',{v:1,iss:issuer,aud:app.origin,
   sub:installationId,owner:context.person.sub,business:context.business,jti:randomUUID(),iat,exp:iat+60})
  return (await app.ok('/api/rer/standing-approvals-read',{body:{pull}})).standing
 }
 const list=async()=>(await person('/agents/api/standing')).data.standing
 const active=async()=>(await list()).filter(row=>!row.revoked_at)
 return {f,app,owner,context,person,mcp,article,draft,ask,list,active,relay}
}

test('a changed draft cannot authorize another article or supersede another owner decision',async t=>{
 const {app,article,draft,ask,active}=await setup(t)
 const stale=await draft('stale'),opened=await ask(stale)
 assert.equal(opened.standing.surface,surface)
 const waiting=await draft('waiting'),second=await ask(waiting)
 await stale.edit()
 const refused=(await opened.answer()).data.approval
 assert.equal(refused.state,'refused')
 assert.equal(refused.code,'revision_conflict')
 assert.equal((await stale.page()).status,404)
 assert.equal((await article(stale.id)).content,'Changed after review.')
 const next=await draft('later'),result=await next.call()
 assert.deepEqual({standing:(await active()).length,other:(await second.view()).state,
  next:result.resultType,anonymous:(await next.page()).status},
  {standing:0,other:'pending',next:'input_required',anonymous:404})
 assert.equal(error(await stale.call()),'revision_conflict')
 assert.equal((await opened.answer()).data.approval.code,'revision_conflict')
 assert.equal(approval(await waiting.call()),second.id)
 assert.equal((await second.answer('reject')).data.approval.state,'rejected')
 assert.equal(error(await waiting.call()),'approval_rejected')
 const raced=await draft('changed-during-commit'),review=await ask(raced)
 const changed=await review.answer('approve',{'x-test-statement':'INSERT INTO knowledge_articles',
  'x-test-before-statement':`UPDATE knowledge_articles SET content='New at commit' WHERE id='${raced.id}'`})
 assert.equal(changed.data.approval.code,'revision_conflict')
 assert.equal((await raced.page()).status,404)
 assert.equal((await article(raced.id)).content,'New at commit')
 assert.deepEqual(await active(),[])
 assert.equal(approval(await next.call()),approval(result))
 assert.equal((await app.first('SELECT count(*) n FROM h2h_agent_operations WHERE tool=?',publish)).n,0)
})

test('an exact first publication stands once, with native and public readback, even weeks after the ask',async t=>{
 const {f,app,owner,person,article,mcp,draft,ask,active}=await setup(t)
 const first=await draft('first'),opened=await ask(first)
 const waiting=await draft('other'),second=await ask(waiting)
 const legacy=await first.call({'MCP-Protocol-Version':'2025-11-25'})
 assert.equal(error(legacy),'approval_required')
 assert.equal(legacy._meta['com.runeditrun/error'].approval.id,opened.id)
 assert.equal(legacy.structuredContent,undefined)
 const stranger=await app.seedWorkspace('unrelated')
 assert.equal((await opened.answer('approve',{Cookie:'h2h_session='+stranger.tokens.owner})).status,401)
 assert.equal((await person(opened.path+'/approve',{revision:1,summary_sha256:'wrong'})).status,409)
 assert.equal((await opened.answer('approve',{Origin:'https://wrong.example'})).status,401)
 assert.equal((await opened.answer('approve',{Cookie:''})).status,401)
 await unprovenOwnerJourney({app,owner,person,opened,waiting:2})
 const {revision,summary_sha256}=opened,unnamed=await person(opened.path+'/approve',{revision,summary_sha256})
 assert.deepEqual([unnamed.status,unnamed.data.code,(await opened.view()).state],[409,'approval_summary_mismatch','pending'],'a yes that names no effect is not used')
 const page=await person('/agents/approvals/'+opened.id)
 assert.ok(page.data.includes('name="yes" value="standing"'))
 assert.ok(page.data.includes(opened.standing.words))
 assert.ok(page.data.includes(first.body.content))
 assert.deepEqual(await active(),[])
 // That yes did nothing, so only one to the request as he reads it now counts.
 assert.equal((await opened.answer()).data.code,'approval_interrupted')
 const {yes,returned:{again_from}}=await opened.view(),answer=await person(opened.path+'/approve',{revision,summary_sha256,yes,again_from})
 assert.equal(answer.data.approval?.state,'executed',JSON.stringify(answer.data))
 const [grant]=await active()
 assert.equal(grant.granted_by_approval,opened.id)
 assert.equal(grant.in_force,true)
 // The other request waits for its own yes, and the agent sees that the kind is now allowed.
 assert.equal((await second.view()).state,'pending')
 const still=(await waiting.call())._meta['com.runeditrun/approval']
 assert.deepEqual([still.id,still.standing_approval],[second.id,grant.id])
 assert.equal((await waiting.page()).status,404)
 assert.equal((await second.answer()).data.approval.state,'executed')
 assert.equal((await waiting.page()).data.content,waiting.body.content)
 assert.deepEqual(await active(),[grant])
 const result=await first.call()
 assert.equal(receipt(result).approval_id,opened.id)
 assert.deepEqual(receipt(result).approved_by,[owner.userId])
 const next=await draft('next'),later=await next.call()
 assert.equal(receipt(later).standing_approval,grant.id)
 for(const [guide,response] of [[first,result],[next,later]]){
  const content=response.structuredContent
  assert.deepEqual(content.article,{id:guide.id,status:'published'})
  assert.equal((await article(guide.id)).status,'published')
  assert.equal((await guide.page()).data.content,guide.body.content)
  const work=(await mcp(operation,{id:content.operation})).structuredContent.operation
  assert.equal(work.tool,publish)
  assert.equal(work.target_id,guide.id)
  assert.deepEqual((await guide.call()).structuredContent,content)
 }
 assert.equal((await app.first('SELECT count(*) n FROM h2h_agent_operations WHERE tool=?',publish)).n,3)
 const taken=await person('/agents/api/standing/'+grant.id+'/take-back',{})
 assert.ok(taken.data.standing.revoked_at)
 assert.equal((await opened.answer()).data.approval.state,'executed')
 assert.deepEqual(await active(),[])
 assert.equal((await person('/agents/api/standing/'+grant.id)).data.standing.code,undefined)
 const last=await draft('after-withdrawal')
 await firstYesFromBusinessJourney({f,person,opened:await ask(last)})
 assert.equal((await last.page()).data.content,last.body.content)
 await firstAskWaitJourney(t)
})

test('signed daily rules require a seed and failed delivery leaves the prior policy in force',async t=>{
 const {app,context,person,draft,ask}=await setup(t)
 const state=async()=>(await person('/agents/api/state')).data.policy
 const envelope=async()=>(await app.first('SELECT envelope FROM agent_door_state WHERE id=1')).envelope
 const adopted=async()=>(await app.first("SELECT count(*) n FROM agent_door_events WHERE json_extract(event,'$.type')='policy.adopted'")).n
 const prior=await envelope()
 const daily={id:'daily',class:'external',do:'blocked',max_per_day:5}
 const deliver=async(rule,revision)=>{
  const document=autonomousPolicy()
  document.rules.push(rule)
  const {policy}=await policyEnvelope(context,document,{seq:revision,revision})
  return app.call('/api/rer/agent-policy',{body:{policy}})
 }
 assert.equal(await adopted(),1)
 const invalid=await deliver(daily,2)
 assert.equal(invalid.status,400)
 assert.deepEqual(invalid.data,{code:'policy_document_invalid',path:'$.rules[1].seed'})
 assert.equal(await envelope(),prior)
 assert.equal(await adopted(),1)
 assert.equal((await state()).revision,1)
 const held=await ask(await draft('prior-policy'))
 assert.equal((await held.view()).revision,1)
 assert.equal((await held.answer('reject')).data.approval.state,'rejected')
 const other=await deliver({...daily,seed:'another-seed'},3)
 assert.deepEqual(other.data.adopted,{seq:3,revision:3})
 assert.equal(JSON.parse(await envelope()).document.rules[1].seed,'another-seed')
 const unrelated=await ask(await draft('other-seed'))
 assert.equal(unrelated.standing.surface,surface)
 const local=await deliver({...daily,seed:'happytohelp'},4)
 assert.deepEqual(local.data.adopted,{seq:4,revision:4})
 assert.equal((await state()).revision,4)
 assert.equal(await adopted(),3)
 const blocked=await draft('blocked')
 assert.equal(error(await blocked.call()),'policy_blocked')
 assert.equal((await blocked.page()).status,404)
 assert.equal((await unrelated.answer()).data.approval.code,'policy_blocked')
})

test('an interrupted owner decision cannot confer standing, replay, or erase an outstanding ask',async t=>{
 const {app,draft,ask,active}=await setup(t)
 const first=await draft('interrupted'),opened=await ask(first)
 const waiting=await draft('pending'),other=await ask(waiting)
 const response=await opened.answer('approve',{'x-test-fault':'db-interrupt','x-test-statement':'INSERT INTO knowledge_articles'})
 assert.equal(response.status,503)
 assert.equal((await first.page()).data.content,first.body.content)
 const saved=()=>app.first('SELECT state,result,approvals FROM agent_door_approvals WHERE id=?',opened.id)
 const before=await saved()
 assert.equal(before.state,'executing')
 assert.equal(before.result,null)
 const nativeReceipt=JSON.parse((await app.first('SELECT result_json FROM h2h_agent_operations WHERE target_id=?',first.id)).result_json)
 assert.equal(nativeReceipt.decision_id,(await opened.view()).decision_id)
 assert.equal(nativeReceipt.source_revision,String(first.args.source_revision))
 assert.equal(JSON.parse(before.approvals).length,1)
 await app.configure({})
 assert.deepEqual(await active(),[])
 assert.equal((await other.view()).state,'pending')
 await opened.answer()
 await first.call()
 assert.deepEqual(await saved(),before)
 assert.equal((await app.first('SELECT count(*) n FROM h2h_agent_operations WHERE tool=?',publish)).n,1)
 // A minute later the article itself tells how the yes ended. Looking publishes nothing, and it still brings no lasting yes.
 app.ahead=65_000
 assert.equal((await opened.view()).state,'executed')
 app.ahead=0
 assert.equal((await app.first('SELECT count(*) n FROM h2h_agent_operations WHERE tool=?',publish)).n,1)
 assert.deepEqual(await active(),[])
 await ask(await draft('after-interruption'))
})

test('Stop, Resume, stricter policy and withdrawal preserve the history of the original grant',async t=>{
 const {app,f,context,draft,ask,active,relay,person}=await setup(t)
 const late=await ask(await draft('paused-before-answer'))
 await f.setPaused(true)
 assert.equal((await late.answer()).data.approval.code,'agents_paused')
 await f.setPaused(false)
 assert.deepEqual(await active(),[])
 const original=await draft('approved'),first=await ask(original)
 assert.equal((await first.answer()).data.approval.state,'executed')
 const [grant]=await active()
 // Pre-upgrade native operations have an empty result. The durable approval
 // receipt remains authoritative after the short-lived call record expires.
 await app.db.prepare("UPDATE h2h_agent_operations SET result_json='{}' WHERE tool=? AND target_id=?").bind(publish,original.id).run()
 await app.db.prepare('DELETE FROM agent_door_calls WHERE key=?').bind(original.args.idempotency_key).run()
 await original.edit()
 assert.equal((await original.page()).status,404)
 assert.equal((await relay())[0].id,grant.id)
 const held=await draft('paused-after-answer')
 await f.setPaused(true)
 assert.equal((await relay())[0].in_force,false)
 assert.equal(error(await held.call()),'agents_paused')
 await f.setPaused(false)
 assert.equal((await relay())[0].in_force,true)
 assert.equal((await held.page()).status,404)
 assert.equal((await person('/agents/api/pause',{paused:true})).data.paused.local,true)
 assert.equal(error(await held.call()),'agents_paused')
 await person('/agents/api/pause',{paused:false})
 assert.equal((await held.page()).status,404)
 const strict=autonomousPolicy()
 strict.rules.push({id:'one-time',class:'external',do:'approval',approver:['person:'+context.person.sub],wait:'PT1H'})
 await f.advanceRevision(strict)
 assert.equal((await relay())[0].in_force,false)
 const one=await draft('per-call'),once=await ask(one)
 assert.equal(once.standing,undefined)
 await one.edit()
 assert.equal((await once.answer()).data.approval.code,'revision_conflict')
 const other=await draft('per-call-again'),approved=await ask(other)
 assert.equal(approved.standing,undefined)
 assert.equal((await approved.answer()).data.approval.state,'executed')
 assert.equal(receipt(await other.call()).approval_id,approved.id)
 await f.advanceRevision(autonomousPolicy())
 await app.configure({})
 assert.deepEqual(await active(),[grant])
 assert.equal(receipt(await (await draft('resumed')).call()).standing_approval,grant.id)
 const race=await draft('take-back')
 const lost=await race.call({'x-test-statement':'INSERT INTO knowledge_articles',
  'x-test-before-statement':`UPDATE agent_door_standing_approvals SET revoked_at='2026-12-20T00:00:00Z',revoked_by='race' WHERE id='${grant.id}'`})
 assert.equal(error(lost),'standing_approval_withdrawn')
 assert.equal((await race.page()).status,404)
 assert.deepEqual(await relay(),[])
 await ask(await draft('new-decision'))
})

test('catalogue 2 also requires successful publication of the owner-reviewed plan',async t=>{
 const {draft,ask,active,relay}=await setup(t,true)
 const stale=await draft('plan-changed'),failed=await ask(stale)
 await stale.edit()
 assert.equal((await failed.answer()).data.approval.code,'revision_conflict')
 assert.deepEqual(await relay(),[])
 const guide=await draft('plan'),review=await ask(guide)
 assert.equal(review.standing.surface,surface)
 assert.equal((await review.answer()).data.approval.state,'executed')
 assert.equal((await guide.page()).data.content,guide.body.content)
 const [grant]=await active()
 assert.equal(grant.granted_by_approval,review.id)
 const next=await draft('plan-next')
 assert.equal(receipt(await next.call()).standing_approval,grant.id)
 assert.equal((await next.page()).data.content,next.body.content)
})

// Prior versions inserted this row in the mark batch, before the refusal.
// Stage that history in the real store without modifying the failed decision.
test('an old premature row is inert, retains evidence and leaves room for a fresh grant',async t=>{
 const {app,owner,context,draft,ask,active,list,relay}=await setup(t)
 const changed=await draft('legacy'),prior=await ask(changed)
 await changed.edit()
 assert.equal((await prior.answer()).data.approval.code,'revision_conflict')
 const decision=()=>app.first('SELECT * FROM agent_door_approvals WHERE id=?',prior.id)
 const before=await decision(),old=randomUUID()
 const insert=async(id,kind,source)=>app.db.prepare(`INSERT INTO agent_door_standing_approvals
  (id,business,installation,owner,native_owner,surface,rule,classes,granted_at,granted_by_approval)
  VALUES(?,?,?,?,?,?,'ask-customer-send','["external"]',?,?)`)
  .bind(id,context.business,context.signer.installationId,context.person.sub,owner.userId,kind,new Date().toISOString(),source).run()
 await insert(old,surface,prior.id)
 const reply=randomUUID()
 await insert(reply,'happytohelp.conversations.reply.customer',randomUUID())
 await app.configure({})
 const ids=rows=>rows.map(row=>row.id)
 assert.deepEqual(ids(await relay()),[reply])
 const unconfirmed=(await list()).find(row=>row.id===old)
 assert.equal(unconfirmed.in_force,false)
 assert.equal(unconfirmed.code,'publication_unconfirmed')
 assert.equal(unconfirmed.granted_by_approval,prior.id)
 assert.equal(unconfirmed.revoked_at,null)
 assert.equal((await app.first('SELECT revoked_at FROM agent_door_standing_approvals WHERE id=?',old)).revoked_at,null)
 const fresh=await draft('new-review'),review=await ask(fresh)
 assert.equal((await review.answer()).data.approval.state,'executed')
 assert.equal((await fresh.page()).data.content,fresh.body.content)
 assert.equal((await changed.page()).status,404)
 assert.deepEqual(await decision(),before)
 const history=await list()
 assert.equal(history.length,3)
 assert.equal(history.find(row=>row.id===old).code,'publication_unconfirmed')
 assert.equal(history.find(row=>row.id===old).in_force,false)
 assert.deepEqual(ids(await active()).sort(),ids(history.filter(row=>row.in_force)).sort())
 assert.equal((await app.first('SELECT revoked_by FROM agent_door_standing_approvals WHERE id=?',old)).revoked_by,'system:publication-unconfirmed')
 const next=history.find(row=>row.granted_by_approval===review.id)
 assert.equal(receipt(await (await draft('following')).call()).standing_approval,next.id)
 assert.deepEqual(ids(await relay()).sort(),[next.id,reply].sort())
})

test('two competing first answers cannot replace or revive standing',async t=>{
 const {app,draft,ask,list,person}=await setup(t)
 const one=await draft('one'),two=await draft('two')
 const a=await ask(one),b=await ask(two)
 await Promise.all([a.answer(),b.answer(),a.answer()])
 const grants=await list()
 assert.equal(grants.length,1)
 const grant=grants[0]
 for(const [guide,request] of [[one,a],[two,b]]){
  assert.equal((await request.view()).state,'executed')
  assert.equal((await guide.page()).data.content,guide.body.content)
  assert.equal(receipt(await guide.call()).approval_id,request.id)
 }
 const operations=()=>app.sql('SELECT target_id FROM h2h_agent_operations WHERE tool=? ORDER BY target_id',publish)
 const before=await operations()
 assert.equal(new Set(before.map(row=>row.target_id)).size,before.length)
 assert.ok((await person('/agents/api/standing/'+grant.id+'/take-back',{})).data.standing.revoked_at)
 await a.answer()
 await b.answer()
 assert.deepEqual(await operations(),before)
 assert.equal((await list()).length,1)
 await ask(await draft('after-race'))
})

test('lost responses before execution and after a durable receipt do not replay the action',async t=>{
 const {app,person,draft,ask,active,relay}=await setup(t)
 const pending=await draft('marked'),mark=await ask(pending)
 const interrupt=pattern=>({'x-test-fault':'db-interrupt','x-test-statement':pattern})
 const early=await mark.answer('approve',interrupt('UPDATE agent_door_approvals SET state=.*,approvals='))
 assert.equal(early.status,503)
 // The lost request still held the decision lease. It ends by itself within 30 seconds; end it now.
 await app.db.prepare('UPDATE agent_door_state SET decision_until=0 WHERE id=1').run()
 assert.equal((await pending.page()).status,404)
 assert.deepEqual(await relay(),[])
 await mark.answer()
 assert.equal((await pending.page()).status,404)
 const stopped=await draft('stop-at-receipt'),last=await ask(stopped)
 const interrupted=await last.answer('approve',{'x-test-statement':'UPDATE agent_door_approvals SET state=.*,result=',
  'x-test-before-statement':'UPDATE agent_door_state SET local_paused=1 WHERE id=1'})
 assert.equal(interrupted.data.approval.state,'executed')
 assert.equal((await stopped.page()).data.content,stopped.body.content)
 await app.db.prepare('UPDATE agent_door_state SET local_paused=0 WHERE id=1').run()
 assert.deepEqual(await active(),[])
 const done=await draft('durable'),review=await ask(done)
 const late=await review.answer('approve',interrupt('UPDATE agent_door_approvals SET state=.*,result='))
 assert.equal(late.status,503)
 assert.equal((await done.page()).data.content,done.body.content)
 await app.configure({})
 const [grant]=await active()
 assert.equal(grant.granted_by_approval,review.id)
 assert.equal((await review.answer()).data.approval.state,'executed')
 assert.equal(receipt(await done.call()).approval_id,review.id)
 assert.deepEqual(await active(),[grant])
 assert.equal((await app.first('SELECT count(*) n FROM h2h_agent_operations WHERE tool=?',publish)).n,2)
 assert.equal((await pending.page()).status,404)
 // The first yes never began. A minute later its request waits for him again, and only a yes to what he reads now publishes it, once.
 app.ahead=65_000
 const again=await mark.view()
 app.ahead=0
 assert.equal(again.state,'pending')
 assert.equal((await mark.answer()).data.code,'approval_interrupted')
 assert.equal((await pending.page()).status,404)
 const {revision,summary_sha256,yes,returned}=again
 for(let twice=0;twice<2;twice++)assert.equal((await person(mark.path+'/approve',{revision,summary_sha256,yes,again_from:returned.again_from})).data.approval.state,'executed')
 assert.equal((await pending.page()).data.content,pending.body.content)
 assert.equal((await app.first('SELECT count(*) n FROM h2h_agent_operations WHERE tool=?',publish)).n,3)
})
