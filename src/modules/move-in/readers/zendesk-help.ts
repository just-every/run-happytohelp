import type {SourceRecord} from '../../import-kit/src/types'
import {nativeId, sourceId, text} from './common'
import {recordKey,type PreparedMapping} from '../types'

const source = (record:SourceRecord) => record.payload as Record<string, any>
const restricted = (p:Record<string, any>) =>
 p.user_segment_id != null || (p.user_segment_ids !== undefined && (!Array.isArray(p.user_segment_ids) || p.user_segment_ids.length > 0))

/** Zendesk hides containers with no publicly readable articles. Compute the
 * whole path before publishing any part of it. Section IDs and category IDs
 * are distinct namespaces even when the source uses the same integer. */
export function zendeskHelp(records: SourceRecord[], projectId:string) {
 const byKey = new Map(records.map(record => [recordKey(record), record]))
 const hasCategories = records.some(record => record.kind === 'category')
 const target = (key:string) => nativeId(projectId,'zendesk','category',key)
 function path(kind:string, p:Record<string,any>):string[] {
  const keys:string[] = []
  let section = kind === 'section' ? p.id : p.section_id
  let category = kind === 'category' ? p.id : undefined
  while (section != null) {
   const key = 'section/' + sourceId(section,'zendesk')
   if (keys.includes(key) || keys.length >= 20) throw new Error('section_hierarchy_invalid')
   const row = byKey.get(key)
   if (!row) throw new Error('section_unavailable')
   const current = source(row)
   if (restricted(current)) throw new Error('section_audience_restricted')
   if (category !== undefined && String(category) !== String(current.category_id)) throw new Error('section_category_conflict')
   keys.push(key)
   category = current.category_id
   section = current.parent_section_id
  }
  if (category != null) {
   const key = 'category/' + sourceId(category,'zendesk')
   if (!byKey.has(key)) throw new Error('category_unavailable')
   if (restricted(source(byKey.get(key)!))) throw new Error('category_audience_restricted')
   keys.push(key)
  } else if (keys.length) throw new Error('category_unavailable')
  return keys
 }
 function container(record:SourceRecord) {
  const p = source(record), keys = path(record.kind,p), key = recordKey(record)
  if(p.locale!=null&&p.source_locale!=null&&String(p.locale).toLowerCase()!==String(p.source_locale).toLowerCase())throw new Error('zendesk_guide_locale_mismatch')
  if (p.position != null && (!Number.isSafeInteger(p.position) || p.position < 0)) throw new Error('help_position_invalid')
  return {kind:'category',target:target(key),tables:{knowledge_categories:[{id:target(key),project_id:projectId,parent_id:keys[1]?target(keys[1]):null,name:text(p.name,'category_name_required'),slug:'import-zendesk-'+record.kind+'-'+record.sourceId,summary:textOrEmpty(p.description),position:p.position??0,is_published:0}]}}
 }
 function placement(p:Record<string,any>,omissions:string[]) {
  if (p.section_id==null) return null
  try { return target(path('article',p)[0]) } catch (error) {
   // Older ticket-only exports and the live pull supply articles without a
   // category inventory. Keep their established flat placement and explain it.
   if (!hasCategories && error instanceof Error && ['section_unavailable','category_unavailable'].includes(error.message)) {
    omissions.push('article_section_inventory_incomplete_flat_placement')
    return null
   }
   throw error
  }
 }
 return {container,placement,path}
}

function textOrEmpty(value:unknown) {
 if (value==null) return ''
 if (typeof value!=='string') throw new Error('category_description_invalid')
 return value
}


// Decide visibility from successfully mapped, unambiguous articles. A refused
// public-looking record cannot publish category names or descriptions.
export function publishArticleAncestors(plan:PreparedMapping, existing?:ReadonlySet<string>, usableAncestry?:ReadonlySet<string>) {
 const categories=new Map<string,Record<string,any>>(),articles:Record<string,any>[]=[]
 for(const [key,effects] of plan.effects){
  if(plan.rejections.has(key)&&!usableAncestry?.has(key))continue
  for(const effect of effects){
   const tables=(effect.value as any).tables
   if(effect.targetKind==='category'){
    const category=tables.knowledge_categories[0]
    if(!existing?.has(effect.targetId))category.is_published=0
    categories.set(effect.targetId,category)
   }
   if(effect.targetKind==='article')articles.push(tables.knowledge_articles[0])
  }
 }
 for(const article of articles){
  if(article.status!=='published'||!article.category_id)continue
  let id=article.category_id
  const path:Record<string,any>[]=[]
  while(id){
   const category=categories.get(id)
   if(!category)break
   path.push(category)
   id=category.parent_id
  }
  if(!id)for(const category of path)if(!existing?.has(category.id))category.is_published=1
 }
}
