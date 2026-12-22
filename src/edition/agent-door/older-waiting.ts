import type {Actor,Env} from '../../platform/env'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {olderOpenThereSql} from '../../modules/move-in/other-desk'

export const olderWaitingSchema={type:'object',properties:{count:{type:'integer'},oldest_at:{type:'integer'},meaning:{type:'string'}},required:['count','oldest_at','meaning'],additionalProperties:false,
 description:'Only with needs_reply, on its first page: how many more tickets are open in the desk the business still uses, whose customer wrote last there too long ago for this list.'}

/** Nobody is left out in silence: tickets open in the other desk for longer than the queue looks back are counted beside it. */
export async function olderWaitingSummary(env:Env,actor:Actor,since:string){
 const row=await env.DB.prepare(olderOpenThereSql(since,`${ticketScopeSql('?')} AND ${contactAvailableSql()}`)).bind(actor.projectId,actor.id).first<{count:number;oldest_at:number|null}>()
 return row?.count?{older_waiting:{...row,meaning:'The tickets of these customers are still open in the other desk, and they wrote last before the time this list looks back to. Tickets are often left open there. List them with {"moved_in":true}, where moved_in.last_turn is customer, and ask the owner whether they still need an answer.'}}:{}
}
