import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {connectedArticleSnapshot} from '../../modules/knowledge/connected-articles'
import {writeArticle} from '../../modules/knowledge/article-write'
import {readMacro,saveMacro} from '../../modules/macros/store'
import {actorFor} from './read'
import {targetId} from './input'
import type {StarterWrite} from './starter-help'

/** Changes to starter content already saved. Each names the revision the caller
 * read, so it never overwrites a change a person made since. */
const given=(args:Record<string,unknown>,names:string[])=>{
 if(!names.some(name=>args[name]!==undefined))throw new ToolRefusal('invalid_arguments',undefined,{reason:'Give at least one thing to change: '+names.join(', ')})
 return Object.fromEntries(names.filter(name=>args[name]!==undefined).map(name=>[name,args[name]]))
}

async function article(env:Env,projectId:string,id:string,personId:string){
 const snapshot=await connectedArticleSnapshot(env,projectId,id,personId).catch(error=>{
  if(error instanceof HTTPException&&error.status===403)throw new ToolRefusal('not_found')
  throw error
 })
 if(!snapshot)throw new ToolRefusal('not_found')
 return snapshot.row
}

const articleRevise:StarterWrite={
 name:'articles.revise',title:'Revise an article draft',
 description:'Change the title, content or summary of an unpublished help-center article. Name the source_revision read with articles.read. It stays a draft; a published article cannot be changed here.',
 kind:'article',clauses:['KNOWLEDGE-001','ACCESS-001'],
 input:{id:targetId,source_revision:{type:'integer',minimum:1},title:{type:'string',minLength:1,maxLength:500},content:{type:'string',minLength:1,maxLength:100000},summary:{type:'string',maxLength:1000}},
 required:['id','source_revision'],
 output:{article:{type:'object',properties:{id:targetId,status:{const:'draft'}},required:['id','status'],additionalProperties:false}},
 async plan(env:Env,ctx:ToolContext,args){
  const changes=given(args,['title','content','summary']),actor=await actorFor(env,ctx,'knowledge.publish')
  const current=await article(env,actor.projectId,String(args.id),actor.id)
  return {permission:'knowledge.publish',name:String(changes.title??current.title),items:Object.entries(changes).map(([name,value])=>`New ${name}: ${value}`)}
 },
 async write(env,actor,args,authority){
  const current=await article(env,actor.projectId,String(args.id),actor.id)
  if(current.status!=='draft')throw new ToolRefusal('article_not_draft')
  if(current.source_revision!==args.source_revision)throw new ToolRefusal('revision_conflict')
  const {sql,params}=authority[nativeAgentAuthority]
  // The write holds only while the article is still the draft revision read above.
  const guard={sql:`SELECT 1 WHERE EXISTS(${sql}) AND EXISTS(SELECT 1 FROM knowledge_articles WHERE id=? AND project_id=? AND status='draft' AND publication_version=?)`,
   params:[...params,current.id,actor.projectId,current.publication_version]}
  // Categories are left as they are: the call carries none.
  const {id}=await writeArticle(env,actor.projectId,{id:current.id,slug:current.slug,title:current.title,content:current.content,summary:current.summary,status:'draft',
   ...given(args,['title','content','summary'])},guard,true,actor.id,id=>agentOperation(env,authority,'article',id,{sql:'changes()=1',params:[]}))
  return {id,result:{article:{id,status:'draft'}}}
 },
}

const savedReplyUpdate:StarterWrite={
 name:'saved_replies.update',title:'Edit a saved reply',
 description:'Change the title or content of a native saved reply. Name the version read with saved_replies.read. Visibility and ticket actions stay as they are; it sends nothing.',
 kind:'saved_reply',clauses:['MACRO-001','IDENTITY-001'],
 input:{id:targetId,version:{type:'integer',minimum:1},title:{type:'string',minLength:1,maxLength:200},content:{type:'string',minLength:1,maxLength:50000}},
 required:['id','version'],
 output:{reply:{type:'object',properties:{id:targetId,version:{type:'integer'},visibility:{enum:['shared','personal']}},required:['id','version','visibility'],additionalProperties:false}},
 async plan(env:Env,ctx:ToolContext,args){
  const changes=given(args,['title','content']),actor=await actorFor(env,ctx)
  const {row}=await readMacro(env,actor,String(args.id)).catch(error=>{
   if(error instanceof HTTPException&&(error.status===403||error.status===404))throw new ToolRefusal('not_found')
   throw error
  })
  const personal=JSON.parse(row.scope_json).visibility==='personal'
  return {permission:personal?'conversations.reply':'settings.manage',name:String(changes.title??row.title),
   items:[`Visible to: ${personal?'the sponsor only':'the workspace'}`,...Object.entries(changes).map(([name,value])=>`New ${name}: ${value}`)]}
 },
 async write(env,actor,args,authority){
  const reply=await saveMacro(env,actor,{...given(args,['title','content']),expected_version:args.version},authority,String(args.id))
  return {id:reply.id,result:{reply:{id:reply.id,version:reply.version,visibility:reply.scope.visibility}}}
 },
}

export const starterEdits:StarterWrite[]=[articleRevise,savedReplyUpdate]
