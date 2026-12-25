import type {Actor,Env} from '../../platform/env'
import {realContactSql} from '../../modules/customers/no-requester'
import {doNotWriteSql} from '../../modules/customers/do-not-write'
import {knownBadAddresses} from '../../modules/integrations/bad-addresses'
import {emailAddress} from '../../modules/integrations/inbound-routing'
import {typedAddressSql} from '../../modules/integrations/inbound-authority'
import {messageNotificationRecipients,type NotificationContact} from '../../modules/integrations/notification-recipients'
import {admissionState,requesterAdmission,requesterKeys} from '../../modules/api-integrations/requester-admission'
import {newRequesterId} from '../../modules/management/outbound-ticket-store'
import {invalidArgument} from './refusals'

const reasons={
 not_found:'No person in this workspace has this id or email address. This tool writes only to people the company already deals with. If the company knows this person from elsewhere, ask for them alone with new_person.',
 several_people:'Several people here use this address. Give the contact id instead.',
 same_address:'Another person on this list has the same address, so it gets one message.',
 do_not_write:'This person asked not to be written to.',
 unavailable:'This person is blocked, was erased or is being erased.',
 email_off:'This person turned email notices off.',
 no_address:'No proven email address is recorded for this person.',
 own_address:'This is the address of the person you act for.',
 bad_address:'Mail to this address bounced. Correct the address first.',
 not_sent:'Nothing was sent to this person. Their record, your access or your permission changed. Check before you ask again.',
 already_written:'A conversation with this same subject and text was started with this person less than 20 hours ago. Nothing was sent again.',
 may_have_it:'A conversation with this same subject and text was started with this person less than 20 hours ago, and nobody knows whether its email was sent. Do not send it again. Tell the owner, who can look for it at the mail provider.',
 unconfirmed:'It is not confirmed whether this person’s message was created. Look for their conversation before you write again, and tell the owner if you cannot find out.',
}
export type SkipReason=keyof typeof reasons
/** `person` is the entry exactly as the caller gave it. */
export interface Skipped {person:string;id?:string;conversation_id?:string;reason:SkipReason;detail:string}
export interface Recipient {person:string;id:string;name:string;email:string
 /** Not here yet. The contact is made in the same commit as their conversation, once the owner has said yes. */
 added?:true}
/** Somebody the company knows from elsewhere, as the agent describes them to the owner. */
export interface NewPerson {email:string;name:string;known_from:string}
export const skippedSchema={type:'array',items:{type:'object',properties:{person:{type:'string'},id:{type:'string'},conversation_id:{type:'string'},reason:{enum:Object.keys(reasons)},detail:{type:'string'}},required:['person','reason','detail'],additionalProperties:false}}
export const skip=(person:string,reason:SkipReason,id?:string):Skipped=>({person,...(id?{id}:{}),reason,detail:reasons[reason]})

type Row=NotificationContact&{asked:string;name:string|null;typed:number}

/** Who on this list can be written to now, and why each other entry is left out. An address somebody
 * only typed into another tool's form may be a stranger's, so a first message never goes there. */
export async function startAudience(env:Env,actor:Actor,entries:readonly string[]){
 const asked=JSON.stringify([...new Set(entries.map(entry=>entry.trim()))])
 const columns=`person.value asked,ct.id,ct.project_id,ct.name,ct.email,ct.metadata_json,ct.is_verified,ct.external_id,1 notice_eligible,${doNotWriteSql('ct')} do_not_write,${typedAddressSql('ct')} typed`
 const live=`${realContactSql('ct')} AND coalesce(json_extract(ct.metadata_json,'$.is_erased'),0)!=1 AND coalesce(json_extract(ct.metadata_json,'$.is_deleted'),0)!=1`
 const [byId,byEmail,sender]=await env.DB.batch<Row>([
  env.DB.prepare(`SELECT ${columns} FROM json_each(?) person CROSS JOIN contacts ct ON ct.id=person.value AND ct.project_id=? WHERE ${live}`).bind(asked,actor.projectId),
  env.DB.prepare(`SELECT ${columns} FROM json_each(?) person CROSS JOIN contacts ct ON ct.project_id=? AND lower(ct.email)=lower(person.value) WHERE instr(person.value,'@')>0 AND ${live}`).bind(asked,actor.projectId),
  env.DB.prepare('SELECT id,email FROM users WHERE id=?').bind(actor.id),
 ])
 const recipients:Recipient[]=[],skipped:Skipped[]=[]
 const ids=new Set<string>(),addresses=new Set<string>()
 for(const entry of entries){
  const own=byId.results.find(row=>row.asked===entry.trim())
  const matches=own?[own]:byEmail.results.filter(row=>row.asked===entry.trim())
  if(matches.length!==1){skipped.push(skip(entry,matches.length?'several_people':'not_found'));continue}
  const [contact]=matches,flags=JSON.parse(contact.metadata_json||'{}')
  const {recipients:[recipient],state}=messageNotificationRecipients([contact],sender.results[0],'business-agent')
  const reason:SkipReason|undefined=flags.is_blocked||flags.is_erasing?'unavailable':contact.do_not_write?'do_not_write':flags.portal_notification_emails===0?'email_off'
   :state==='sender_address'?'own_address':!recipient||!emailAddress(contact.email)||contact.typed&&flags.provided_email_source!=='operator'?'no_address':ids.has(contact.id)||addresses.has(recipient.email)?'same_address':undefined
  if(reason){skipped.push(skip(entry,reason,contact.id));continue}
  ids.add(contact.id);addresses.add(recipient.email)
  recipients.push({person:entry,id:contact.id,name:contact.name?.trim()||'Customer',email:recipient.email})
 }
 const bad=await knownBadAddresses(env,actor.projectId,recipients)
 return {recipients:recipients.filter(person=>!bad.has(person.id)),
  skipped:[...skipped,...recipients.filter(person=>bad.has(person.id)).map(person=>skip(person.person,'bad_address',person.id))]}
}

/** Erasure and blocking hold for an address on every door alike, whether or not a contact still has it. */
export const newPersonAdmission=(projectId:string,address:string)=>requesterAdmission(projectId,requesterKeys(projectId,[{kind:'email',value:address}]))
/** The one person of a `new_person` call. Whoever is here already is written to as they stand here, under the same rules as
 * anybody on a list. Whoever is not may be added, unless they were erased, are blocked or asked for no mail. */
export async function newAudience(env:Env,actor:Actor,{email,name}:NewPerson):Promise<{recipients:Recipient[];skipped:Skipped[]}>{
 const address=emailAddress(email)
 if(!address||address!==email.trim().toLowerCase())throw invalidArgument('new_person','email must be one plain email address','ana@example.com')
 const refused=(reason:SkipReason)=>({recipients:[],skipped:[skip(email,reason)]})
 const [here,state]=await Promise.all([startAudience(env,actor,[email]),admissionState(env,newPersonAdmission(actor.projectId,address))])
 if(state.blocked)return refused('unavailable')
 if(here.skipped[0]?.reason!=='not_found')return here
 // A contact can also carry the address as the one chosen for their mail.
 const holds=(condition:string)=>`EXISTS(SELECT 1 FROM contacts ct WHERE ct.project_id=?1 AND (lower(ct.email)=?2 OR lower(trim(json_extract(ct.metadata_json,'$.provided_email')))=?2) AND ${condition})`
 const row=(await env.DB.prepare(`SELECT ${holds("json_extract(ct.metadata_json,'$.is_deleted')=1")} deleted,${holds(doNotWriteSql('ct'))} asked,
  ${holds("json_extract(ct.metadata_json,'$.portal_notification_emails')=0")} off,EXISTS(SELECT 1 FROM users WHERE id=?3 AND lower(email)=?2) own,
  (SELECT json_group_array(ct.id) FROM contacts ct WHERE ct.project_id=?1 AND lower(trim(json_extract(ct.metadata_json,'$.provided_email')))=?2 AND json_extract(ct.metadata_json,'$.provided_email_source')='operator') chosen`)
  .bind(actor.projectId,address,actor.id).first<{deleted:number;asked:number;off:number;own:number;chosen:string}>())!
 const reason:SkipReason|undefined=state.erased||row.deleted?'unavailable':row.asked?'do_not_write':row.off?'email_off':row.own?'own_address':undefined
 if(reason)return refused(reason)
 // A teammate chose this address for somebody here, so it is that person, not a second one.
 const chosen=JSON.parse(row.chosen) as string[]
 if(chosen.length>1)return refused('several_people')
 if(chosen.length){
  const {recipients,skipped}=await startAudience(env,actor,chosen)
  return {recipients:recipients.map(person=>({...person,person:email})),skipped:skipped.map(({reason})=>skip(email,reason))}
 }
 return {recipients:[{person:email,id:await newRequesterId(actor.projectId,address),name:name.trim(),email:address,added:true}],skipped:[]}
}
/** Whom a call writes to: its list, or its one new person. */
export const audienceOf=(env:Env,actor:Actor,args:Record<string,unknown>)=>args.new_person===undefined
 ?startAudience(env,actor,args.people as string[]):newAudience(env,actor,args.new_person as NewPerson)
