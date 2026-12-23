import {holdMs,rerMailHeld,rerMailHoldOpen,openRerMailHolds,endRerMailHolds} from './rer-mail-hold'
import {providerMailHeld,tryAgainMs,openProviderHolds,endProviderHold,heldByProvider} from './provider-mail-hold'
import type {AuditEvent} from '../audit/record'
import type {Env} from '../../platform/env'

/** Both reasons for which an answer's mail waits to be sent again: the managed mail key is being replaced
 * (rer-mail-hold.ts), or the installation's own provider refused it for now (provider-mail-hold.ts). */
export const mailHeld=(error:string|null|undefined)=>error===rerMailHeld||error===providerMailHeld
export const mailHeldSql=(error:string)=>`${error} IN ('${rerMailHeld}','${providerMailHeld}')`
/** A notification of the message named by the SQL expression `message` waits to be sent again. */
export const mailHoldOpen=(message:string)=>`(${rerMailHoldOpen(message)} OR EXISTS(SELECT 1 FROM email_deliveries own WHERE own.id>='message:'||${message}||':notification' AND own.id<'message:'||${message}||':notification;' AND own.state='sending' AND own.error='${providerMailHeld}'))`

const triedUntil=(mail:string)=>`CASE ${mail}.error WHEN '${providerMailHeld}' THEN ${mail}.created_at+${tryAgainMs} WHEN '${rerMailHeld}' THEN ${mail}.updated_at+${holdMs} END`
/** Whether the mail of an answer left: `waiting` while a copy may still go out, with the time until which it is tried
 * again and how many copies left already, `not_sent` when none left and none will, `unknown` when the provider may
 * have taken it. Null when it left, and for an answer that made no mail. */
export const answerMailSql=(message:string)=>`(SELECT CASE WHEN count(*) FILTER(WHERE copy.state='sending')>0 THEN json_object('state','waiting','tried_until',max(CASE WHEN copy.state='sending' THEN ${triedUntil('copy')} END),'copies_left',count(*) FILTER(WHERE copy.state='sent'))
  WHEN count(*) FILTER(WHERE copy.state='sent')=0 AND count(*)>0 THEN json_object('state',CASE WHEN count(*) FILTER(WHERE copy.state='uncertain')>0 THEN 'unknown' ELSE 'not_sent' END) END
 FROM email_deliveries copy WHERE copy.id>='message:'||${message}||':notification' AND copy.id<'message:'||${message}||':notification;')`
/** How many answers of this workspace still wait to be mailed, and until when at the latest. */
export async function waitingAnswers(env:Env,project:string){
 const {answers,until}=(await env.DB.prepare(`SELECT count(DISTINCT m.id) answers,max(${triedUntil('held')}) until FROM email_deliveries held
  CROSS JOIN messages m ON m.id=substr(held.id,9,instr(held.id,':notification')-9) AND m.project_id=held.project_id AND m.actor_role NOT IN ('contact','system')
  WHERE held.state='sending' AND held.project_id=? AND +held.id GLOB 'message:*:notification*'`).bind(project).first<{answers:number;until:number|null}>())!
 return answers?{answers,tried_until:until===null?null:new Date(until).toISOString()}:undefined
}

/** Ends the holds of one notification that may no longer be sent, and reports whether replay may send one now. */
export async function openMailHolds(env:Env,deliveryId:string){
 const managed=await openRerMailHolds(env,deliveryId)
 return await openProviderHolds(env,deliveryId)||managed
}
export async function endMailHolds(env:Env,deliveryId:string,reason:string,event:Pick<AuditEvent,'action'|'outcome'|'detail'>){
 await endRerMailHolds(env,deliveryId,reason,event)
 for(const row of await heldByProvider(env,deliveryId))await endProviderHold(env,row,reason,event)
}
