import {businessStoppedSql} from '../../platform/business-ask'
import type {Env} from '../../platform/env'
import {decryptToken,encryptToken} from '../integrations/secrets'
import {DeskError,type OutsideDesk,type Vendor} from './contract'
import {freshdeskDesk} from './freshdesk'
import {zendeskDesk} from './zendesk'
import {renewZendesk,type TokenGrant} from './zendesk-oauth'

export interface DeskRow {
 project_id:string;vendor:Vendor;account:string;client_id:string|null;scopes:string|null;state:'connected'|'reconnect'
 access_ciphertext:string;refresh_ciphertext:string|null;access_expires_at:number|null;refresh_expires_at:number|null;generation:number;refreshing_until:number|null
 author_id:string|null;author_name:string|null;hook_hash:string;hook_seen_at:number|null;named_json:string
 reviewer_json:string|null
 next_look_at:number;looked_at:number|null;look_error:string|null;open_total:number|null;before_json:string|null;since_json:string|null;measured_at:number|null
 connected_by:string;connected_at:number;updated_at:number
 /** The generation the desk was connected with, while the Business is still to hear of that connection. */
 untold_generation:number|null
}
/** `erased`: only the number is left, so that the ticket of an erased person is not read again. */
export type TicketState='waiting'|'answered'|'finished'|'erased'
export interface TicketRow {
 id:string;project_id:string;number:string;url:string;subject:string;customer_name:string|null;customer_hash:string|null;state:TicketState;stamp:string
 last_public_id:string|null;excerpt:string;waiting_since:number|null;quiet_at:number|null;earlier_json:string;told_id:string|null;opened_at:number;seen_at:number
 /** The message a customer waits with, and when HappyToHelp learnt of it. Only the store writes them (migration 381). No time: it was there before. */
 heard_id:string|null;heard_at:number|null
}
export type WriteState='sending'|'unconfirmed'|'done'|'changed'|'refused'|'failed'
export interface WriteRow {
 id:string;project_id:string;ticket_id:string;number:string;kind:'note'|'answer';base_id:string;content:string|null;body:string|null;rests_on:string;state:WriteState
 remote_id:string|null;outcome:string|null;sent_text:string|null;created_at:number;settled_at:number|null;outcome_at:number|null
}
export const vendorName:Record<Vendor,string>={zendesk:'Zendesk',freshdesk:'Freshdesk'}
export const deskRow=(env:Env,projectId:string)=>env.DB.prepare('SELECT * FROM outside_desks WHERE project_id=?').bind(projectId).first<DeskRow>()
/** The connection a row was read from. Whoever asked the desk in between writes only while that very connection is still there: a
 * workspace has one row, and another account can have taken its place. */
export const sameDesk=(row:DeskRow)=>({sql:'project_id=? AND vendor=? AND account=? AND connected_at=?',params:[row.project_id,row.vendor,row.account,row.connected_at]})
export interface RuleRow {id:string;content:string;source:'owner'|'correction'}
/** The desk, one ticket in it by our id or by its number there, and the rules, in one call to the database. Of the ticket of an erased
 * person only the number is left, and whoever asks has to leave it alone. */
export async function deskAndTicket(env:Env,projectId:string,by:'id'|'number',value:string){
 const [desk,ticket,rules]=await env.DB.batch([env.DB.prepare('SELECT * FROM outside_desks WHERE project_id=?').bind(projectId),env.DB.prepare(`SELECT * FROM outside_tickets WHERE project_id=? AND ${by}=?`).bind(projectId,value),
  env.DB.prepare('SELECT id,content,source FROM outside_rules WHERE project_id=? ORDER BY created_at,id').bind(projectId)])
 return {desk:desk!.results[0] as DeskRow|undefined,ticket:ticket!.results[0] as TicketRow|undefined,rules:rules!.results as unknown as RuleRow[]}
}

export async function sealedGrant(env:Env,projectId:string,grant:TokenGrant,now:number){
 const until=(seconds:number|undefined,otherwise:number)=>now+1000*(seconds&&seconds>0?seconds:otherwise)
 return {access:await encryptToken(env,projectId,grant.access_token),refresh:grant.refresh_token?await encryptToken(env,projectId,grant.refresh_token):null,
  accessUntil:until(grant.expires_in,1800),refreshUntil:grant.refresh_token?until(grant.refresh_token_expires_in,2592000):null}
}
const early=12*3600000
/** Zendesk's key lives two days and each renewal ends the one before it. One caller renews, early; the others go on with the key
 * that still works. A renewal the desk refuses asks the owner to connect again. Until the old key ends by the clock it is tried once
 * more, because it may still work; `lease` then names this caller's own renewal, so that a refusal of that key counts at once.
 * A caller changes only the row that still holds the key it read. `generation` starts at 1 again with every desk, so it cannot tell. */
async function renewed(env:Env,row:DeskRow):Promise<DeskRow&{lease?:number}>{
 const now=Date.now(),valid=row.access_expires_at===null||row.access_expires_at>now+60000
 if(row.access_expires_at===null||row.access_expires_at>now+early)return row
 if(!row.refresh_ciphertext||(row.refresh_expires_at??0)<=now){if(valid)return row;return keyRefused(env,row)}
 const lease=await env.DB.prepare('UPDATE outside_desks SET refreshing_until=? WHERE project_id=? AND access_ciphertext=? AND coalesce(refreshing_until,0)<?').bind(now+60000,row.project_id,row.access_ciphertext,now).run()
 if(!lease.meta.changes){if(valid)return row;throw new DeskError('desk_busy',undefined,60)}
 let grant:TokenGrant
 try{grant=await renewZendesk(row.account,row.client_id!,await decryptToken(env,row.project_id,row.refresh_ciphertext))}
 catch(error){
  if(!(error instanceof DeskError))throw error
  if(error.code==='desk_reconnect')return valid?{...row,lease:now+60000}:keyRefused(env,row,now+60000)
  if(valid)return row
  throw error
 }
 const sealed=await sealedGrant(env,row.project_id,grant,now)
 return (await env.DB.prepare(`UPDATE outside_desks SET access_ciphertext=?,refresh_ciphertext=coalesce(?,refresh_ciphertext),access_expires_at=?,refresh_expires_at=coalesce(?,refresh_expires_at),
  state='connected',generation=generation+1,refreshing_until=NULL,updated_at=? WHERE project_id=? AND access_ciphertext=? RETURNING *`)
  .bind(sealed.access,sealed.refresh,sealed.accessUntil,sealed.refreshUntil,now,row.project_id,row.access_ciphertext).first<DeskRow>())??(()=>{throw new DeskError('desk_reconnect')})()
}
/** The desk no longer takes the key. Nothing is looked at or sent until the owner connects again. While somebody else renews the key
 * the old one is refused as well, and a moment later there is a new one. `lease`: this caller's own renewal. */
async function keyRefused(env:Env,row:DeskRow,lease=0):Promise<never>{
 const {meta}=await env.DB.prepare("UPDATE outside_desks SET state='reconnect',updated_at=?1 WHERE project_id=?2 AND access_ciphertext=?3 AND (coalesce(refreshing_until,0)<=?1 OR refreshing_until=?4)").bind(Date.now(),row.project_id,row.access_ciphertext,lease).run()
 throw meta.changes?new DeskError('desk_reconnect'):new DeskError('desk_busy',undefined,60)
}

export const vendorDesk=(vendor:Vendor,account:string,key:string):OutsideDesk=>vendor==='zendesk'?zendeskDesk(account,key):freshdeskDesk(account,key)
/** The connected desk, ready to ask. An answer that the key no longer works marks it for the owner. */
export async function openDesk(env:Env,row:DeskRow):Promise<OutsideDesk&{generation:number}>{
 if(row.state!=='connected')throw new DeskError('desk_reconnect')
 const current=await renewed(env,row),desk=vendorDesk(current.vendor,current.account,await decryptToken(env,current.project_id,current.access_ciphertext))
 const watched=<A extends unknown[],R>(ask:(...args:A)=>Promise<R>)=>async(...args:A)=>{
  try{return await ask(...args)}catch(error){if(error instanceof DeskError&&error.code==='desk_reconnect')return keyRefused(env,current,current.lease);throw error}
 }
 return {generation:current.generation,conditional:desk.conditional,many:desk.many,dear:desk.dear,spent:desk.spent,left:desk.left,search:watched(desk.search),waiting:watched(desk.waiting),changed:watched(desk.changed),now:watched(desk.now),read:watched(desk.read),earlier:watched(desk.earlier),write:watched(desk.write),setStatus:watched(desk.setStatus),remove:desk.remove&&watched(desk.remove),find:watched(desk.find),
  customerHistory:desk.customerHistory&&watched(desk.customerHistory),self:watched(desk.self),people:watched(desk.people),reviewers:desk.reviewers&&watched(desk.reviewers),firstAnswers:watched(desk.firstAnswers)}
}

/** Paused agents and a stopped Business end every look and every write, here as everywhere else. */
export const runningSql=`NOT EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND (local_paused<>0 OR json_extract(envelope,'$.paused') IS 1))
 AND NOT ${businessStoppedSql}`
/** A workspace that is deleted or suspended does nothing either. */
export const activeSql=(project:string)=>`${runningSql} AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=${project}
 AND (json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL OR json_extract(ps.settings_json,'$.suspended_at') IS NOT NULL))`
