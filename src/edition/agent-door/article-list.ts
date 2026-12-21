import type {Env} from '../../platform/env'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {memberAccess} from '../../modules/access/gate'
import {currentGrant} from './local-credentials'
import {actorFor,redacted} from './read'
import {afterId,idPage,pageCursor,pageSize} from './id-page'

export const articleListInput={
 q:{type:'string',maxLength:200,description:'Literal article title substring, using SQLite lower-case matching. Article text is not searched. Omit to list every permitted article.'},
 cursor:pageCursor,
}

// The articles this caller may read now: the sponsor's native selection and,
// for a connected application, its grant. Null means no narrowing.
async function articleAccess(env:Env,ctx:ToolContext){
 const actor=await actorFor(env,ctx,'knowledge.read')
 let targets:string|null=null
 if(ctx.clientId?.startsWith('edition:')){
  const grant=await currentGrant(env,ctx.clientId.slice(8))
  if(!grant||grant.principal_id!==actor.id||grant.project_id!==actor.projectId)throw new ToolRefusal('not_found')
  targets=grant.targets
 }
 const access=await memberAccess(env.DB,actor.projectId,actor.id)
 if(!access)throw new ToolRefusal('not_found')
 return {projectId:actor.projectId,actorId:actor.id,targets,selected:access.knowledgeArticleIds&&JSON.stringify(access.knowledgeArticleIds)}
}

export async function articleList(env:Env,ctx:ToolContext,{q='',cursor}:{q?:string;cursor?:string}){
 const after=await afterId(q,cursor),access=await articleAccess(env,ctx)
 // Access selects before the limit, so excluded matches never take a place on
 // the page or in its look-ahead.
 const rows=await env.DB.prepare(`SELECT id,title,status,source_revision FROM knowledge_articles
  WHERE project_id=?1 AND id>?2 AND instr(lower(title),lower(?3))>0
  AND (?4 IS NULL OR id IN (SELECT value FROM json_each(?4)))
  AND (?5 IS NULL OR 'projects/'||project_id||'/articles/'||id IN (SELECT value FROM json_each(?5)))
  ORDER BY id LIMIT ?6`).bind(access.projectId,after,q,access.selected,access.targets,pageSize+1)
  .all<{id:string;title:string;status:string;source_revision:number}>()
 // Access can change while the page is read. Refuse it whole: a trimmed or
 // refilled page would show where the withdrawn articles were.
 if(JSON.stringify(await articleAccess(env,ctx))!==JSON.stringify(access))throw new ToolRefusal('native_evidence_changed')
 const {page,next_cursor}=await idPage(q,rows.results)
 return {articles:redacted(page),next_cursor}
}
