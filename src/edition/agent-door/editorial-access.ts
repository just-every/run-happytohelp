import type {Actor,Env} from '../../platform/env'
import type {SqlGuard} from '../../platform/integration-authority'
import {accessSql} from '../../modules/access/gate'
import {workspaceFactorMetSql} from '../../modules/identity/two-factor/workspace-policy'
import {connectedArticleSnapshot} from '../../modules/knowledge/connected-articles'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {digest} from '../../vendor/agent-base/modules/agent-door/execution'
import {actorFor} from './read'

export const PUBLISH='happytohelp.articles.publish'
export const UNPUBLISH='happytohelp.articles.unpublish'
export const WITHDRAW_ARTICLE='happytohelp.articles.withdraw'

export interface Article {
 id:string
 slug:string
 title:string
 content:string
 summary:string
 status:string
 source_revision:number
 source_incarnation:string
 publication_version:string
}

// Match the exact stored words that 0.4.156 bound into the owner's request.
export const articleDigest=(a:Article)=>digest([a.slug,a.title,a.summary,a.content])

export async function publicationTarget(env:Env,actor:Actor,id:string):Promise<Article>{
 const snapshot=await connectedArticleSnapshot(env,actor.projectId,id,actor.id).catch(error=>{
  if(error?.status===403)throw new ToolRefusal('not_found')
  throw error
 })
 if(!snapshot)throw new ToolRefusal('not_found')
 return snapshot.row
}

export async function editorialAccess(env:Env,ctx:ToolContext,id:string){
 if(!ctx.consent||ctx.clientId?.startsWith('edition:')||!ctx.scopes.includes(PUBLISH))throw new ToolRefusal('insufficient_scope')
 const actor=await actorFor(env,ctx,'knowledge.publish')
 return {actor,article:await publicationTarget(env,actor,id)}
}

/** In addition to the native authority fence, compare the linked workspace, sponsor
 * and article selection in the write itself. A role can narrow after the read. */
export function editorialGuard(actor:Actor,ctx:ToolContext,id:string):SqlGuard{
 return {sql:`EXISTS(SELECT 1 FROM h2h_business_project link JOIN agent_door_agents ag ON ag.id=?
   WHERE link.singleton=1 AND link.project_id=? AND ag.sponsor=? AND ag.revoked=0
    AND EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=0)
    AND ${workspaceFactorMetSql('link.project_id','ag.sponsor')})
  AND EXISTS(SELECT 1 FROM (${accessSql()}) member WHERE role='owner' OR
   role_key IS NULL AND role IN ('operator','admin') OR
   base IN ('operator','admin') AND EXISTS(SELECT 1 FROM json_each(permissions_json) WHERE value='knowledge.publish')
   AND EXISTS(SELECT 1 FROM json_each(permissions_json) WHERE value IN ('knowledge.read','knowledge.edit'))
   AND (knowledge_article_ids IS NULL OR ? IN (SELECT value FROM json_each(knowledge_article_ids))))`,
  params:[ctx.agent.id,actor.projectId,actor.id,actor.projectId,actor.id,id]}
}

/** A publication is a single draft -> published update. The native trigger advances
 * the revision once. Check both sides of that edge, including the incarnation.
 * A translation saved against this publication is also an intervening edit. */
export function ownPublication(actor:Actor,ctx:ToolContext,article:Article,words:string):SqlGuard{
 const previous=article.source_revision-1
 return {sql:`SELECT o.id FROM h2h_agent_operations o
  WHERE o.project_id=? AND o.target_type='article' AND o.target_id=? AND o.tool=?
   AND o.agent_id=? AND o.sponsor_id=? AND json_extract(o.result_json,'$.words_sha256')=?
   AND json_extract(o.result_json,'$.source_revision')=? AND json_extract(o.result_json,'$.publication_version')=?
   AND NOT EXISTS(SELECT 1 FROM knowledge_translations t WHERE t.article_id=o.target_id
    AND (t.source_version=? OR t.published_source_version=?))`,
  params:[actor.projectId,article.id,PUBLISH,ctx.agent.id,actor.id,words,String(previous),
   article.source_incarnation+':'+previous,article.publication_version,article.publication_version]}
}
