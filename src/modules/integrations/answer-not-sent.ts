import type {Env} from '../../platform/env'
import {ticketReference} from '../tickets/reference'

/** The mail that tells one person which answers did not leave: one an hour at most, and it names every answer that was
 * not told yet. Until the hour is over the notices wait, so none is lost behind an earlier one. When the provider
 * refuses this mail too, as it does while it still takes nothing, they wait for the next hour. */
const hourMs=3_600_000,tellMs=3*24*hourMs,shown=20
const mails=(project:string,user:string)=>`'answer-not-sent:'||${project}||':'||${user}||`
/** Whether a waiting row of notification_inbox is such a notice whose hour is not over. */
export const notSentWaitsSql=(now:string)=>`(kind='answer_not_sent' AND EXISTS(SELECT 1 FROM email_deliveries told WHERE told.id>=${mails('notification_inbox.project_id','notification_inbox.user_id')}':'
 AND told.id<${mails('notification_inbox.project_id','notification_inbox.user_id')}';' AND told.created_at>${now}-${hourMs}))`
export const notSentMailId=(row:{project_id:string;user_id:string},now:number)=>`answer-not-sent:${row.project_id}:${row.user_id}:${now}`
/** After a refusal: told later, for three days. */
export function tellNotSentLater(env:Env,ids:string[],now:number){
 return env.DB.prepare("UPDATE notification_inbox SET state=CASE WHEN created_at>?-? THEN 'pending' ELSE 'failed' END WHERE id IN (SELECT value FROM json_each(?)) AND state='uncertain'").bind(now,tellMs,JSON.stringify(ids)).run()
}

/** `tickets` holds the ticket of each answer, oldest first. */
export function notSentText(tickets:string[],link:(ticket:string)=>string){
 const each=[...new Set(tickets)],count=(ticket:string)=>tickets.filter(id=>id===ticket).length
 const many=tickets.length>1,said=`The mail provider did not take ${many?tickets.length+' answers':'an answer'}`
 if(each.length===1){
  const url=link(each[0])
  return {subject:`Support ticket ${ticketReference(each[0])}`,text:`${said} in this ticket, so the customer may not have ${many?'them':'it'}.${url?'\n\nOpen ticket: '+url:''}`}
 }
 const lines=each.slice(0,shown).map(ticket=>`${ticketReference(ticket)}${count(ticket)>1?` (${count(ticket)} answers)`:''}${link(ticket)?': '+link(ticket):''}`)
 return {subject:`${tickets.length} answers were not sent`,text:`${said}, so the customers may not have them.\n\n${lines.join('\n')}${each.length>shown?`\nAnd ${each.length-shown} more tickets, which your notifications in HappyToHelp name.`:''}`}
}
