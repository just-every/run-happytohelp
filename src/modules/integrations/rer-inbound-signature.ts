import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {canonical,rawDigest,rerMail,managedMailAddress} from './rer-mail-contract'
import {inboundTarget} from './inbound-routing'

export const rerInboundPath='/api/integrations/email/rer/v1/inbound'
export interface RerInboundMetadata {version:1;deliveryId:string;mailboxId:string;workspaceId:string;generation:number;envelopeFrom:string;envelopeTo:string;verdict:'verified'|'failed'|'unproven';timestamp:number;bodySha256:string}
const refuse=()=>new HTTPException(403,{message:'Inbound mail authentication refused'})
function decode(value:string|null,limit:number){
 if(!value||value.length>limit||!/^[A-Za-z0-9_-]+$/.test(value))throw refuse()
 try{return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),char=>char.charCodeAt(0))}catch{throw refuse()}
}
export interface RerInboundAdmission {metadata:RerInboundMetadata;signature:Uint8Array;key:string}
/** Everything checkable before the body is read: managed mail on, the exact door, well-formed fresh metadata, a
 * signature of the right shape and a declared length within the limit. A refusal reads no body and touches no storage. */
export function admitRerInbound(env:Env,request:Request,maxBytes:number):RerInboundAdmission{
 const url=new URL(request.url)
 if(!rerMail(env)||env.H2H_RER_MAIL_VERSION!=='1'||typeof env.RER_MAIL_INGRESS_KEY!=='string'||!env.RER_MAIL_INGRESS_KEY||request.method!=='POST'||url.pathname!==rerInboundPath||url.search)throw refuse()
 let m:any
 try{m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decode(request.headers.get('X-RER-Mail-Metadata'),8192)))}catch{throw refuse()}
 const names=['version','deliveryId','mailboxId','workspaceId','generation','envelopeFrom','envelopeTo','verdict','timestamp','bodySha256']
 if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).length!==names.length||Object.keys(m).some(key=>!names.includes(key))||m.version!==1||!['verified','failed','unproven'].includes(m.verdict)||!Number.isSafeInteger(m.generation)||m.generation<1||!Number.isSafeInteger(m.timestamp)||Math.abs(Date.now()-m.timestamp)>5*60*1000||typeof m.bodySha256!=='string'||!/^[a-f0-9]{64}$/.test(m.bodySha256)||['deliveryId','mailboxId','workspaceId'].some(name=>typeof m[name]!=='string'||!m[name]||m[name].length>200||/[\x00-\x1f\x7f]/.test(m[name]))||typeof m.envelopeFrom!=='string'||m.envelopeFrom.length>320||/[\r\n\0]/.test(m.envelopeFrom)||typeof m.envelopeTo!=='string'||m.envelopeTo.length>320||/[\r\n\0]/.test(m.envelopeTo))throw refuse()
 const signature=decode(request.headers.get('X-RER-Mail-Signature'),100)
 if(signature.byteLength!==32)throw refuse()
 const declared=request.headers.get('Content-Length')
 if(declared!==null&&!(/^\d+$/.test(declared)&&Number(declared)<=maxBytes))throw new HTTPException(413,{message:'Email exceeds the size limit'})
 return {metadata:m,signature,key:env.RER_MAIL_INGRESS_KEY}
}
/** The trusted edge signs its verdict over the admitted metadata and the bounded body. MIME Authentication-Results
 * never supply authority here. WebCrypto verifies HMAC in constant time. */
export async function authenticateRerInbound(env:Env,admission:RerInboundAdmission,raw:Uint8Array):Promise<RerInboundMetadata>{
 const {metadata:m,signature}=admission
 if(await rawDigest(raw)!==m.bodySha256)throw refuse()
 const prefix=new TextEncoder().encode(`POST\n${rerInboundPath}\n${canonical(m)}\n`),signed=new Uint8Array(prefix.length+raw.length);signed.set(prefix);signed.set(raw,prefix.length)
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(admission.key),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 if(!await crypto.subtle.verify('HMAC',key,Uint8Array.from(signature).buffer,signed.buffer))throw refuse()
 const bound=await env.DB.prepare(`SELECT b.address FROM rer_mailboxes b JOIN email_settings e ON e.project_id=b.project_id WHERE b.project_id=? AND b.mailbox_id=? AND b.generation=? AND b.state='active' AND b.route_active=1 AND e.is_enabled=1 AND lower(e.inbound_address)=lower(b.address) AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=b.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)`).bind(m.workspaceId,m.mailboxId,m.generation).first<{address:string}>()
 if(!bound||inboundTarget(m.envelopeTo)?.mailbox!==managedMailAddress(bound.address))throw refuse()
 return m
}
