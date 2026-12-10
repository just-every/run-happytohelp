import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {accessToken} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

// A manager prepares starter help through the door; the owner reviews it on the
// ordinary native pages. Nothing is published, sent or applied to a ticket.
export async function starterHelpJourney({app,native,call,rpc,context,owner,memberCall}){
 const P=`/api/management/projects/${owner.projectId}`,K=`/api/knowledge/${owner.projectId}/articles`
 const draft='happytohelp.articles.draft',create='happytohelp.saved_replies.create'
 const revise='happytohelp.articles.revise',update='happytohelp.saved_replies.update'
 const tools=(await rpc('tools/list')).data.result.tools
 for(const name of [draft,create,revise,update]){const tool=tools.find(t=>t.name===name);assert.ok(tool,name);assert.equal(tool._meta['com.runeditrun/scope'],name);assert.equal(tool.annotations.readOnlyHint,false);assert.equal(tool.annotations.openWorldHint,false)}
 await app.takeJobs();const networkAt=app.requests.length,messagesBefore=await app.sql('SELECT id FROM messages ORDER BY id')

 const article=await call(draft,{title:'Synthetic starter: changing a delivery address',content:'Open Orders, choose the order, then Edit address until it ships.',summary:'Change an address before shipping',idempotency_key:randomUUID()})
 assert.equal(article.outcome,'done',JSON.stringify(article));assert.equal(article.result.article.status,'draft')
 const listed=(await native(K)).find(row=>row.id===article.result.article.id)
 assert.equal(listed.status,'draft');assert.equal(listed.title,'Synthetic starter: changing a delivery address')
 assert.equal((await app.call(`/api/knowledge/public/${owner.projectId}/articles/${listed.slug}`)).status,404,'a draft is not on the public help center')
 // A caller asking for publication still gets a draft: status is not an input.
 const forced=await call(draft,{title:'Synthetic forced',content:'Synthetic',status:'published',idempotency_key:randomUUID()})
 assert.equal(forced.result.article.status,'draft')
 assert.equal((await native(K)).find(row=>row.id===forced.result.article.id).status,'draft')

 const reply=await call(create,{title:'Synthetic starter: address changes',content:'You can change the address in Orders until the order ships.',idempotency_key:randomUUID()})
 assert.equal(reply.outcome,'done',JSON.stringify(reply));assert.equal(reply.result.reply.visibility,'shared')
 const stored=(await native(`${P}/macros/${reply.result.reply.id}`)).data
 assert.equal(stored.content,'You can change the address in Orders until the order ships.');assert.deepEqual(stored.actions,{})
 for(const operation of [article.result.operation,reply.result.operation]){
  const row=await app.first('SELECT agent_id,sponsor_id FROM h2h_agent_operations WHERE id=?',operation)
  assert.deepEqual(row,{agent_id:context.agentId,sponsor_id:owner.userId})
  assert.equal((await call('happytohelp.operations.read',{id:operation})).outcome,'done')
 }
 // The agent edits what it saved, naming what it read; a person's later edit is never overwritten.
 const readArticle=async()=>(await call('happytohelp.articles.read',{id:listed.id})).result.article
 const at=(await readArticle()).source_revision
 const revised=await call(revise,{id:listed.id,source_revision:at,content:'Open Orders, choose the order, then Edit address.',idempotency_key:randomUUID()})
 assert.equal(revised.outcome,'done',JSON.stringify(revised))
 const after=(await native(K)).find(row=>row.id===listed.id)
 assert.equal(after.content,'Open Orders, choose the order, then Edit address.');assert.equal(after.title,listed.title);assert.equal(after.status,'draft')
 assert.equal((await call(revise,{id:listed.id,source_revision:at,title:'Stale',idempotency_key:randomUUID()})).code,'revision_conflict')
 const edited=await call(update,{id:reply.result.reply.id,version:1,content:'Change the address in Orders before the order ships.',idempotency_key:randomUUID()})
 assert.equal(edited.outcome,'done',JSON.stringify(edited));assert.equal(edited.result.reply.version,2)
 const current=(await native(`${P}/macros/${reply.result.reply.id}`)).data
 assert.equal(current.content,'Change the address in Orders before the order ships.');assert.equal(current.title,stored.title);assert.equal(current.scope.visibility,'shared')
 assert.equal((await call(update,{id:reply.result.reply.id,version:1,content:'Stale',idempotency_key:randomUUID()})).code,'revision_conflict')
 for(const operation of [revised.result.operation,edited.result.operation])assert.equal((await call('happytohelp.operations.read',{id:operation})).outcome,'done')
 assert.notEqual((await memberCall(update,{id:reply.result.reply.id,version:2,content:'Not allowed',idempotency_key:randomUUID()})).outcome,'done')
 await native(`${K}`,{body:{...after,categories:undefined,categoryId:undefined,status:'published'}})
 const live=await readArticle()
 assert.equal(live.status,'published')
 assert.equal((await call(revise,{id:listed.id,source_revision:live.source_revision,content:'Not through this door',idempotency_key:randomUUID()})).code,'article_not_draft')
 assert.equal((await readArticle()).content,after.content)
 // A teammate's agent keeps the native saved-reply rule: shared needs Settings authority, personal stays theirs.
 assert.notEqual((await memberCall(create,{title:'Synthetic shared by agent role',content:'Not allowed',idempotency_key:randomUUID()})).outcome,'done')
 const personal=await memberCall(create,{title:'Synthetic personal starter',content:'Only mine',visibility:'personal',idempotency_key:randomUUID()})
 assert.equal(personal.outcome,'done',JSON.stringify(personal))
 assert.equal((await app.call(`${P}/macros/${personal.result.reply.id}`,{token:owner.token})).status,404,'a personal reply stays with its sponsor')

 // A read-only caller holds the read scopes only and creates nothing.
 const readOnly=await accessToken(context,{scope:'happytohelp.articles.list happytohelp.articles.read happytohelp.saved_replies.list happytohelp.saved_replies.read'})
 const counts=async()=>[(await app.first('SELECT count(*) n FROM knowledge_articles WHERE project_id=?',owner.projectId)).n,(await app.first('SELECT count(*) n FROM macros WHERE project_id=?',owner.projectId)).n]
 const before=await counts()
 for(const [name,args] of [[draft,{title:'Read-only',content:'Read-only'}],[create,{title:'Read-only',content:'Read-only'}],[revise,{id:forced.result.article.id,source_revision:1,title:'Read-only'}],[update,{id:reply.result.reply.id,version:2,title:'Read-only'}]]){
  const refused=await rpc('tools/call',{name,arguments:{...args,idempotency_key:randomUUID()}},readOnly)
  assert.equal(refused.status,403);assert.equal(refused.data.error.data.code,'insufficient_scope')
 }
 assert.equal((await rpc('tools/call',{name:'happytohelp.articles.read',arguments:{id:forced.result.article.id}},readOnly)).data.result.structuredContent.article.status,'draft')
 assert.deepEqual(await counts(),before)
 assert.deepEqual(await app.sql('SELECT id FROM messages ORDER BY id'),messagesBefore);assert.deepEqual(await app.takeJobs(),[]);assert.equal(app.requests.length,networkAt)
 console.log('PROBE S6: /mcp articles.draft/revise + saved_replies.create/update -> native draft article (not public) and saved reply on the owner pages, attributed; stale, published and read-only edits refused; no message, job or network')
}
