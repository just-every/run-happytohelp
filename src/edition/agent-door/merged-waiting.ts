import type {Actor,Env} from '../../platform/env'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import type {MergedWait} from '../../modules/conversation-actions/merged-wait'

const id=(description:string)=>({type:['string','null'],description})
export const mergedWaitingSchema={type:'object',description:'Only while a customer question waits that came with a merged ticket. It stands on that ticket, so needs_reply_message_id does not name it.',properties:{
 ticket_id:id('The merged ticket. Read it with happytohelp.conversations.read. Null when you may not open it.'),message_id:id('The first question there that nobody answered.'),
 since:{type:'integer',description:'When it was asked, in milliseconds.'},
 reply_here_reaches:{type:'boolean',description:'True: a public reply on this ticket answers it. False: the reply goes to somebody else. Undo the merge to answer, or ask a teammate to.'}},
 required:['ticket_id','message_id','since','reply_here_reaches'],additionalProperties:false}

/** What each listed ticket says about its merged question. The ids are only for those who may open the merged ticket. */
export async function mergedWaits(env:Env,actor:Actor,targets:string|null,rows:{id:string;merged_json?:string|null;waiting_since?:unknown}[]){
 const waits=rows.flatMap(row=>row.merged_json?[{row,wait:JSON.parse(row.merged_json) as MergedWait}]:[])
 if(!waits.length)return new Map<string,(evidence?:string|null)=>object>()
 const open=new Set((await env.DB.prepare(`SELECT c.id FROM json_each(?) held CROSS JOIN conversations c ON c.id=held.value WHERE c.project_id=? AND ${ticketScopeSql('?')} AND ${contactAvailableSql()}
  AND (? IS NULL OR 'projects/'||c.project_id||'/conversations/'||c.id IN (SELECT value FROM json_each(?)))`)
  .bind(JSON.stringify(waits.map(({wait})=>wait.ticket_id)),actor.projectId,actor.id,targets,targets).all<{id:string}>()).results.map(row=>row.id))
 return new Map(waits.map(({row,wait})=>[row.id,(evidence?:string|null)=>{
  const own=evidence?JSON.parse(evidence).continuous_wait_since as number|null:null,may=open.has(wait.ticket_id)
  return {reply_state:'unanswered',continuous_wait_since:Math.min(own??Infinity,wait.since),waiting_since:row.waiting_since??wait.since,
   merged_waiting:{ticket_id:may?wait.ticket_id:null,message_id:may?wait.message_id:null,since:wait.since,reply_here_reaches:!!wait.reached}}
 }]))
}
