import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {portalSessionGuard,type PortalIdentity} from './identity'
import {accessReaders,visibleArticleSql,visibleCategorySql} from '../knowledge/door'

export async function followedSections(env:Env,identity:PortalIdentity){
 const {actor}=identity, guard=portalSessionGuard(identity)
 const readers=accessReaders({verified:true,contactId:actor.id})
 const locale="json_extract(follow.value,'$.locale')"
 const baseLocale=`${locale}=coalesce(languages.default_locale,'en')`
 const result=await env.DB.prepare(`SELECT follow.key id,k.id sectionId,k.name,json_extract(follow.value,'$.locale') locale,
  (SELECT json_group_array(json_object('slug',slug,'title',title)) FROM (
    SELECT a.slug,CASE WHEN ${baseLocale} THEN a.title ELSE json_extract(tr.published_json,'$.title') END title
    FROM knowledge_articles a LEFT JOIN knowledge_translations tr ON tr.article_id=a.id AND tr.locale=json_extract(follow.value,'$.locale') AND tr.published_source_version=a.publication_version
    WHERE a.project_id=ct.project_id AND a.category_id=k.id
    AND (${baseLocale} OR (tr.published_json IS NOT NULL AND EXISTS(SELECT 1 FROM json_each(languages.locales_json) enabled WHERE enabled.value=${locale})))
    AND ${visibleArticleSql('a',readers)}
    ORDER BY a.updated_at DESC,a.id LIMIT 5)) articles
  FROM contacts ct LEFT JOIN knowledge_experience languages ON languages.project_id=ct.project_id JOIN json_each(ct.metadata_json,'$.help_section_follows') follow
  JOIN knowledge_categories k ON k.project_id=ct.project_id AND k.id=json_extract(follow.value,'$.section_id')
  WHERE ct.project_id=? AND ct.id=? AND ${guard.sql} AND ${visibleCategorySql('k',readers)} ORDER BY k.name,follow.key`).bind(actor.projectId,actor.id,...guard.args).all()
 return result.results.map(row=>({...row,articles:JSON.parse(String(row.articles))}))
}

export async function unfollowSection(env:Env,identity:PortalIdentity,id:string){
 if(!/^[1-9]\d{0,15}$/.test(id))throw new HTTPException(400,{message:'Invalid subscription'})
 const guard=portalSessionGuard(identity),path='$.help_section_follows."'+id+'"'
 const result=await env.DB.prepare(`UPDATE contacts SET metadata_json=json_remove(metadata_json,?)
  WHERE project_id=? AND id=? AND ${guard.sql}`).bind(path,identity.actor.projectId,identity.actor.id,...guard.args).run()
 if(!result.meta.changes)throw new HTTPException(409,{message:'Access changed. Sign in again.'})
}
