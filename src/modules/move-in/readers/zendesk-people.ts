import type {SourceRecord} from '../../import-kit/src/types'
import {mailboxAddress} from '../../../platform/mailbox'
import type {NativeValue} from './normalise'
import {recordKey} from '../types'
import {nativeId,time} from './common'

/** Zendesk's active flag distinguishes deleted people. Neither it nor verified
 * is evidence for a native session, staff membership or permission to mail. */
export function zendeskContactProfile(person: Record<string, any>, omissions: string[]) {
 const profile: Record<string, unknown> = {}
 for (const key of ['active', 'suspended']) {
  if (key in person && typeof person[key] !== 'boolean') throw new Error('invalid_user_lifecycle:' + key)
 }
 if (person.active === false || person.suspended === true) {
  profile.is_blocked = 1
  profile.zendesk_state = person.active === false ? 'deleted' : 'suspended'
  omissions.push('zendesk_customer_access_held')
 }
 const zone = person.iana_time_zone ?? person.time_zone
 if (zone != null) {
  try {
   if (typeof zone !== 'string' || !zone) throw new Error()
   new Intl.DateTimeFormat('en', {timeZone: zone})
   profile.timezone = zone
  } catch { omissions.push('user_timezone_unavailable') }
 }
 if (typeof person.locale === 'string') profile.locale = person.locale
 if (typeof person.phone === 'string' && person.phone.trim() && person.phone.length <= 320) profile.phone = person.phone
 return profile
}

type StaffMapping={target:string;tables:NativeValue['tables'];evidenceKeys:string[]}|{held:string}

/** A source bundle can contain many agents and identity/group edges. Build
 * their reverse index once while preparing the reviewed plan. */
export function zendeskStaffEvidence(records:ReadonlyMap<string,SourceRecord>){
 const evidence=new Map<string,SourceRecord[]>()
 for(const record of records.values()){
  if(record.kind!=='identity'&&record.kind!=='group_membership')continue
  const user=String((record.payload as any).user_id),related=evidence.get(user)
  if(related)related.push(record)
  else evidence.set(user,[record])
 }
 return evidence
}

function asciiAddress(value:unknown):string|null{
 return typeof value==='string'&&!/[^\x21-\x7e]/.test(value)?mailboxAddress(value):null
}

/** The address chosen for notifications can differ from the primary verified
 * identity; user.verified alone can describe a phone or another address. */
function verifiedStaffAddress(person:any,related:SourceRecord[],conflicts?:ReadonlySet<string>){
 const email=asciiAddress(person.email)
 if(person.verified!==true||!email)return null
 const primaries=related.filter(record=>record.kind==='identity'&&(record.payload as any).type==='email'&&(record.payload as any).primary===true)
 if(primaries.length!==1||conflicts?.has(recordKey(primaries[0])))return null
 const primary=primaries[0],identity=primary.payload as any
 return identity.verified===true&&asciiAddress(identity.value)===email?{email,key:recordKey(primary)}:null
}

/** Only reviewed, currently active membership edges name a destination group.
 * A default group is not proof of access and never grants a membership alone. */
function staffGroups(person:any,related:SourceRecord[],records:ReadonlyMap<string,SourceRecord>,conflicts?:ReadonlySet<string>){
 const ids=new Set<string>(),keys:string[]=[]
 for(const record of related){
  if(record.kind!=='group_membership')continue
  const membership=record.payload as any,id=String(membership.group_id),key='group/'+id
  const group=records.get(key)?.payload as any
  if(conflicts?.has(recordKey(record))||conflicts?.has(key)||!group||group.is_public!==true||group.deleted!==false)return null
  ids.add(id)
  keys.push(recordKey(record))
 }
 if(person.default_group_id!=null&&!ids.has(String(person.default_group_id)))return null
 return {ids:[...ids].sort(),keys}
}

/** Ordinary agents can work tickets. Source role alone supplies no authority
 * to publish native knowledge, read reports or administer this installation. */
export function zendeskStaff(record:SourceRecord,projectId:string,records:ReadonlyMap<string,SourceRecord>,conflicts?:ReadonlySet<string>,evidence=zendeskStaffEvidence(records)):StaffMapping{
 const p=record.payload as any
 if(p.active===false||p.suspended===true||p.suspension_details!=null)return {held:'zendesk_staff_inactive'}
 if(p.active!==true||p.suspended!==false)return {held:'zendesk_staff_lifecycle_unproven'}
 if(!['admin','agent'].includes(p.role)||p.shared!==false||p.shared_agent!==false)return {held:'zendesk_staff_role_unrepresentable'}
 const admin=p.role==='admin',light=!admin&&p.role_type===1
 if(admin?p.role_type!=null&&p.role_type!==4:!light&&p.role_type!=null)return {held:'zendesk_staff_role_unrepresentable'}
 if(p.custom_role_id!==null&&!(admin&&p.role_type===4)&&!light)return {held:'zendesk_staff_role_unrepresentable'}
 if(p.only_private_comments!==light)return {held:'zendesk_staff_role_unrepresentable'}
 const grouped=p.ticket_restriction==='groups'
 if(grouped?admin||p.restricted_agent!==true:p.ticket_restriction!==null||p.restricted_agent!==false)return {held:'zendesk_staff_scope_unrepresentable'}
 const related=evidence.get(record.sourceId)??[]
 const identity=verifiedStaffAddress(p,related,conflicts)
 if(!identity||typeof p.name!=='string'||!p.name.trim()||p.name.length>500)return {held:'zendesk_staff_identity_unproven'}
 const groups=staffGroups(p,related,records,conflicts)
 if(!groups||grouped&&!groups.ids.length)return {held:'zendesk_staff_group_unavailable'}
 const nativeGroups=groups.ids.map(id=>nativeId(projectId,'zendesk','group',id)).sort()
 const target=nativeId(projectId,'zendesk','staff',record.sourceId),created=time(p.created_at,'iso')
 const tables:NativeValue['tables']={
  users:[{id:target,email:identity.email,name:p.name,created_at:created}],
  memberships:[{project_id:projectId,user_id:target,role:admin?'admin':'operator'}],
  project_roles:[],member_roles:[],
  ticket_group_members:nativeGroups.map(group_id=>({project_id:projectId,user_id:target,group_id})),
 }
 if(!admin){
  const base=light?'collaborator':'operator',permissions=light?['conversations.notes','conversations.follow']:['conversations.reply','conversations.notes','conversations.follow','conversations.manage']
  tables.project_roles.push({id:target,project_id:projectId,name:`Zendesk ${light?'light agent':'agent'} ${record.sourceId}`,base,
   permissions_json:JSON.stringify(permissions),knowledge_article_ids:'[]',ticket_scope_json:grouped?JSON.stringify({groupIds:nativeGroups,includeUngrouped:false}):null,
   created_at:created,updated_at:time(p.updated_at,'iso')})
  tables.member_roles.push({project_id:projectId,user_id:target,role_key:target,assigned_at:created})
 }
 return {target,tables,evidenceKeys:[identity.key,...groups.keys]}
}
