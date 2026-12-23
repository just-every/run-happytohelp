import {noRequesterStatements} from '../customers/no-requester'
import {guarded} from './context'
import {matchedAgents} from './ticket-import'
import {completeNativeValue} from './targets'
import {retainNativeConflicts} from './retained-sources'
import type {Env} from '../../platform/env'
import type {SourceRecord} from '../import-kit/src/types'
import {canonicalJson,sha256,type SourceBundle} from '../import-kit/src/d1/index'
import {sourceIdentity} from '../import-kit/src/provenance/identity'
import {planningState,relevantTags} from './planning-state'
import {mapSectionFollows} from './readers/zendesk-follows'
import {publishArticleAncestors,zendeskHelp} from './readers/zendesk-help'
import {prepareMapping,withDerivedRecords} from './readers/normalise'
import {keepStoredAuthors} from './readers/freshdesk-mapping'
import {STAFF_REQUESTER} from './readers/staff-requesters'
import {nativeId} from './readers/common'
import {staffGrantAccess} from './staff-target'
import {settleStatuses,TICKET_STATUS} from './ticket-status'
import {settleMailHere} from './mail-here'
import {ownTickets,type OwnTickets} from './own-tickets'
import {settleStaffReview} from './staff-review'
import {mailboxOf} from './mailbox-follow-authority'
import type {EarlierFiles} from './door/earlier-files'
import {legacyPackingMatches} from './legacy-packing'
import {rewrittenComments} from './held-differences'
import {recordKey,type Run,type SourceClaim} from './types'
import type {Vendor} from './types'
const requesterOf=(vendor:Vendor,p:any)=>String(vendor==='zendesk'||vendor==='freshdesk'||vendor==='mailbox'?p.requester_id:vendor==='helpscout'?p.primaryCustomer?.id:p.contacts?.contacts?.[0]?.id)
// A record the kit rejected before this fix kept its ID with no effects. Undoing that import releases it.
const rejectedClaim=sha256(canonicalJson([]))
// A later import keeps what an earlier one holds: a person, company or field that changed there since (a
// sign-in at Zendesk is enough) is left as imported, and new tickets and replies link to it. Refusing it would refuse them too.
export const keepsChanged=(kind:string)=>['user','contact','organization','ticket_field',STAFF_REQUESTER].includes(kind)
/** Why an agent's file brings nothing for a record: another import holds it, unchanged or as it was then. */
export const ALREADY_HERE='already_here',KEPT_AS_IMPORTED='source_changed_kept_as_imported'
// Every read of a followed mailbox names its people again.
const followsPerson=(run:Run,kind:string)=>run.vendor==='mailbox'&&kind==='contact'&&!!mailboxOf(run.session_hash)
// The live pull and an agent's file read a company again while it still answers in the other service, whichever import came first.
const readsAgain=(run:Run,kind:string)=>(run.source==='zendesk-pull'||run.source==='agent-file')&&keepsChanged(kind)
const keptAsImported=(run:Run,kind:string)=>followsPerson(run,kind)||readsAgain(run,kind)||run.source==='zendesk-pull'&&kind==='ticket'
// So is one that is the same there and was edited here: its tickets and replies still belong to it.
const carriesOn=(run:Run,kind:string)=>followsPerson(run,kind)||readsAgain(run,kind)
// The record that holds a ticket's requester: the person, or for staff their inert contact.
const requesterKeys=(vendor:Vendor,id:string)=>vendor==='zendesk'?[`user/${id}`,`${STAFF_REQUESTER}/${id}`]:[`contact/${id}`]
// A usable address only: a person with none, or a malformed one, shares nobody's address.
const address=(value:unknown)=>typeof value==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)?value:null
export async function prepareBundle(env:Env,run:Run,bundle:SourceBundle,conflicts=new Set<string>(),write=(statements:D1PreparedStatement[])=>guarded(env,run,statements),grantor=run.actor_id,earlier?:EarlierFiles){
 if(bundle.records.some(r=>((run.vendor==='zendesk'&&r.kind==='ticket')||(run.vendor==='mailbox'&&r.kind==='conversation'))&&(r.payload as any)?.requester_id==null))await write(noRequesterStatements(env,run.project_id))
 const own=await ownTickets(env,run,bundle,conflicts);if(own)bundle=own.bundle
 // A ticket and its derived tags must share the same visibility decision.
 const unavailableGroupTickets=new Set<string>()
 if(run.vendor==='zendesk'){
  const publicGroups=new Set(bundle.records.filter(r=>r.kind==='group'&&!conflicts.has(recordKey(r))&&(r.payload as any).is_public===true).map(r=>r.sourceId))
  for(const record of bundle.records.filter(r=>r.kind==='ticket')){
   const ticket=record.payload as any
   if(ticket.group_id==null)continue
   const groupId=String(ticket.group_id)
   const confirmed=run.source==='zendesk-pull'?ticket._pull_public_group_id===groupId:publicGroups.has(groupId)
   if(!confirmed)unavailableGroupTickets.add(recordKey(record))
  }
 }
 const source:SourceBundle=withDerivedRecords(bundle,run.vendor,conflicts,unavailableGroupTickets),existing=await relevantTags(env,run.project_id,source.records),prepared=await prepareMapping({projectId:run.project_id,actorId:run.actor_id,vendor:run.vendor,source,conflicts,unavailableGroupTickets,tagIds:new Map(existing.map(t=>[t.normalized_name,t.id])),agentIds:run.vendor==='zendesk'?await matchedAgents(env,run.project_id,source.records):undefined,conversations:own?.conversations,contacts:own?.contacts})
 own?.finish(prepared,source.records)
 for(const key of conflicts)prepared.rejections.set(key,'conflicting_duplicate_id')
 if(run.vendor==='zendesk'){
  const staff=[...prepared.effects.entries()].filter(([,effects])=>effects.some(effect=>effect.targetKind==='staff'))
  if(staff.length){
   const grants=await staffGrantAccess(env.DB,run.project_id,grantor)
   for(const [key,effects] of staff){
    const member=effects.find(effect=>effect.targetKind==='staff')!
    const role=(member.value as any).tables.memberships[0].role as 'admin'|'operator'
    if(grants?.[role])continue
    prepared.effects.set(key,effects.filter(effect=>effect!==member))
    prepared.omissions.set(key,[...(prepared.omissions.get(key)??[]),'staff_grant_exceeds_importer'])
   }
  }
  const groupedStaff=new Set(source.records.flatMap(record=>(prepared.effects.get(recordKey(record))??[])
   .filter(effect=>effect.targetKind==='staff').flatMap(effect=>(effect.value as any).tables.ticket_group_members.map((member:{group_id:string})=>member.group_id))))
  for(const record of source.records.filter(record=>record.kind==='ticket'&&!prepared.rejections.has(recordKey(record)))){
   const group=(record.payload as any).group_id
   if(group==null||prepared.rejections.has(`group/${group}`)||!prepared.effects.get(`group/${group}`)?.length)continue
   const groupId=nativeId(run.project_id,'zendesk','group',String(group)),ticket=prepared.effects.get(recordKey(record))?.[0]
   if(ticket&&groupedStaff.has(groupId))(ticket.value as any).tables.conversations[0].group_id=groupId
  }
 }
 if(run.vendor==='zendesk'){
  const owners=new Map<string,string[]>();for(const record of source.records.filter(r=>r.kind==='ticket'))for(const comment of (Array.isArray((record.payload as any).comments)?(record.payload as any).comments:[]))for(const a of (Array.isArray(comment?.attachments)?comment.attachments:[])){const key=String(a?.id);owners.set(key,[...(owners.get(key)??[]),recordKey(record)])}
  for(const record of source.records.filter(r=>r.kind==='ticket'))for(const binding of (Array.isArray((record.payload as any)._offline?.attachments)?(record.payload as any)._offline.attachments:[])){const key=`path:${binding?.path}`;owners.set(key,[...(owners.get(key)??[]),recordKey(record)])}
  for(const records of owners.values())if(records.length>1)for(const key of records)prepared.rejections.set(key,'attachment_ambiguous_ownership')
 }

 // A conversation cannot publish when its required imported contact was rejected.
 const rejectedContacts=new Set(source.records.filter(r=>['user','contact',STAFF_REQUESTER].includes(r.kind)&&prepared.rejections.has(recordKey(r))).map(r=>r.sourceId))
 for(const record of source.records){if(!['ticket','conversation'].includes(record.kind))continue;const p=record.payload as any,contact=requesterOf(run.vendor,p);if(!prepared.rejections.has(recordKey(record))&&rejectedContacts.has(contact))prepared.rejections.set(recordKey(record),'conversation_contact_rejected')}
 const {nativeById,claimById,nativeIds,collisions,staffCollisions,sourceClaims}=await planningState(env,run,source.records,prepared,existing,earlier),kept=new Set<string>()
 const legacy=await legacyPackingMatches(env,run,source.records,sourceClaims)
 await settleReplies(env,run,source.records,prepared,claimById,own)
 await settleMailHere(env,run,source.records,prepared,own?.copies)
 await settleStatuses(env,run,source.records,prepared,claimById,own)
 function compareNative(records:SourceBundle['records']){
  for(const record of records){const key=recordKey(record),claim=claimById.get(sourceIdentity(run.project_id,run.vendor,record.kind,record.sourceId));if(record.kind==='tag-name'&&claim){const tagId=existing.find(t=>t.normalized_name===record.sourceId)?.id,tag=tagId?nativeById.get(`tag/${tagId}`):undefined;if(tag)prepared.effects.set(key,[{targetKind:'tag',targetId:tag.targetId,value:tag.value}])}const emptyClaim=sourceClaims.get(sourceIdentity(run.project_id,run.vendor,record.kind,record.sourceId))?.effects_hash===rejectedClaim,mapped=(prepared.effects.get(key)??[]).length>0
   // A comment that is here was compared with its message above.
   if(record.kind==='ticket_comment'&&prepared.known.has(key)){kept.add(key);continue}
   if(emptyClaim&&record.kind!=='tag-name'&&mapped&&!prepared.rejections.has(key)){prepared.rejections.set(key,'earlier_rejection_holds_source_id');continue}
   // A changed copy of a record that never had native effects (historical staff, unsupported kinds) has nothing to replace.
   if(claim&&prepared.heldBack?.has(key)){prepared.heldBack.delete(key);prepared.rejections.set(key,'source_changed_conflict');continue}
   const sameLegacy=legacy.get(key)
   if(sameLegacy&&!emptyClaim&&!prepared.rejections.has(key)&&prepared.effects.get(key)?.every(effect=>nativeIds.get(effect.targetKind)?.has(effect.targetId))){
    prepared.retained??=new Map();prepared.retained.set(key,sameLegacy)
    prepared.known.add(key);kept.add(key);continue
   }
   if(claim&&claim!==record.payloadHash&&keptAsImported(run,record.kind)){prepared.rejections.delete(key);prepared.known.add(key);kept.add(key);prepared.omissions.set(key,[...(prepared.omissions.get(key)??[]),KEPT_AS_IMPORTED]);continue}
   // Intercom signs a new link to the same file in every copy. A conversation that would come in just as it did has not changed.
   if(claim&&claim!==record.payloadHash&&run.vendor==='intercom'&&record.kind==='conversation'&&!prepared.rejections.has(key)&&sourceClaims.get(sourceIdentity(run.project_id,run.vendor,record.kind,record.sourceId))?.effects_hash===sha256(canonicalJson(prepared.effects.get(key)??[]))){prepared.known.add(key);kept.add(key);continue}
   // Later files bring what a held conversation says since. One that is not whole is refused for what is wrong with it.
   if(claim&&claim!==record.payloadHash&&earlier&&(run.vendor==='intercom'||run.vendor==='freshdesk')&&prepared.rejections.has(key))continue
   // A ticket this file could not read for want of its group says that: the line of the group is what brings its news in.
   if(claim&&claim!==record.payloadHash&&run.source==='agent-file'&&prepared.rejections.get(key)==='ticket_group_access_unavailable')continue
   if(claim&&claim!==record.payloadHash){if(emptyClaim&&!mapped&&!prepared.rejections.has(key))prepared.known.add(key);else prepared.rejections.set(key,'source_changed_conflict');continue}
   for(const effect of prepared.effects.get(key)??[]){
    const existing=nativeById.get(`${effect.targetKind}/${effect.targetId}`)
    if(run.vendor==='zendesk'&&claim===record.payloadHash&&existing){
     // Keep the file locations that were recorded when this source was imported.
     const value=effect.value as any,prior=(existing.value as any).source
     if(Object.hasOwn(prior,'packedProvenance'))value.source.packedProvenance=prior.packedProvenance
     else delete value.source.packedProvenance
     if(value.source.history&&prior.history){
      if(Object.hasOwn(prior.history,'provenance'))value.source.history.provenance=prior.history.provenance
      else delete value.source.history.provenance
     }
     if(effect.targetKind==='conversation'&&prior.ticket_fields!==1){
      delete value.source.ticket_fields;value.tables.conversations[0].assigned_to=null
      effect.value=completeNativeValue('conversation',value) as any
      prepared.omissions.set(key,[...(prepared.omissions.get(key)??[]),'earlier_ticket_fields_preserved'])
     }
    }
    if((existing||claim)&&!nativeIds.get(effect.targetKind)?.has(effect.targetId)){prepared.rejections.set(key,'native_target_missing');continue}if(existing&&effect.targetKind==='company'&&(effect.value as any).source.created_at===null){const prior=(existing.value as any).tables.companies[0],company=(effect.value as any).tables.companies[0];company.created_at=prior.created_at;company.updated_at=prior.updated_at}if(existing&&effect.targetKind==='article'){const prior=(existing.value as any).tables.knowledge_articles[0],article=(effect.value as any).tables.knowledge_articles[0];article.source_incarnation=prior.source_incarnation;article.publication_version=`${prior.source_incarnation}:${article.source_revision}`;for(const tr of (effect.value as any).tables.knowledge_translations??[]){tr.source_version=article.publication_version;tr.published_source_version=tr.published_json?tr.source_version:null}}
    if(run.vendor==='zendesk'&&effect.targetKind==='contact'&&existing&&claim===record.payloadHash){
     const contact=(effect.value as any).tables.contacts[0],prior=(existing.value as any).tables.contacts[0]
     // Contact metadata is stored as text. API pages can list the same follows
     // in a different order, including records created before this comparison.
     if(prior&&JSON.parse(contact.metadata_json).help_section_follows&&canonicalJson(JSON.parse(prior.metadata_json))===canonicalJson(JSON.parse(contact.metadata_json)))contact.metadata_json=prior.metadata_json
    }
    if(run.vendor==='freshdesk'&&effect.targetKind==='contact'&&existing&&claim===record.payloadHash){
     // An import from before the telephone number was kept still matches its own file.
     const contact=(effect.value as any).tables.contacts[0],prior=(existing.value as any).tables.contacts[0],{phone,...rest}=JSON.parse(contact.metadata_json)
     if(phone&&prior?.metadata_json===JSON.stringify(rest))contact.metadata_json=prior.metadata_json
    }
    if(run.vendor==='freshdesk'&&effect.targetKind==='conversation'&&existing&&claim===record.payloadHash)keepStoredAuthors(effect.value as any,existing.value as any)
    const differs=!prepared.rejections.has(key)&&nativeIds.get(effect.targetKind)?.has(effect.targetId)&&(!claim||!existing||canonicalJson(existing.value)!==canonicalJson(effect.value))
    // The same person, group or field from an earlier file or pull, edited here since: the
    // edit stays, and the later tickets and replies still belong to them.
    if(differs&&existing&&(earlier?.claim(record)?.source_hash===record.payloadHash||claim===record.payloadHash&&carriesOn(run,record.kind))){prepared.known.add(key);kept.add(key)}
    else if(differs)prepared.rejections.set(key,'native_target_conflict')
   }
   // The kit knows what earlier files brought in, not what a pull or an upload on the Move in page did. That import
   // goes on holding the record, so this file only uses it.
   if(run.source==='agent-file'&&claim===record.payloadHash&&mapped&&!prepared.rejections.has(key)&&!earlier?.claim(record)){prepared.known.add(key);kept.add(key);prepared.omissions.set(key,[...(prepared.omissions.get(key)??[]),ALREADY_HERE])}
  }
 }
 if(run.vendor==='zendesk'){
  const containers=source.records.filter(r=>r.kind==='section'||r.kind==='category')
  compareNative(source.records.filter(r=>r.kind==='article'))
  publishArticleAncestors(prepared)
  compareNative(containers)
  const usableAncestry=retainNativeConflicts(run,source.records,prepared,sourceClaims,nativeById)
  const help=zendeskHelp(source.records,run.project_id)
  for(const record of source.records.filter(r=>r.kind==='section'||r.kind==='article')){
   const key=recordKey(record)
   if(prepared.rejections.has(key)||!prepared.effects.get(key)?.length)continue
   let ancestry:string[]
   try{ancestry=help.path(record.kind,record.payload as any)}catch{continue}
   if(ancestry.some(parent=>parent!==key&&prepared.rejections.has(parent)&&!usableAncestry.has(parent)))prepared.rejections.set(key,'article_ancestry_incomplete_or_conflicting')
  }
  // A later ancestry refusal can remove the last public article from a new
  // container. Existing native containers retain their reviewed visibility.
  publishArticleAncestors(prepared,nativeIds.get('category'),usableAncestry)
  mapSectionFollows(source.records,prepared,conflicts)
  compareNative(source.records.filter(r=>!['article','category','section'].includes(r.kind)))
 }else{
  compareNative(source.records)
 }
 const incomingGroups=new Map(source.records.filter(record=>!prepared.rejections.has(recordKey(record))).flatMap(record=>(prepared.effects.get(recordKey(record))??[]).filter(effect=>effect.targetKind==='group').map(effect=>[effect.targetId,record] as const)))
 for(const record of source.records){
  const key=recordKey(record),effects=prepared.effects.get(key)??[],member=effects.find(effect=>effect.targetKind==='staff')
  if(run.vendor==='zendesk'&&record.kind==='ticket'&&!prepared.rejections.has(key)){
   const group=effects.find(effect=>effect.targetKind==='conversation')?.value as any
   const groupId=group?.tables.conversations[0].group_id
   if(groupId&&!incomingGroups.has(groupId))prepared.rejections.set(key,'ticket_group_access_unavailable')
  }
  if(!member||conflicts.has(key))continue
  const groups=(member.value as any).tables.ticket_group_members as {group_id:string}[]
  const reason=staffCollisions.has(member.targetId)?'staff_existing_identity_held':groups.some(group=>!incomingGroups.has(group.group_id))?'staff_group_access_held':prepared.rejections.has(key)?'staff_native_conflict_held':null
  if(reason){
   prepared.effects.set(key,[])
   prepared.rejections.delete(key)
   prepared.omissions.set(key,[...(prepared.omissions.get(key)??[]),reason])
  }
 }
 for(const record of source.records){const key=recordKey(record),effects=kept.has(key)?[]:prepared.effects.get(key)??[];for(const effect of effects)if(effect.targetKind==='contact')for(const link of (effect.value as any).tables.contact_companies??[])if(source.records.some(company=>prepared.rejections.has(recordKey(company))&&(prepared.effects.get(recordKey(company))??[]).some(target=>target.targetKind==='company'&&target.targetId===link.company_id)))prepared.rejections.set(key,'contact_company_unavailable')}
 for(const record of source.records)for(const effect of kept.has(recordKey(record))?[]:prepared.effects.get(recordKey(record))??[]){if(effect.targetKind!=='contact')continue;const collision=collisions.get(effect.targetId);if(collision?.email)prepared.rejections.set(recordKey(record),'native_contact_email_conflict');if(collision?.external)prepared.rejections.set(recordKey(record),'native_contact_identity_conflict')}
 const emailOwners=new Map<string,string[]>();for(const record of source.records){if(!['user','contact'].includes(record.kind)||kept.has(recordKey(record)))continue;const p=record.payload as any,addressValue=run.vendor==='helpscout'?(prepared.effects.get(recordKey(record))?.find(e=>e.targetKind==='contact')?.value as any)?.tables.contacts[0]?.email:address(p.email);if(typeof addressValue==='string'){const address=addressValue.trim().toLowerCase();emailOwners.set(address,[...(emailOwners.get(address)??[]),recordKey(record)])}}
 for(const owners of emailOwners.values())if(owners.length>1)for(const key of owners)prepared.rejections.set(key,'duplicate_source_email')
 for(const record of source.records){if(!['ticket','conversation'].includes(record.kind))continue;const p=record.payload as any,contact=requesterOf(run.vendor,p);if(!prepared.rejections.has(recordKey(record))&&requesterKeys(run.vendor,contact).some(key=>prepared.rejections.has(key)))prepared.rejections.set(recordKey(record),'conversation_contact_rejected');if(!prepared.rejections.has(recordKey(record))&&run.vendor==='zendesk'&&Array.isArray(p.comments)&&p.comments.some((comment:any)=>prepared.rejections.has(`user/${comment.author_id}`)))prepared.rejections.set(recordKey(record),'comment_author_conflict');if(!prepared.rejections.has(recordKey(record))&&run.vendor==='freshdesk'&&Array.isArray(p.conversations)&&p.conversations.some((part:any)=>prepared.rejections.has(`contact/${part?.user_id}`)))prepared.rejections.set(recordKey(record),'comment_author_conflict');if(!prepared.rejections.has(recordKey(record))&&run.vendor==='intercom'&&[p.source?.author,...(p.conversation_parts?.conversation_parts??[]).map((part:any)=>part.author)].some(author=>author&&['contact','user','lead'].includes(author.type)&&prepared.rejections.has(`contact/${author.id}`)))prepared.rejections.set(recordKey(record),'comment_author_conflict')}
 for(const record of source.records)if(run.vendor==='zendesk'&&record.kind==='ticket_comment'&&!prepared.rejections.has(recordKey(record))&&prepared.rejections.has(`user/${(record.payload as any).author_id}`))prepared.rejections.set(recordKey(record),'comment_author_conflict')
 if(run.vendor==='intercom'||run.vendor==='freshdesk')settleNews(run,source.records,prepared)
 for(const record of source.records)if(run.vendor==='zendesk'&&record.kind==='sla_policy'&&prepared.rejections.has('schedule/'+(record.payload as any).move_in_schedule_id))prepared.rejections.set(recordKey(record),'sla_policy_calendar_unavailable')
 for(const record of source.records)if(run.vendor==='zendesk'&&record.kind==='ticket_form'){const ids=(record.payload as any).ticket_field_ids;if(Array.isArray(ids)&&ids.some((id:any)=>prepared.rejections.has('ticket_field/'+id)))prepared.rejections.set(recordKey(record),'form_field_unavailable')}
 for(const record of source.records)if(run.vendor==='zendesk'&&record.kind==='ticket'){const values=(prepared.effects.get(recordKey(record))?.[0]?.value as any)?.tables?.ticket_field_values??[];if(values.some((value:any)=>source.records.some(field=>field.kind==='ticket_field'&&(prepared.effects.get(recordKey(field))?.[0]?.targetId===value.field_id)&&prepared.rejections.has(recordKey(field)))))prepared.rejections.set(recordKey(record),'ticket_custom_field_definition_conflict')}
 for(const record of source.records)if(run.vendor==='mailbox'&&record.kind==='conversation'&&((record.payload as any).messages||[]).some((m:any)=>prepared.rejections.has(`contact/${m.sender_id}`)))prepared.rejections.set(recordKey(record),'comment_author_conflict')
 for(const record of source.records)if(run.vendor==='mailbox'&&record.kind==='ticket_comment'&&prepared.rejections.has(`contact/${(record.payload as any).sender_id}`))prepared.rejections.set(recordKey(record),'comment_author_conflict')
 if(run.vendor==='helpscout'){const usableAncestry=retainNativeConflicts(run,source.records,prepared,sourceClaims,nativeById);for(const record of source.records){const p=record.payload as any,dependencies=record.kind==='category'?[`collection/${p.collectionId}`]:record.kind==='article'?[`collection/${p.collectionId}`,...(Array.isArray(p.categories)?p.categories.map((id:any)=>`category/${id}`):[])]:[];if(dependencies.some(key=>prepared.rejections.has(key)&&!usableAncestry.has(key)))prepared.rejections.set(recordKey(record),'article_ancestry_incomplete_or_conflicting')}}
 retainNativeConflicts(run,source.records,prepared,sourceClaims,nativeById)
 settleStaffReview(source,prepared)
 return {source,prepared}
}
/** What a conversation says since its import comes in together, as the conversation did: with one message refused, those
 * after it would stand in the wrong order, and a state read there could finish a question that is not here. An old message
 * that reads otherwise there now is here in its first words, so it is no news and holds none back. */
function settleNews(run:Run,records:SourceBundle['records'],prepared:Awaited<ReturnType<typeof prepareMapping>>){
 const news=records.filter(record=>record.kind==='ticket_comment'||record.kind===TICKET_STATUS),of=(record:SourceRecord)=>String((record.payload as any)?.ticket_id),refused=new Set<string>()
 for(const record of news){
  const p=record.payload as any,key=recordKey(record),author=record.kind!=='ticket_comment'?undefined:run.vendor==='freshdesk'?p.user_id:['contact','user','lead'].includes(p.author?.type)?p.author.id:undefined
  if(author!==undefined&&!prepared.rejections.has(key)&&prepared.rejections.has(`contact/${author}`))prepared.rejections.set(key,'comment_author_conflict')
  if(prepared.rejections.has(key)&&prepared.rejections.get(key)!=='source_changed_conflict')refused.add(of(record))
 }
 for(const record of news)if(refused.has(of(record))&&!prepared.rejections.has(recordKey(record)))prepared.rejections.set(recordKey(record),'another_new_message_refused')
}
/** A reply attaches to the conversation an earlier import holds for its ticket, and
 * only once: a comment that ticket already carries (or an earlier reply import
 * holds under another review) is refused by name, or left out of an agent's file. */
async function settleReplies(env:Env,run:Run,records:SourceBundle['records'],prepared:Awaited<ReturnType<typeof prepareMapping>>,claims:Map<string,string>,own?:OwnTickets){
 const ours=new Set(own?.conversations.values()),holds=(row:{held:number;conversation:string})=>!!row.held||ours.has(row.conversation)
 const wanted=records.filter(record=>record.kind==='ticket_comment'&&!prepared.rejections.has(recordKey(record))).flatMap(record=>{const effect=prepared.effects.get(recordKey(record))?.[0];return effect?[{key:recordKey(record),id:effect.targetId,conversation:(effect.value as any).source.conversation,claimed:claims.has(sourceIdentity(run.project_id,run.vendor,record.kind,record.sourceId))}]:[]})
 if(!wanted.length)return
 const rows=(await env.DB.prepare("SELECT json_extract(w.value,'$.key') key,json_extract(w.value,'$.conversation') conversation,EXISTS(SELECT 1 FROM move_in_origins o WHERE o.project_id=?1 AND o.target_kind='conversation' AND o.target_id=json_extract(w.value,'$.conversation')) held,(EXISTS(SELECT 1 FROM messages m WHERE m.project_id=?1 AND m.id=json_extract(w.value,'$.id')) OR EXISTS(SELECT 1 FROM move_in_notes n WHERE n.project_id=?1 AND n.id=json_extract(w.value,'$.id'))) present,json_extract(w.value,'$.claimed') claimed FROM json_each(?2) w").bind(run.project_id,JSON.stringify(wanted)).all<{key:string;conversation:string;held:number;present:number;claimed:number}>()).results
 // An agent's file may give a comment again that is here: it brings nothing, unless the other service now says something else in it.
 const again=run.source==='agent-file'?rows.filter(row=>holds(row)&&row.present):[],given=new Map(records.map(record=>[recordKey(record),record.payload])),targets=new Map(wanted.map(({key,id})=>[key,id]))
 // Zendesk gives a comment with and without its markup. Elsewhere the words are those this file would bring in.
 const said=(key:string)=>{if(run.vendor==='zendesk')return given.get(key);const {messages,move_in_notes}=(prepared.effects.get(key)![0].value as any).tables;return {plain_body:(messages?.[0]??move_in_notes[0]).content,public:!!messages?.length}}
 const rewritten=await rewrittenComments(env.DB,run.project_id,again.map(({key})=>({id:targets.get(key)!,comment:said(key)})))
 for(const {key} of again)if(rewritten.has(targets.get(key)!))prepared.rejections.set(key,'source_changed_conflict');else{prepared.known.add(key);prepared.omissions.set(key,[...(prepared.omissions.get(key)??[]),ALREADY_HERE])}
 for(const row of rows){if(!holds(row))prepared.rejections.set(row.key,'comment_conversation_unavailable');else if(row.present&&!row.claimed&&run.source!=='agent-file')prepared.rejections.set(row.key,'comment_already_imported')}
}
