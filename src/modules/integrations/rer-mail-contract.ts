import type {Env} from '../../platform/env'
import {HTTPException} from 'hono/http-exception'

export const rerSelected=(env:Env)=>env.MAIL_MODE?env.MAIL_MODE==='rer':env.MAIL_PROVIDER==='rer'
/** Owner-only mail: MAIL_RECIPIENTS=owner, or Run Edit Run mail without the mailbox the platform assigns. A Business
 * relay sender (MAIL_PROVIDER=rer with its MAIL_FROM, MAIL_RELAY_URL and MAIL_API_KEY settings) arrives without one,
 * so the Worker starts it as the owner-only relay whatever MAIL_RECIPIENTS says. */
export const ownerOnlyMail=(env:Env)=>env.MAIL_RECIPIENTS==='owner'||rerSelected(env)&&!String(env.RER_MAILBOX_ID??'').trim()
/** Managed conversation mail. Owner-only mail never runs it: there the platform relay carries only the
 * owner's own sign-in link (rer-relay-mail.ts) and every other mail stays off. */
export const rerMail=(env:Env)=>!ownerOnlyMail(env)&&rerSelected(env)
export const managedMailAddress=(value:unknown)=>typeof value==='string'?value.toLowerCase():null
export function rerConfigured(env:Env){return env.H2H_RER_MAIL_VERSION==='1'&&Boolean(env.MAIL_API_KEY&&env.MAIL_RELAY_URL&&env.RER_MAILBOX_ID&&env.RER_MAIL_ADDRESS&&env.RER_MAIL_INGRESS_KEY&&env.RER_MAIL_CONTROL_URL&&env.INBOUND_EMAIL_TOKEN&&env.INTEGRATION_ENCRYPTION_KEY)&&managedMailAddress(env.MAIL_FROM)===managedMailAddress(env.RER_MAIL_ADDRESS)}
export const beforeDispatch='Managed email was refused before provider dispatch'
export const maxMailBytes=24*1024*1024
export const canonical=(value:unknown):string=>JSON.stringify(value&&typeof value==='object'?Array.isArray(value)?value.map(item=>JSON.parse(canonical(item))):Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([key,item])=>[key,JSON.parse(canonical(item))])):value)
export async function rawDigest(raw:Uint8Array){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(raw).buffer))].map(v=>v.toString(16).padStart(2,'0')).join('')}
/** A deadline, when given, cancels a body that has not fully arrived by then: a trickled body cannot hold the reader. */
export async function boundedMailBody(stream:ReadableStream<Uint8Array>|null,limit=maxMailBytes,deadlineMs?:number){
 const reader=stream?.getReader(),chunks:Uint8Array[]=[];let size=0,expired=false
 const timer=reader&&deadlineMs?setTimeout(()=>{expired=true;reader.cancel().catch(()=>{})},deadlineMs):undefined
 if(reader)try{for(;;){const {done,value}=await reader.read();if(expired)throw new HTTPException(408,{message:'Email body did not arrive in time'});if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new HTTPException(413,{message:'Email exceeds the size limit'})}chunks.push(value)}}finally{clearTimeout(timer);reader.releaseLock()}
 const raw=new Uint8Array(size);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length}return raw
}
/** Authority is sent only to the configured HTTPS service, never through a redirect. */
export function mailService(value:unknown){
 let url:URL
 try{url=new URL(String(value))}catch{throw new HTTPException(503,{message:'Managed email service is unavailable'})}
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw new HTTPException(503,{message:'Managed email service is unavailable'})
 return url
}
export async function mailJson(response:Response){
 const bytes=await boundedMailBody(response.body,64*1024)
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{throw new HTTPException(503,{message:'Managed email service returned an unknown outcome'})}
}
export interface ManagedMailbox {project_id:string;allocation_key:string;mailbox_id:string|null;address:string|null;generation:number;state:string;configured:number;route_active:number;last_inbound_at:number|null;last_outbound_at:number|null;error:string|null;updated_at:number;route_checked_at:number|null;route_check_next_at:number;route_check_failures:number;route_check_error:string|null}
export const liveWorkspace=`NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=rer_mailboxes.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)`
export async function managedMailbox(env:Env,projectId?:string){const row=await env.DB.prepare(`SELECT * FROM rer_mailboxes WHERE ${projectId?'project_id=?':"allocation_key='default'"} AND state<>'revoked' AND ${liveWorkspace}`).bind(...projectId?[projectId]:[]).first<ManagedMailbox>();return row?{...row,address:managedMailAddress(row.address)}:null}
