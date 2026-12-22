import {credentialBindings} from './credentials'
import {plannedReach} from './reach'
import {requesterKeys,requesterAdmission,assertAdmission} from './requester-admission'
import {mailboxProofSql,portalMailboxSql} from '../identity/mailbox'
import type {Env} from '../../platform/env'
import {ApiError} from './errors'
import {canonicalJson} from '../import-kit/src/provenance/identity'
export {canonicalJson}
export function text(value:unknown,max:number){if(typeof value==='string'&&value.length>max)throw new ApiError(413,'payload_too_large');if(typeof value!=='string'||!value.trim())throw new ApiError(400,'invalid_request');return value.trim()}
export async function createInput(env:Env,p:string,credential:any,b:any){
 for(const key of Object.keys(b))if(!['requester','subject','body','attachments','source_ref','channel','priority','tags','brand_id','mailbox_id','group_id','form_id'].includes(key))throw new ApiError(403,'outside_credential_bounds')
 const subject=text(b.subject,500),content=text(b.body,100000),bindings=credentialBindings(credential),priority=b.priority??'normal',channel='api:'+credential.source_product
 if(b.channel!==undefined&&b.channel!==channel)throw new ApiError(403,'outside_credential_bounds')
 if(!['low','normal','high','urgent'].includes(priority))throw new ApiError(400,'invalid_request')
 const reach=plannedReach(p,credential.id,b);if(!await env.DB.prepare(reach.sql).bind(...reach.params).first())throw new ApiError(403,'outside_credential_bounds')
 const values={priorities:priority}
 for(const [key,value] of Object.entries(values))if(bindings[key]&&(value===undefined||!bindings[key].includes(value)))throw new ApiError(403,'outside_credential_bounds')
 if(b.brand_id&&b.brand_id!==p)throw new ApiError(403,'outside_credential_bounds')
 for(const [field,table] of [['mailbox_id','mailbox_connections'],['group_id','ticket_groups'],['form_id','request_forms']])if(b[field]&&!await env.DB.prepare(`SELECT 1 FROM ${table} WHERE project_id=? AND id=?`).bind(p,b[field]).first())throw new ApiError(404,'not_found')
 const tags=b.tags??[]
 if(!Array.isArray(tags)||tags.length>100||tags.some(t=>typeof t!=='string'))throw new ApiError(400,'invalid_request')
 for(const tag of tags){if(bindings.tags&&!bindings.tags.includes(tag))throw new ApiError(403,'outside_credential_bounds');if(!await env.DB.prepare('SELECT 1 FROM workspace_tags WHERE project_id=? AND id=?').bind(p,tag).first())throw new ApiError(403,'outside_credential_bounds')}
 let ref:string|null=null,url:string|null=null
 if(b.source_ref){if(b.source_ref.product!==credential.source_product)throw new ApiError(403,'outside_credential_bounds');ref=text(b.source_ref.ref,200);if(b.source_ref.url){try{const parsed=new URL(b.source_ref.url);if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw Error();url=parsed.href}catch{throw new ApiError(400,'invalid_source_url')}}}
 const requester=b.requester
 if(!requester||typeof requester!=='object'||Array.isArray(requester)||Object.keys(requester).some(k=>!['email','phone','external_id','name'].includes(k)))throw new ApiError(400,'invalid_requester')
 const email=requester.email===undefined?null:text(requester.email,254).toLowerCase(),phone=requester.phone===undefined?null:text(requester.phone,16),external=requester.external_id===undefined?null:credential.source_product+':'+text(requester.external_id,200),name=requester.name===undefined?null:text(requester.name,200)
 if(!email&&!phone&&!external||email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone&&!/^\+[1-9][0-9]{6,14}$/.test(phone))throw new ApiError(400,'invalid_requester')
 const keys=requesterKeys(p,[...(email?[{kind:'email',value:email}]:[]),...(phone?[{kind:'phone',value:phone}]:[]),...(external?[{kind:'external',value:external}]:[])]),digests=keys.map(k=>k.digest),admission=requesterAdmission(p,keys)
 const state=await assertAdmission(env,admission,true)
 // One mailbox may have proven itself on several contacts, for example by answering
 // two forms. The address alone names the one its fresh mail goes to; only
 // identifiers that name different people conflict.
 const [owners,named]=(await env.DB.batch<any>([
  env.DB.prepare(`SELECT * FROM contacts WHERE project_id=?1 AND lower(trim(email))=?2 AND lower(email)=?2 AND ${mailboxProofSql('contacts')} ORDER BY ${portalMailboxSql('contacts')} DESC,is_verified DESC,created_at,id`).bind(p,email),
  env.DB.prepare(`SELECT * FROM contacts WHERE project_id=?1 AND external_id=?2 AND is_verified=1 UNION SELECT * FROM contacts WHERE project_id=?1 AND json_extract(metadata_json,'$.phone')=?3 AND json_extract(metadata_json,'$.phone_verified')=1`).bind(p,external,phone),
 ])).map(result=>result.results)
 if(named.length>1||named.length&&owners.length&&!owners.some(owner=>owner.id===named[0].id))throw new ApiError(409,'identity_conflict')
 const contact=named[0]??owners[0],flags=JSON.parse(contact?.metadata_json??'{}')
 flags.is_blocked=state.blocked
 return {subject,content,priority,channel,tags,ref,url,email,phone,external,name,keys,digests,admission,contact,flags}
}
