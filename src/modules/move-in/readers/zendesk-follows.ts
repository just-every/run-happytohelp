import type {SourceRecord} from '../../import-kit/src/types'
import {recordKey,type PreparedMapping} from '../types'
import type {NativeValue} from './normalise'
import {sourceId,time} from './common'
import {validLocale} from '../../knowledge/experience'

/** A section follow is scoped to a person, language and content stream. Source
 * verification applies only to that follow. It never verifies the native login. */
export function mapSectionFollows(records:SourceRecord[], plan:PreparedMapping, conflicts:Set<string>) {
 const source=new Map(records.map(r=>[recordKey(r),r]))
 for(const sub of records.filter(r=>r.kind==='subscription')){
  const p=sub.payload as any,key=recordKey(sub),userKey='user/'+p.user_id,sectionKey='section/'+p.content_id
  const explain=(reason:string)=>plan.omissions.set(key,[...(plan.omissions.get(key)??[]).filter(r=>!r.startsWith('unsupported_record_kind:')),reason])
  if(conflicts.has(key)||conflicts.has(userKey)||conflicts.has(sectionKey)) {explain('subscription_source_conflict');continue}
  if(p.content_type!=='Section'||p.include_comments!==false){explain('subscription_comment_or_community_stream_unavailable');continue}
  const user=source.get(userKey)?.payload as any,contact=plan.effects.get(userKey)?.find(e=>e.targetKind==='contact')
  if(plan.rejections.has(userKey)||!contact||!user||user.active!==true||user.suspended!==false||user.verified!==true){explain('subscription_person_inactive_or_unconfirmed');continue}
  const category=plan.effects.get(sectionKey)?.find(e=>e.targetKind==='category')
  if(plan.rejections.has(sectionKey)||!category||!(category.value as unknown as NativeValue).tables.knowledge_categories[0].is_published){explain('subscription_section_unavailable');continue}
  const row=(contact.value as unknown as NativeValue).tables.contacts[0]
  if(!row.email){explain('subscription_email_unavailable');continue}
  try {
   const locale=validLocale(p.locale),created=time(p.created_at,'iso'),id=sourceId(p.id,'zendesk')
   const profile=JSON.parse(row.metadata_json)
   const follows=profile.help_section_follows??={}
   follows[id]={section_id:category.targetId,locale,created_at:created}
   row.metadata_json=JSON.stringify(profile)
   explain('section_follow_in_portal_without_email_delivery')
  }catch{plan.rejections.set(key,'invalid_section_subscription')}
 }
}
