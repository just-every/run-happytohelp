import {mailboxMode,modeCursor,type MailboxMode} from './mode'
import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../../platform/env'
import {encryptToken,decryptToken} from '../secrets'
import type {MailboxRow,MailboxAddress,MailboxProvider} from './types'
import {ticketReference} from '../../tickets/reference'

export function address(value:unknown):string {
 if(typeof value!=='string'||value.length>320||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/i.test(value.trim()))throw new HTTPException(400,{message:'Valid mailbox address required'})
 return value.trim().toLowerCase()
}
export async function mailboxForDelivery(env:Env,projectId:string,mailboxId?:string):Promise<MailboxRow|null>{
 if(!mailboxId)return null // Caller must deliberately select a support mailbox.
 return env.DB.prepare(`SELECT m.* FROM mailbox_connections m WHERE m.id=? AND m.project_id=? AND m.status='connected'
 AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=m.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)`)
 .bind(mailboxId,projectId).first<MailboxRow>()
}
export async function getMailbox(env:Env,projectId:string,id:string){
 const row=await env.DB.prepare('SELECT * FROM mailbox_connections WHERE id=? AND project_id=?').bind(id,projectId).first<MailboxRow>()
 if(!row)throw new HTTPException(404,{message:'Mailbox not found'})
 return row
}
export const credentialScope=(row:Pick<MailboxRow,'project_id'|'id'>)=>`${row.project_id}:mailbox:${row.id}`
export async function readCredential<T>(env:Env,row:MailboxRow):Promise<T>{
 if(!row.credential_cipher)throw new HTTPException(409,{message:'Mailbox needs reconnecting'})
 return JSON.parse(await decryptToken(env,credentialScope(row),row.credential_cipher)) as T
}
export async function sealCredential(env:Env,row:Pick<MailboxRow,'project_id'|'id'>,value:unknown){return encryptToken(env,credentialScope(row),JSON.stringify(value))}
export async function assertAddressAvailable(env:Env,projectId:string,value:string,mailboxId:string){
 const other=await env.DB.prepare('SELECT mailbox_id FROM mailbox_addresses WHERE address=? AND mailbox_id<>?').bind(value,mailboxId).first()
 const legacy=await env.DB.prepare(`SELECT e.project_id FROM email_settings e WHERE lower(e.inbound_address)=? AND e.project_id<>? AND e.is_enabled=1
 AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=e.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)`).bind(value,projectId).first()
 if(other||legacy)throw new HTTPException(409,{message:'Address already belongs to an active mailbox'})
}
export async function saveConnection(env:Env,input:{id:string;projectId:string;provider:MailboxProvider;address:string;displayName:string;actorId:string;credential?:unknown;addresses:MailboxAddress[];expectedVersion?:number;authorityRevision?:number;mode?:MailboxMode;sentFolder?:string;shared?:boolean}){
 const primary=address(input.address),addresses=[...new Map(input.addresses.map(a=>[address(a.address),a])).values()]
 if(!addresses.some(a=>address(a.address)===primary))throw new HTTPException(400)
 if(addresses.length>100)throw new HTTPException(400,{message:'Too many mailbox aliases'})
 for(const a of addresses)await assertAddressAvailable(env,input.projectId,address(a.address),input.id)
 const cipher=input.credential===undefined?null:await sealCredential(env,{id:input.id,project_id:input.projectId},input.credential),now=Date.now(),mutation=crypto.randomUUID()
 try{const results=await env.DB.batch([
  env.DB.prepare(`INSERT INTO mailbox_connections(id,project_id,provider,address,display_name,status,credential_cipher,connected_by,created_at,updated_at,mutation_token,cursor_json)
   SELECT ?,?,?,?,?,'connected',?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM project_settings WHERE project_id=? AND json_extract(settings_json,'$.deleted_at') IS NOT NULL)
   AND EXISTS(SELECT 1 FROM memberships WHERE project_id=? AND user_id=? AND role IN ('owner','admin'))
   AND (? IS NULL OR ?=(SELECT revision FROM integration_authority_epoch WHERE id=1))
   ON CONFLICT(id) DO UPDATE SET credential_cipher=excluded.credential_cipher,credential_version=mailbox_connections.credential_version+1,status='connected',cursor_json=CASE WHEN ? IS NULL OR CASE WHEN json_extract(mailbox_connections.cursor_json,'$.follow')=1 THEN 'follow' ELSE coalesce(json_extract(mailbox_connections.cursor_json,'$.mode'),'live') END=? THEN CASE WHEN mailbox_connections.status='disconnected' AND coalesce(json_extract(mailbox_connections.cursor_json,'$.mode'),'live')='live' THEN json_set(mailbox_connections.cursor_json,'$.away',1) ELSE mailbox_connections.cursor_json END ELSE excluded.cursor_json END,error_code=NULL,updated_at=excluded.updated_at,mutation_token=excluded.mutation_token,connected_by=excluded.connected_by
   WHERE mailbox_connections.project_id=excluded.project_id AND mailbox_connections.provider=excluded.provider AND mailbox_connections.address=excluded.address AND (? IS NULL OR mailbox_connections.credential_version=?)`)
   .bind(input.id,input.projectId,input.provider,primary,input.displayName,cipher,input.actorId,now,now,mutation,modeCursor(input.mode??'live',input.sentFolder,input.shared),input.projectId,input.projectId,input.actorId,input.authorityRevision??null,input.authorityRevision??null,input.mode??null,input.mode??null,input.expectedVersion??null,input.expectedVersion??null),
  env.DB.prepare('DELETE FROM mailbox_addresses WHERE mailbox_id=? AND project_id=? AND EXISTS(SELECT 1 FROM mailbox_connections WHERE id=? AND mutation_token=?)').bind(input.id,input.projectId,input.id,mutation),
  ...addresses.map(a=>env.DB.prepare(`INSERT INTO mailbox_addresses(address,mailbox_id,project_id,can_send,is_primary)
   SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM mailbox_connections WHERE id=? AND project_id=? AND status='connected' AND mutation_token=?)`)
   .bind(address(a.address),input.id,input.projectId,a.canSend?1:0,address(a.address)===primary?1:0,input.id,input.projectId,mutation)),
  env.DB.prepare(`INSERT INTO audit_events(id,project_id,at,category,action,outcome,actor_type,actor_id,source,target_type,target_id,detail_json)
   SELECT ?,?,?,'integration',?,'succeeded','user',?,'dashboard','mailbox',?,'{}' WHERE EXISTS(SELECT 1 FROM mailbox_connections WHERE id=? AND mutation_token=?)`)
   .bind(crypto.randomUUID(),input.projectId,now,input.expectedVersion===undefined?'mailbox.connected':'mailbox.reconnected',input.actorId,input.id,input.id,mutation),
 ]);if(!results[0].meta.changes)throw new HTTPException(409,{message:'Mailbox connection or authority changed'})}catch(error){if(/constraint|unique/i.test(String(error)))throw new HTTPException(409,{message:'Mailbox address already connected'});throw error}
}
export async function publicMailbox(env:Env,row:MailboxRow){
 const [aliases,signatures,waiting,delivery]=await Promise.all([
  env.DB.prepare('SELECT address,can_send,is_primary FROM mailbox_addresses WHERE mailbox_id=? ORDER BY is_primary DESC,address').bind(row.id).all(),
  env.DB.prepare('SELECT agent_id,text,html FROM mailbox_signatures WHERE mailbox_id=? ORDER BY agent_id').bind(row.id).all(),
  env.DB.prepare(`SELECT count(*) n FROM mailbox_message_attempts WHERE mailbox_id=? AND reason LIKE '{%' AND reason NOT LIKE '%"place"%'`).bind(row.id).first<{n:number}>(),
  // Forwarding and connected accounts share durable email delivery outcomes.
  // Show the latest reply's refusal/uncertainty even when incoming sync works.
  env.DB.prepare(`SELECT d.state,c.id ticket FROM messages m JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id
   LEFT JOIN email_message_options o ON o.project_id=m.project_id AND o.conversation_id=m.conversation_id AND o.local_id=m.local_id
   JOIN email_deliveries d ON d.project_id=m.project_id AND (d.id='message:'||m.id||':notification' OR substr(d.id,1,length('message:'||m.id||':notification:'))='message:'||m.id||':notification:')
   WHERE m.project_id=? AND coalesce(o.mailbox_id,c.mailbox_id)=?
   ORDER BY m.created_at DESC,CASE d.state WHEN 'uncertain' THEN 0 WHEN 'failed' THEN 1 ELSE 2 END,d.updated_at DESC LIMIT 1`)
   .bind(row.project_id,row.id).first<{state:string;ticket:string}>(),
 ])
 const mode=mailboxMode(row),cursor=row.cursor_json?JSON.parse(row.cursor_json):null
 // A mark for the next sync, not a position (sync.ts).
 if(cursor)delete cursor.away
 const reply=delivery&&`the last reply from this mailbox, on ticket ${ticketReference(delivery.ticket)}`
 const unsent=delivery?.state==='failed'?`The mail provider refused ${reply}, so the customer did not get it. Check the customer's address on the ticket and write again.`
  :delivery?.state==='uncertain'?`The mail provider did not confirm ${reply}, so it is unknown whether it was sent. HappyToHelp does not send it again. Look for it in ${row.provider==='forwarding'?'your email sender\'s log':'the sent mail of this mailbox'}, and write again only if it is not there.`:null
 return {mode,waiting:waiting?.n??0,id:row.id,provider:row.provider,address:row.address,display_name:row.display_name,sender_address:row.sender_address||row.address,status:row.status,last_sync_at:row.last_sync_at,error_code:row.error_code||unsent,error_ticket:!row.error_code&&unsent?delivery!.ticket:null,cursor:mode==='follow'?{sent:cursor.sent??null,shared:cursor.shared===1,left_out:cursor.left_out??0,answered:cursor.answered===1,reading:cursor.whole!==true||!!cursor.batch}:cursor,addresses:aliases.results.map((a:any)=>({...a,can_send:Boolean(a.can_send),is_primary:Boolean(a.is_primary)})),signatures:signatures.results}
}
