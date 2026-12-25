import type {Env} from '../../../platform/env'
import {REPLY_TOOL,START_TOOL} from '../../../platform/agent-message-tools'
import type {SavedApproval} from '../../../vendor/agent-base/modules/agent-door/approvals'
import type {CallResult} from '../../../vendor/agent-base/modules/agent-door/types'
import {retire} from '../../../vendor/agent-base/modules/agent-door/retired-refs'
import type {DeskThread} from '../../../modules/outside-desk/contract'
import {saidAfter} from '../../../modules/outside-desk/thread'
import {ANSWER_TOOL} from '../outside-desk-names'
import type {Correction} from './known'
import {refusedWords} from './words'

/** Only the newest requests are read, so what a call costs does not grow with the workspace's years. */
const newest=500
const ms=(column:string)=>`CAST((julianday(${column})-2440587.5)*86400000 AS INTEGER)`
/** Written by a person of the company, not by an agent. */
export const byPerson=(m:string)=>`${m}.actor_role IN ('owner','admin','operator') AND ${m}.erased_at IS NULL AND NOT EXISTS(SELECT 1 FROM message_authorship written WHERE written.message_id=${m}.id AND written.project_id=${m}.project_id AND written.source_kind='business-agent')`

interface Row {id:string;saved:string;result:string|null;at:string|null;role:string|null;contact:string|null;people:string;number:string|null;customer:string|null;sent:string|null}
/** Every no with a reason, and every no after which a person wrote the answer themselves. Only a person's own no or message counts, so
 * nothing a customer writes can make one. */
export async function refusedAnswers(env:Env,projectId:string,origin:string):Promise<Correction[]>{
 const {results}=await env.DB.prepare(`SELECT no.*,(SELECT role FROM memberships WHERE project_id=?1 AND user_id=no.person) role,here.contact_id contact,
   (SELECT json_group_array(ct.id) FROM contacts ct,json_each(no.saved,'$.args.people') named WHERE ct.project_id=?1 AND (ct.id=named.value OR lower(ct.email)=lower(trim(named.value)))) people,desk.number,desk.customer_hash customer,
   (SELECT CASE WHEN ${byPerson('m')} THEN m.content END FROM messages m WHERE m.project_id=?1 AND m.conversation_id=here.id AND m.actor_role IN ('owner','admin','operator') AND m.created_at>=${ms('no.at')} ORDER BY m.revision LIMIT 1) sent
  FROM (SELECT ask.id,ask.saved,ask.result,json_extract(ask.saved,'$.args.id') target,
    (SELECT json_extract(e.event,'$.at') FROM agent_door_events e WHERE e.uri=?2||ask.id ORDER BY e.sequence DESC LIMIT 1) at,
    (SELECT json_extract(e.event,'$.actor.person.id') FROM agent_door_events e WHERE e.uri=?2||ask.id ORDER BY e.sequence DESC LIMIT 1) person
   FROM (SELECT * FROM agent_door_approvals ORDER BY rowid DESC LIMIT ${newest}) ask
   WHERE ask.state='rejected' AND json_extract(ask.saved,'$.tombstone') IS NULL AND json_extract(ask.saved,'$.tool') IN (?3,?4,?5)) no
  LEFT JOIN conversations here ON here.id=no.target AND here.project_id=?1 LEFT JOIN outside_tickets desk ON desk.id=no.target AND desk.project_id=?1 AND desk.state<>'erased'`)
  .bind(projectId,origin+'/agents/approvals/',REPLY_TOOL,START_TOOL,ANSWER_TOOL).all<Row>()
 return results.flatMap(row=>{
  const saved=JSON.parse(row.saved) as SavedApproval,fields=(row.result?JSON.parse(row.result) as CallResult:null)?.fields??{},{args}=saved
  const note=typeof fields.owner_note==='string'?fields.owner_note:null,sent=typeof fields.sent_instead==='string'?fields.sent_instead:row.sent,wrote=String(args.content??'')
  if(!note&&!sent||!row.at||!wrote.trim())return []
  const desk=saved.tool===ANSWER_TOOL,ticket=saved.tool===START_TOOL?null:String(args.id)
  return [{id:row.id,at:Date.parse(row.at),by:row.role==='owner'?'owner' as const:'teammate' as const,how:note?'no' as const:'own_words' as const,place:desk?'desk' as const:'here' as const,ticket,number:row.number,
   wrote,note,sent,says:null,wrong:refusedWords(wrote,sent),older:[],only:fields.only_this_customer===true,saved,stops:true,
   people:desk?row.customer?[row.customer]:[]:row.contact?[row.contact]:JSON.parse(row.people)}]
 })
}

/** What somebody answered in the other desk after the owner's no there. A look finds it, and it stands with the refused request, whose
 * words are deleted with the ticket's. */
export async function answeredByHand(env:Env,ticketId:string,thread:DeskThread,own:ReadonlySet<string|null>):Promise<D1PreparedStatement[]>{
 const {results}=await env.DB.prepare(`SELECT id,saved,result FROM agent_door_approvals WHERE state='rejected' AND json_extract(saved,'$.tool')=? AND json_extract(saved,'$.args.id')=?
  AND json_extract(saved,'$.tombstone') IS NULL AND json_extract(result,'$.fields.sent_instead') IS NULL ORDER BY rowid DESC LIMIT 3`).bind(ANSWER_TOOL,ticketId).all<{id:string;saved:string;result:string|null}>()
 return Promise.all(results.flatMap(row=>{
  const saved=JSON.parse(row.saved) as SavedApproval,next=saidAfter(thread,String(saved.args.last_message_id))?.[0]
  if(next?.from!=='company'||own.has(next.id))return []
  const result=row.result?JSON.parse(row.result) as CallResult:{...saved.result,outcome:'refused' as const,code:'approval_rejected'}
  return [retire(env.DB,{...result,fields:{...result.fields,sent_instead:next.text}}).then(stored=>env.DB.prepare(`UPDATE agent_door_approvals SET result=${stored.sql} WHERE id=? AND state='rejected' AND result IS ? AND json_extract(saved,'$.tombstone') IS NULL`).bind(stored.value,row.id,row.result))]
 }))
}
