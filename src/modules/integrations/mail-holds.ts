import {rerMailHeld,rerMailHoldOpen,openRerMailHolds,endRerMailHolds} from './rer-mail-hold'
import {providerMailHeld,openProviderHolds,endProviderHold,heldByProvider} from './provider-mail-hold'
import type {AuditEvent} from '../audit/record'
import type {Env} from '../../platform/env'

/** Both reasons for which an answer's mail waits to be sent again: the managed mail key is being replaced
 * (rer-mail-hold.ts), or the installation's own provider refused it for now (provider-mail-hold.ts). */
export const mailHeld=(error:string|null|undefined)=>error===rerMailHeld||error===providerMailHeld
export const mailHeldSql=(error:string)=>`${error} IN ('${rerMailHeld}','${providerMailHeld}')`
/** A notification of the message named by the SQL expression `message` waits to be sent again. */
export const mailHoldOpen=(message:string)=>`(${rerMailHoldOpen(message)} OR EXISTS(SELECT 1 FROM email_deliveries own WHERE own.id>='message:'||${message}||':notification' AND own.id<'message:'||${message}||':notification;' AND own.state='sending' AND own.error='${providerMailHeld}'))`

/** Ends the holds of one notification that may no longer be sent, and reports whether replay may send one now. */
export async function openMailHolds(env:Env,deliveryId:string){
 const managed=await openRerMailHolds(env,deliveryId)
 return await openProviderHolds(env,deliveryId)||managed
}
export async function endMailHolds(env:Env,deliveryId:string,reason:string,event:Pick<AuditEvent,'action'|'outcome'|'detail'>){
 await endRerMailHolds(env,deliveryId,reason,event)
 for(const row of await heldByProvider(env,deliveryId))await endProviderHold(env,row,reason,event)
}
