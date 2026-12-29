import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {agentOperation,authorityAssertions,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {writeArticle} from '../../modules/knowledge/article-write'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {REPLAY_WINDOW_MS} from '../../vendor/agent-base/modules/agent-door/erasure'
import {retire} from '../../vendor/agent-base/modules/agent-door/retired-refs'
import type {CallResult} from '../../vendor/agent-base/modules/agent-door/types'
import {articleDigest,editorialAccess,editorialGuard,ownPublication,PUBLISH,UNPUBLISH,WITHDRAW_ARTICLE,type Article} from './editorial-access'
import {staleRequest,WITHDRAWN_ARTICLE,withdrawnArticleNext} from './publication-requests'
import {committedReceipt,writeAuthority} from './write-guard'
import {targetId} from './input'

type Args=Record<string,unknown>
type Fence={sql:string;values:(string|number|null)[]}

async function publication(env:Env,actor:Actor,ctx:ToolContext,article:Article,args:Args){
 if(article.status!=='published'||article.source_revision!==args.source_revision)throw new ToolRefusal('revision_conflict')
 const proof=ownPublication(actor,ctx,article,await articleDigest(article))
 const operation=await env.DB.prepare(proof.sql).bind(...proof.params).first<string>('id')
 if(!operation||args.publication_operation!==undefined&&args.publication_operation!==operation)throw new ToolRefusal('publication_not_owned',undefined,
  {reason:'Only the agent and sponsor who published this unchanged version can take it down. Ask a knowledge editor to review any later work.'})
 return {proof,operation}
}

async function unpublish(env:Env,actor:Actor,article:Article,args:Args,authority:NativeAgentAuthority){
 const guard=authority[nativeAgentAuthority],{ctx}=guard
 const {proof,operation}=await publication(env,actor,ctx,article,args)
 // Preserve the native history, slug and collections. Recheck the publication
 // and its exact receipt in the same transaction as the return to draft.
 const checked={sql:`SELECT 1 WHERE EXISTS(${guard.sql}) AND EXISTS(SELECT 1 FROM knowledge_articles
  WHERE project_id=? AND id=? AND status='published' AND publication_version=?) AND EXISTS(${proof.sql} AND o.id=?)`,
  params:[...guard.params,actor.projectId,article.id,article.publication_version,...proof.params,operation]}
 try{
  await writeArticle(env,actor.projectId,{...article,status:'draft'},checked,true,actor.id,
   id=>agentOperation(env,authority,'article',id,{sql:'changes()=1',params:[]},{
    publication_operation:operation,source_revision:String(article.source_revision),publication_version:article.publication_version,
   }),authorityAssertions(env,authority))
 }catch(error){
  if(error instanceof HTTPException&&error.status===409)throw new ToolRefusal('revision_conflict')
  throw error
 }
}

async function withdraw(env:Env,actor:Actor,article:Article,args:Args,authority:NativeAgentAuthority){
 const guard=authority[nativeAgentAuthority],{ctx}=guard
 const {row,saved}=await staleRequest(env,actor,ctx,article,String(args.approval_id))
 const result:CallResult={...saved.result,outcome:'refused',code:WITHDRAWN_ARTICLE,fields:{operation:guard.operationId,next:withdrawnArticleNext}}
 const stored=await retire(env.DB,result)
 const done={sql:`EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND state='expired' AND version=?
  AND json_extract(result,'$.fields.operation')=?)`,params:[row.id,row.version+1,guard.operationId]}
 // Compete with a reviewer for exactly this unanswered row. Leave the saved
 // request, marks and audit intact. Never touch the article or a sibling call.
 const checks=authorityAssertions(env,authority)
 const results=await env.DB.batch([
  ...checks,
  env.DB.prepare(`UPDATE agent_door_approvals SET state='expired',result=${stored.sql},version=version+1
   WHERE id=? AND version=? AND saved=? AND state='pending' AND result IS NULL AND json_array_length(approvals)=0
    AND julianday(json_extract(saved,'$.expires_at'))>julianday('now') AND EXISTS(${guard.sql})
    AND EXISTS(SELECT 1 FROM knowledge_articles WHERE project_id=? AND id=? AND publication_version=?)`)
   .bind(stored.value,row.id,row.version,row.saved,...guard.params,actor.projectId,article.id,article.publication_version),
  env.DB.prepare(`UPDATE agent_door_calls SET state='refused',outcome=${stored.sql},expires_at=coalesce(expires_at,?)
   WHERE changes()=1 AND agent=? AND key=? AND decision_id=? AND digest=? AND state='pending'
    AND json_extract(outcome,'$.approval.id')=? AND ${done.sql}`)
   .bind(stored.value,ctx.now()+REPLAY_WINDOW_MS,ctx.agent.id,saved.claimKey??saved.key,saved.decision_id,saved.digest,row.id,...done.params),
  agentOperation(env,authority,'article',article.id,done,{approval_id:row.id,decision_id:saved.decision_id,source_revision:String(row.source_revision)}),
 ])
 if(!results[checks.length]!.meta.changes)throw new ToolRefusal('revision_conflict')
}

/** Both operations use the existing publication grant. Neither makes a
 * delivery, decides a publication request, or creates standing authority. */
function control(env:Env,name:typeof UNPUBLISH|typeof WITHDRAW_ARTICLE):ToolDefinition{
 const takeDown=name===UNPUBLISH
 const answer=(args:Args,operation:string)=>takeDown?{article:{id:args.id,status:'draft'},operation}
  :{withdrawn:{id:args.id,approval_id:args.approval_id},operation}
 const execute=async(args:Args,ctx:ToolContext,fence?:Fence)=>{
  const {actor,article}=await editorialAccess(env,ctx,String(args.id))
  const authority=await writeAuthority(env,actor,ctx,name,'knowledge.publish')
  // Evaluate each live predicate in the same atomic batch, outside the
  // expression depth of the article history and visibility triggers.
  const checks=authority[nativeAgentAuthority].assertions??=[]
  checks.push(editorialGuard(actor,ctx,article.id))
  if(fence)checks.push({sql:fence.sql,params:fence.values})
  try{
   if(takeDown)await unpublish(env,actor,article,args,authority)
   else await withdraw(env,actor,article,args,authority)
  }catch(error){
   if(String(error).includes('IMPORT_ATOMIC_GUARD'))throw new ToolRefusal('effect_evidence_unavailable')
   throw error
  }
  const operation=ctx.operationId,uri=`happytohelp://projects/${actor.projectId}/articles/${article.id}`
  if(takeDown)ctx.emit('article.changed',uri,{operation})
  else ctx.emit('article.request.withdrawn',ctx.origin+'/agents/approvals/'+args.approval_id,{operation})
  return {result:answer(args,operation),resources:[{uri,name:'Help article'},{uri:`happytohelp://projects/${actor.projectId}/operations/${operation}`,name:'Native operation'}]}
 }
 return {name,scope:PUBLISH,readOnly:false,classes:['standard'],clauses:['KNOWLEDGE-001','ACCESS-001'],
  title:takeDown?'Take down your published help article':'Withdraw your obsolete publication request',
  description:takeDown
   ?'Return a page you published to a private draft. Read it with happytohelp.articles.read and give the current published source_revision. You can also name its publication_operation. Any intervening editorial change stops the takedown. The text and history remain. Uses the happytohelp.articles.publish grant.'
   :'End one obsolete publication request you made. Use id and the exact approval_id from publication_requests in happytohelp.articles.read where withdrawable is true. It leaves the current article and all other requests alone. Uses the happytohelp.articles.publish grant.',
  inputSchema:takeDown
   ?{type:'object',properties:{id:targetId,source_revision:{type:'integer',minimum:1},publication_operation:targetId},required:['id','source_revision'],additionalProperties:false}
   :{type:'object',properties:{id:targetId,approval_id:targetId},required:['id','approval_id'],additionalProperties:false},
  outputSchema:takeDown
   ?{type:'object',properties:{article:{type:'object',properties:{id:targetId,status:{const:'draft'}},required:['id','status'],additionalProperties:false},operation:targetId},required:['article','operation'],additionalProperties:false}
   :{type:'object',properties:{withdrawn:{type:'object',properties:{id:targetId,approval_id:targetId},required:['id','approval_id'],additionalProperties:false},operation:targetId},required:['withdrawn','operation'],additionalProperties:false},
  async target(args,ctx){return {kind:'article',id:(await editorialAccess(env,ctx,String(args.id))).article.id}},
  async classify(args,ctx){await editorialAccess(env,ctx,String(args.id));return [{class:'standard',facts:{measure:1}}]},
  async summary(args,ctx){
   const {actor,article}=await editorialAccess(env,ctx,String(args.id))
   const item=takeDown
    ?`Return published revision ${article.source_revision} to draft. Publication ${(await publication(env,actor,ctx,article,args)).operation}.`
    :`Withdraw unanswered request ${(await staleRequest(env,actor,ctx,article,String(args.approval_id))).row.id}. Leave the current article unchanged.`
   return {target:{id:article.id,name:article.title},items:[item]}
  },
  run:execute,
  async committedResult(args,ctx){
   const {actor,article}=await editorialAccess(env,ctx,String(args.id))
   const done=await committedReceipt<Record<string,string>>(env,actor,ctx,name)
   if(!done||done.target!==article.id)return null
   const matches=takeDown?done.receipt.source_revision===String(args.source_revision)&&
    (args.publication_operation===undefined||args.publication_operation===done.receipt.publication_operation):done.receipt.approval_id===args.approval_id
   return matches?answer(args,ctx.operationId):null
  },
  effectPolicy:{surfaces:[name],async prepare(args,ctx){
   const {actor,article}=await editorialAccess(env,ctx,String(args.id))
   return {surfaceId:name,surface:'business-tool',operation:'ordinary',complete:true,effects:[{kind:'internal',write:name}],
    evidence:{project:actor.projectId,article:article.id,...(takeDown?{publication:article.publication_version}:{approval:String(args.approval_id)})}}
  },execute},
 }
}

export const publicationControls=(env:Env)=>[control(env,UNPUBLISH),control(env,WITHDRAW_ARTICLE)]
