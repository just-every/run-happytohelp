import type {Actor,Env} from '../../platform/env'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {OLDER_NAMED,olderOpenThereSql} from '../../modules/move-in/other-desk'

const ticket={type:'object',properties:{id:{type:'string',description:'The ticket here, for conversations.read.'},source:{type:'string'},source_ticket_id:{type:'string',description:'Its number in the other desk.'},waiting_since:{type:'integer',description:'When the customer wrote last, in milliseconds.'}},required:['id','source','source_ticket_id','waiting_since'],additionalProperties:false}
export const olderWaitingSchema={type:'object',properties:{count:{type:'integer'},oldest_at:{type:'integer'},tickets:{type:'array',maxItems:OLDER_NAMED,items:ticket},more:{type:'integer',description:'How many of count are not named in tickets.'},meaning:{type:'string'}},required:['count','oldest_at','tickets','more','meaning'],additionalProperties:false,
 description:`Only with needs_reply, on its first page: the tickets that are open in the desk the business still uses, whose customer wrote last there too long ago for this list. The ${OLDER_NAMED} that wait longest are named, and more counts the rest. Only tickets you may read.`}

/** Nobody is left out in silence: tickets open in the other desk for longer than the queue looks back are named beside it. */
export async function olderWaitingSummary(env:Env,actor:Actor,since:string){
 const row=await env.DB.prepare(olderOpenThereSql(since,`${ticketScopeSql('?')} AND ${contactAvailableSql()}`)).bind(actor.projectId,actor.id).first<{count:number;oldest_at:number|null;tickets:string}>()
 if(!row?.count)return {}
 const tickets=(JSON.parse(row.tickets) as {id:string;waiting_since:number}[]).sort((a,b)=>a.waiting_since-b.waiting_since||(a.id<b.id?-1:1)),more=row.count-tickets.length
 return {older_waiting:{count:row.count,oldest_at:row.oldest_at,tickets,more,meaning:'The tickets of these customers are still open in the other desk, and they wrote last before the time this list looks back to. Tickets are often left open there. Read each one by its id and ask the owner whether they still need an answer.'+(more?' Not all are named here: list the rest with {"moved_in":true}, where moved_in.last_turn is customer.':'')}}
}
