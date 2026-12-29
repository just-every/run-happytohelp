// Run from the project root against a local archive of the unchanged 0.4.156
// source. Use the same frozen dependencies in both workers. No live endpoint.
//   previous=$(mktemp -d "$HOME/h2h-previous.XXXXXXXX")
//   git archive f4318e79053493c636fabb9a891c844e33621622 | tar -x -C "$previous"
//   ln -s "$PWD/node_modules" "$previous/node_modules"
//   node tests/helpers/agent-door/editorial-upgrade.mjs "$previous"
// Remove the temporary archive when finished. The journey closes each worker
// before opening the next one and removes its own disposable store on exit.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtemp,readdir,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,relative,resolve} from 'node:path'
import {autonomousPolicy,policyEnvelope} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {startApp} from '../../journeys/kit/app.mjs'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {publicationClient} from './publication-client.mjs'
import {publicHtml} from './editorial.mjs'

const publish='happytohelp.articles.publish',take='happytohelp.articles.unpublish',end='happytohelp.articles.withdraw'
const error=r=>r._meta['com.runeditrun/error']?.code
const reference=r=>r._meta['com.runeditrun/approval'].id
const fresh=args=>({...args,idempotency_key:randomUUID()})
assert.ok(process.argv[2],'Supply the directory containing the previous source.')
const previous=resolve(process.argv[2]),entry=relative(process.cwd(),join(previous,'tests/journeys/kit/app-worker.ts'))
assert.notEqual(previous,process.cwd())
// The journey kit applies the checkout's migrations once to the empty store.
// Require the original version to have precisely those migrations.
const migrations=async dir=>(await readdir(join(dir,'migrations'))).filter(name=>name.endsWith('.sql')).sort()
const schema=await migrations(previous)
assert.deepEqual(schema,await migrations('.'))
for(const name of schema)assert.ok((await readFile(join(previous,'migrations',name))).equals(await readFile(join('migrations',name))),name)

async function replay(reviewed){
 const persist=await mkdtemp(join(tmpdir(),'h2h-editorial-'))
 let app
 try{
  const document=reviewed??autonomousPolicy(),sub=reviewed?.rules.find(rule=>rule.class==='customer-send').approver[0].slice(7)
  const f=await sponsorBindingFixture({document,sub,fresh:true,withTicket:false,start:options=>startApp({...options,entry,persist})})
  app=f.app
  await f.connect()
  if(reviewed){
   const {door}=await f.advanceRevision()
   assert.ok(door.effects.surfaces.includes(publish+'.public'))
   assert.ok(!door.effects.surfaces.includes(take)&&!door.effects.surfaces.includes(end))
  }else await f.adopt()
  const {bindings,origin}=app,{projectId,token}=f.owner
  let client=publicationClient(f,app,!!reviewed)
  const reopen=async old=>{
   assert.equal(app.requests.length,0)
   await app.close()
   app=null
   app=await startApp({origin,bindings,persist,captureQueue:true,cf:{country:'AU'},migrate:false,...(old?{entry}:{})})
   client=publicationClient(f,app,!!reviewed)
  }
  const api='/api/knowledge/public/'+projectId
  const hidden=async slug=>{
   assert.equal((await app.call(api+'/articles/'+slug)).status,404)
   for(const tail of ['/articles','/search?q='+slug])assert.ok(!(await app.ok(api+tail)).some(article=>article.slug===slug))
   await publicHtml(app,projectId,slug,false)
  }
  const visible=async slug=>{
   assert.equal((await app.call(api+'/articles/'+slug)).status,200)
   await publicHtml(app,projectId,slug,true)
  }
  const save=body=>app.ok('/api/knowledge/'+projectId+'/articles',{token,body})
  const make=async(slug,money='none')=>{
   const data={slug,title:'Guide for '+slug,content:'Find the tab for '+slug+' under Tools.',status:'draft'}
   const {id}=await save(data)
   const args=fresh({id,money,source_revision:(await client.article(id)).source_revision})
   return {id,slug,args,edit:content=>save({...data,id,content})}
  }
  const retry=item=>client.mcp(publish,item.args)
  const another=item=>client.mcp(publish,fresh({...item.args,money:'none'}))
  const pending=async item=>{
   const result=await retry(item)
   assert.equal(result.resultType,'input_required')
   const approval=reference(result),path='/agents/api/approvals/'+approval
   const view=async()=>(await client.person(path)).data.approval
   const {revision,summary_sha256,yes}=await view()
   const answer=async(verb='approve')=>(await client.person(path+'/'+verb,{revision,summary_sha256,yes})).data.approval
   return {...item,approval,view,answer}
  }
  const capture=async()=>JSON.stringify(await app.sql('SELECT id,saved,state,approvals,result,version FROM agent_door_approvals ORDER BY id'))
  const grants=async()=>(await client.person('/agents/api/standing')).data.standing.length
  const waiting=await pending(await make('prior-waiting')),stale=await pending(await make('prior-obsolete'))
  if(reviewed){
   const live=await pending(await make('prior-reviewed'))
   await stale.edit('Changed since the reviewed plan.')
   assert.equal((await live.answer()).state,'executed')
   await visible(live.slug)
   const before=await capture()
   await reopen(false)
   // A new receiver must not add unreviewed surfaces to the signed adoption.
   const current=await client.article(live.id)
   assert.ok(current.publication_operation)
   const down=await client.mcp(take,fresh({id:live.id,source_revision:current.source_revision}))
   const withdraw=await client.mcp(end,fresh({id:stale.id,approval_id:stale.approval}))
   for(const result of [down,withdraw])assert.equal(error(result),'effect_surface_unsupported')
   await visible(live.slug)
   const anotherPage=await make('new-under-prior-plan')
   assert.equal(error(await retry(anotherPage)),'takedown_unavailable')
   await hidden(anotherPage.slug)
   assert.equal(reference(await retry(waiting)),waiting.approval)
   assert.ok(before===await capture(),'earlier decisions and plans are unchanged')
   assert.equal((await waiting.answer()).state,'executed')
   await visible(waiting.slug)
   assert.equal((await stale.view()).state,'pending')
   assert.equal(app.requests.length,0)
   console.log('Original catalogue 2 adoption refused both new controls. A prior plan executed only on its own approval.')
   return
  }
  const sibling=await pending({...stale,args:fresh(stale.args)})
  assert.notEqual(stale.approval,sibling.approval)
  const money=await pending(await make('prior-price','decides')),denied=await pending(await make('prior-no','decides'))
  const published=await pending(await make('prior-online','decides'))
  assert.equal((await denied.answer('reject')).state,'rejected')
  assert.equal((await published.answer()).state,'executed')
  await visible(published.slug)
  await stale.edit('Revised before installing the new worker.')
  const untouched=await capture()
  assert.equal(await grants(),0)
  console.log('0.4.156 recorded four pending requests, one denial and one reviewed publication.')

  await reopen(false)
  assert.ok(untouched===await capture(),'same stored approval records on upgrade')
  for(const item of [waiting,stale,sibling,money,denied]){
   await hidden(item.slug)
   const rows=(await client.article(item.id)).publication_requests
   const row=rows.find(row=>row.approval_id===item.approval)
   assert.equal(row.withdrawable,item.id===stale.id)
   assert.equal(row.same_text,item.id!==stale.id)
  }
  assert.equal((await waiting.view()).publication.current_draft,true)
  assert.equal((await stale.view()).publication.same_text,false)
  const {policy}=await policyEnvelope(f.context,autonomousPolicy(),{seq:2,revision:2})
  assert.equal((await app.call('/api/rer/agent-policy',{body:{policy}})).status,200)
  await app.configure({})
  assert.equal(reference(await retry(waiting)),waiting.approval)
  assert.equal(error(await another(waiting)),'publication_pending')
  assert.equal(error(await another(denied)),'approval_rejected')
  assert.equal(error(await retry(denied)),'approval_rejected')
  assert.equal(error(await retry(stale)),'revision_conflict')
  assert.equal(reference(await retry(money)),money.approval)
  const ordinary=await make('independent'),sent=await retry(ordinary)
  assert.equal(sent.structuredContent.article.status,'published')
  await visible(ordinary.slug)
  assert.equal(await grants(),0)
  assert.ok(untouched===await capture(),'historical requests unchanged by reads, retries, policy and new work')

  const withdraw=fresh({id:stale.id,approval_id:stale.approval})
  const ended=await client.mcp(end,withdraw)
  assert.equal(ended.structuredContent.withdrawn.approval_id,stale.approval)
  assert.equal(error(await retry(stale)),'withdrawn_by_agent')
  assert.equal((await client.article(stale.id)).content,'Revised before installing the new worker.')
  assert.equal((await sibling.view()).state,'pending')
  for(const item of [ordinary,published]){
   const current=await client.article(item.id)
   assert.ok(current.publication_operation)
   const args=fresh({id:item.id,source_revision:current.source_revision,publication_operation:current.publication_operation})
   assert.equal((await client.mcp(take,args)).structuredContent.article.status,'draft')
   await hidden(item.slug)
  }
  assert.equal(await grants(),0)
  const roundtrip=await capture()
  console.log('Current worker retired only one of two sibling requests and took down the old and new pages.')

  await reopen(true)
  for(const item of [ordinary,published,stale,waiting,money,denied])await hidden(item.slug)
  assert.equal((await client.article(published.id)).status,'draft')
  assert.equal((await stale.view()).code,'withdrawn_by_agent')
  for(const item of [waiting,sibling,money])assert.equal((await item.view()).state,'pending')
  assert.ok(roundtrip===await capture(),'return to base left history intact')
  assert.equal(await grants(),0)
  console.log('Original worker reopened the store. Both drafts stayed private and pending work stayed pending.')

  await reopen(false)
  assert.ok(roundtrip===await capture(),'return to updated worker preserved history')
  assert.equal((await client.mcp(end,withdraw)).structuredContent.operation,ended.structuredContent.operation)
  assert.equal((await retry(ordinary)).structuredContent.operation,sent.structuredContent.operation)
  await hidden(ordinary.slug)
  assert.equal((await money.answer()).state,'executed')
  await visible(money.slug)
  assert.equal(await grants(),0)
  assert.equal((await waiting.answer()).state,'executed')
  await visible(waiting.slug)
  assert.equal(await grants(),1)
  assert.equal((await denied.view()).state,'rejected')
  assert.equal((await stale.view()).code,'withdrawn_by_agent')
  assert.equal((await sibling.view()).state,'pending')
  assert.equal(app.requests.length,0)
  console.log('Only explicit owner decisions released the original requests. No outbound requests.')
 }finally{
  try{await app?.close()}finally{await rm(persist,{recursive:true,force:true})}
 }
}

await replay()
await replay(JSON.parse(await readFile('tests/fixtures/business-effect-policy.json','utf8')))
