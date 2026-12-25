import type {Env,Actor} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {UNKNOWN} from '../../vendor/agent-base/modules/agent-door/interrupted'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {mayRead,ownerNote} from './owner-answers'
import {leftAlone} from './no-more-mail'

// An answer of the owner's that the manager still has to act on. Once it has told the customer "I have asked", the ticket
// is answered and leaves needs_reply, so that queue names these tickets beside its rows.

/** Only the newest requests are read, so what a poll costs does not grow with the workspace's years. */
const newest=500
const heldFor=30*24*3600000,listed=20
const ms=(column:string)=>`CAST((julianday(${column})-2440587.5)*86400000 AS INTEGER)`

export const ownerAnswersSchema={type:'object',properties:{meaning:{type:'string'},tickets:{type:'array',items:{type:'object',properties:{
 id:{type:'string'},subject:{type:'string'},answer:{type:'string',enum:['no','yes_not_sent','yes_unknown']},answered_at:{type:'string'},owner_note:{type:'string',description:'Why he said no. For you, never for a customer.'}},required:['id','subject','answer','answered_at'],additionalProperties:false}}},
 required:['meaning','tickets'],additionalProperties:false,
 description:'Only with needs_reply, on its first page: tickets where the owner said no to an ask_owner reply, or said yes to words that were not sent or may not have been, and the customer has had no reply since. These need you although the queue may not list them.'}

/** Tickets the owner has answered and nobody has acted on. A yes that was sent needs nothing, and neither does a customer who wants no
 * more mail. */
export async function ownerAnswerSummary(env:Env,ctx:ToolContext,actor:Actor){
 if(ctx.clientId?.startsWith('edition:'))return {}
 const rows=(await env.DB.prepare(`WITH answered AS (SELECT ask.saved,ask.state,ask.result,json_extract(ask.result,'$.code') code,json_extract(ask.saved,'$.args.id') ticket,
   (SELECT json_extract(e.event,'$.at') FROM agent_door_events e WHERE e.uri=?||ask.id ORDER BY e.sequence DESC LIMIT 1) answered_at
  FROM (SELECT * FROM agent_door_approvals ORDER BY rowid DESC LIMIT ${newest}) ask
  WHERE ask.state IN ('rejected','refused') AND json_extract(ask.saved,'$.tool')=? AND json_type(ask.saved,'$.args.ask_owner') IS NOT NULL
   AND json_extract(ask.saved,'$.tombstone') IS NULL AND coalesce(json_extract(ask.result,'$.code'),'')<>'reply_already_sent')
  SELECT c.id,c.subject,answered.saved,answered.state,answered.result,answered.code,answered.answered_at FROM answered CROSS JOIN conversations c ON c.id=answered.ticket
  WHERE c.project_id=? AND ${ticketScopeSql('?')} AND ${contactAvailableSql()} AND answered.answered_at>?
   AND NOT (c.resolved_at IS NOT NULL AND c.resolved_at>=${ms('answered.answered_at')})
   AND NOT (c.resolved_at IS NOT NULL AND EXISTS(SELECT 1 FROM h2h_agent_operations op WHERE op.project_id=c.project_id AND op.target_type='conversation' AND op.target_id=c.id
     AND op.tool IN ('happytohelp.conversations.status','happytohelp.conversations.note') AND op.at>=${ms('answered.answered_at')}))
   AND NOT EXISTS(SELECT 1 FROM messages m WHERE m.project_id=c.project_id AND m.conversation_id IN (SELECT c.id UNION ALL
     SELECT f.conversation_id FROM ticket_followups f WHERE f.project_id=c.project_id AND f.original_id=c.id)
    AND m.actor_role IN ('owner','admin','operator') AND m.erased_at IS NULL AND m.created_at>=${ms('answered.answered_at')})
  ORDER BY answered.answered_at DESC`)
  .bind(ctx.origin+'/agents/approvals/',REPLY_TOOL,actor.projectId,actor.id,new Date(ctx.now()-heldFor).toISOString())
  .all<{id:string;subject:string|null;saved:string;state:string;result:string|null;code:string|null;answered_at:string}>()).results
 const tickets:{id:string;subject:string;answer:'no'|'yes_not_sent'|'yes_unknown';answered_at:string;owner_note?:string}[]=[]
 for(const row of rows){
  if(tickets.length===listed)break
  if(tickets.some(ticket=>ticket.id===row.id)||!await mayRead(env,ctx,JSON.parse(row.saved) as SavedApproval)||await leftAlone(env,row.id))continue
  const note=row.state==='rejected'&&row.result?ownerNote(JSON.parse(row.result)):undefined
  tickets.push({id:row.id,subject:row.subject??'',answer:row.state==='rejected'?'no':row.code===UNKNOWN?'yes_unknown':'yes_not_sent',answered_at:row.answered_at,...(note?{owner_note:note}:{})})
 }
 return tickets.length?{owner_answers:{meaning:'The owner has answered what you asked, and these customers have had no reply since. Read each ticket with happytohelp.conversations.read: ticket.asked_owner says what he answered and what to do next. A ticket leaves this list when you reply to the customer or solve it. One that was solved before he answered leaves it when you set it to solved again or add a private note.',tickets}}:{}
}
