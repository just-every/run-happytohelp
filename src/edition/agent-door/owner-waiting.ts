import type {Env,Actor} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {UNKNOWN} from '../../vendor/agent-base/modules/agent-door/interrupted'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {doNotWriteMarkSql} from '../../modules/customers/do-not-write'
import {mayRead,ownerNote} from './owner-answers'
import {humanTurn} from './requester'
import {approvedMailJoin,approvedMailSql,mailClaimsSql,nextAfterMail,ownerAnswerMail,type MailEvidence} from './owner-answer-mail'

// An answer of the owner's that the manager still has to act on. Once it has told the customer "I have asked", the ticket
// is answered and leaves needs_reply, so that queue names these tickets beside its rows.

/** Only the newest requests are read, so what a poll costs does not grow with the workspace's years. */
const newest=500
const heldFor=30*24*3600000,listed=20
const ms=(column:string)=>`CAST((julianday(${column})-2440587.5)*86400000 AS INTEGER)`

export const ownerAnswersSchema={type:'object',properties:{meaning:{type:'string'},tickets:{type:'array',items:{type:'object',properties:{
 id:{type:'string'},subject:{type:'string'},answer:{type:'string',enum:['no','yes_not_sent','yes_unknown']},answered_at:{type:'string'},mail:{type:'object',description:'Only for a reply that he approved and that was carried out: the same as mail under ticket.asked_owner.',properties:{state:{type:'string',enum:['failed','partial','unknown']}},required:['state']},next:{type:'string',description:'With mail: what became of it and what to do. The same as under ticket.asked_owner.'},owner_note:{type:'string',description:'Why he said no. For you, never for a customer.'}},required:['id','subject','answer','answered_at'],additionalProperties:false}}},
 required:['meaning','tickets'],additionalProperties:false,
 description:'Only with needs_reply, on its first page: tickets where the owner said no to an ask_owner reply, or said yes to words whose mail failed, was accepted only for some or is unconfirmed, or that were not sent, and the customer has had no other reply since. These need you although the queue may not list them.'}

/** Mail that needs nobody is left out before its evidence is read: every approved recipient has an accepted copy, or none was addressed.
 * `ownerAnswerMail` judges the rest. */
const recipients="json_array_length(ask.saved,'$.summary.recipients')"
const settledSql=`(coalesce(s.state,'sent')='sent' AND m.id IS NOT NULL AND json_type(ask.saved,'$.summary.recipients')='array'
 AND (${recipients}=0 OR (SELECT count(*)=${recipients} AND min(d.state='sent') ${mailClaimsSql})))`
const listedStates=['failed','partial','unknown']

// leftAlone for the whole poll, including marks on another contact with the same address.
const leftAloneSql=`EXISTS(WITH customer AS MATERIALIZED (SELECT ${doNotWriteMarkSql('ct')} mark
 FROM contacts ct WHERE ct.project_id=c.project_id AND ct.id=c.contact_id)
 SELECT 1 FROM customer WHERE mark IS NOT NULL AND NOT EXISTS(SELECT 1 FROM messages m
  WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.actor_role='contact' AND m.erased_at IS NULL AND ${humanTurn}
  AND m.id IS NOT json_extract(mark,'$.message_id') AND m.created_at>=coalesce(json_extract(mark,'$.asked_at'),
   (SELECT created_at FROM messages WHERE project_id=c.project_id AND id=json_extract(mark,'$.message_id')),json_extract(mark,'$.at'))))`

/** The decision event belongs to this origin. Execution can finish after another reply, so count from
 * the owner's mark and exclude only the message his yes put on the ticket. */
export async function ownerAnswerSummary(env:Env,ctx:ToolContext,actor:Actor){
 if(ctx.clientId?.startsWith('edition:'))return {}
 const rows=(await env.DB.prepare(`WITH answered AS MATERIALIZED (SELECT ask.id,ask.state,json_extract(ask.saved,'$.args.id') ticket,
   CASE WHEN ask.state='executed' THEN json_extract(ask.result,'$.result.message.id') END message_id,
   CASE WHEN ask.state='executed' THEN json_extract(ask.result,'$.result.scheduled.id') END schedule_id,
   (SELECT CASE WHEN ask.state='executed' THEN json_extract(ask.approvals,'$[#-1].at') ELSE json_extract(e.event,'$.at') END
    FROM agent_door_events e WHERE e.uri=?||ask.id AND (ask.state<>'executed' OR json_extract(e.event,'$.state')='executed')
    ORDER BY e.sequence DESC LIMIT 1) answered_at
  FROM (SELECT * FROM agent_door_approvals ORDER BY rowid DESC LIMIT ${newest}) ask
  WHERE ask.state IN ('rejected','refused','executed') AND json_extract(ask.saved,'$.tool')=? AND json_type(ask.saved,'$.args.ask_owner') IS NOT NULL
   AND json_extract(ask.saved,'$.tombstone') IS NULL AND coalesce(json_extract(ask.result,'$.code'),'')<>'reply_already_sent'),
  open AS MATERIALIZED (SELECT c.id ticket,answered.id ask_id,answered.message_id,answered.schedule_id,answered.answered_at
  FROM answered CROSS JOIN conversations c ON c.id=answered.ticket CROSS JOIN agent_door_approvals ask ON ask.id=answered.id
  ${approvedMailJoin('answered.message_id','answered.schedule_id')}
  WHERE c.project_id=? AND ${ticketScopeSql('?')} AND ${contactAvailableSql()} AND max(answered.answered_at,coalesce(strftime('%Y-%m-%dT%H:%M:%fZ',s.updated_at/1000.0,'unixepoch'),''))>?
   AND (answered.state<>'executed' OR (m.id IS NOT NULL OR s.message_id IS NULL AND s.state IN ('failed','uncertain')) AND NOT ${settledSql})
   AND NOT EXISTS(SELECT 1 FROM conversations child WHERE child.id=m.conversation_id AND child.id<>c.id AND child.resolved_at IS NOT NULL)
   AND NOT (c.resolved_at IS NOT NULL AND c.resolved_at>=${ms('answered.answered_at')})
   AND NOT (c.resolved_at IS NOT NULL AND EXISTS(SELECT 1 FROM h2h_agent_operations op WHERE op.project_id=c.project_id AND op.target_type='conversation' AND op.target_id=c.id
     AND op.tool IN ('happytohelp.conversations.status','happytohelp.conversations.note') AND op.at>=${ms('answered.answered_at')}))
   AND NOT EXISTS(SELECT 1 FROM messages later WHERE later.project_id=c.project_id AND later.conversation_id IN (SELECT c.id UNION ALL
     SELECT f.conversation_id FROM ticket_followups f WHERE f.project_id=c.project_id AND f.original_id=c.id)
    AND later.actor_role IN ('owner','admin','operator') AND later.erased_at IS NULL AND later.id IS NOT m.id
    AND CASE WHEN later.conversation_id=m.conversation_id THEN later.revision>m.revision ELSE later.created_at>=${ms('answered.answered_at')} END)
   AND NOT ${leftAloneSql})
  SELECT c.id,c.subject,ask.saved,ask.state,CASE WHEN ask.state='rejected' THEN ask.result END result,json_extract(ask.result,'$.code') code,open.answered_at,
   ${approvedMailSql}
  FROM open CROSS JOIN conversations c ON c.id=open.ticket CROSS JOIN agent_door_approvals ask ON ask.id=open.ask_id
  ${approvedMailJoin('open.message_id','open.schedule_id')}
  ORDER BY open.answered_at DESC`)
  .bind(ctx.origin+'/agents/approvals/',REPLY_TOOL,actor.id,actor.projectId,actor.id,new Date(ctx.now()-heldFor).toISOString(),actor.id)
  .all<{id:string;subject:string|null;saved:string;state:string;result:string|null;code:string|null;answered_at:string}&MailEvidence>()).results
 const tickets:{id:string;subject:string;answer:string;answered_at:string;mail?:object;next?:string;owner_note?:string}[]=[]
 // For a different sponsor, mayRead checks the caller's Business membership. Reuse that decision
 // only within this poll for the same sponsor and approvers. Tombstones were excluded above.
 const readable=new Map<string,boolean>()
 for(const row of rows){
  if(tickets.length===listed)break
  if(tickets.some(ticket=>ticket.id===row.id))continue
  const saved=JSON.parse(row.saved) as SavedApproval,said=row.state==='executed'?ownerAnswerMail(saved,row):null
  if(said&&!listedStates.includes(said.mail.state))continue
  const audience=JSON.stringify([saved.principal.person.id,saved.approvers])
  if(!readable.has(audience))readable.set(audience,await mayRead(env,ctx,saved))
  if(!readable.get(audience))continue
  const note=row.state==='rejected'&&row.result?ownerNote(JSON.parse(row.result)):undefined
  tickets.push({id:row.id,subject:row.subject??'',answer:said?.answer??(row.state==='rejected'?'no':row.code===UNKNOWN?'yes_unknown':'yes_not_sent'),answered_at:row.answered_at,...(said?{mail:said.mail,next:nextAfterMail(said)}:{}),...(note?{owner_note:note}:{})})
 }
 return tickets.length?{owner_answers:{meaning:'Review these owner answers. For what to do, read each ticket with happytohelp.conversations.read: ticket.asked_owner says it. An entry with mail is a reply that he approved and that is on the ticket or was due to be sent, but not every copy of its email is known to be accepted: failed, only partly accepted, or unknown. mail shows the copy for the requester and those for everybody else, and next says what to do. The provider accepting a copy does not prove that anybody received it. Never send such a reply again, and do not write to the customer only to clear this list. A ticket leaves the list when the customer gets another reply or it is solved. One that was solved before he answered leaves it when you set it to solved again or add a private note.',tickets}}:{}
}
