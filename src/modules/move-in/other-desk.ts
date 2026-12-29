/** A ticket brought in from another product can still be answered there. What an import last
 * read there is kept beside the ticket, and these questions are asked of it. */
import type {Env} from '../../platform/env'
import {sourceCategory} from './ticket-state'

/** The other desk still waits for somebody to answer. Pending and on hold are its owner's own decision to wait. */
const openStates=`source_state IN ('new','open','active')`
const openThere=(desk:string)=>`${desk}.${openStates}`

/** When this workspace began with the product named by `vendor`, in Unix milliseconds: the start of the first import
 * from it that still stands, or a day before the first file was applied. It is read from the import journals, so it is
 * known for a workspace that moved long ago, holds for pulls and for files alike, and an undone first try does not count.
 * Both journals are walked oldest first and left at the first that stands, so years of repeated imports cost no more. */
const home='(SELECT project_id FROM h2h_business_project WHERE singleton=1)'
const began=(vendor:string)=>`(SELECT min(at) FROM (SELECT (
  SELECT coalesce((SELECT p.created_at FROM move_in_zendesk_pull_runs pr JOIN move_in_zendesk_pulls p ON p.id=pr.pull_id WHERE pr.run_id=r.id ORDER BY p.created_at LIMIT 1),r.created_at)
   FROM move_in_runs r NOT INDEXED WHERE r.project_id=${home} AND r.vendor=${vendor} AND r.state IN ('applying','completed','erased') ORDER BY r.rowid LIMIT 1) at
 UNION ALL SELECT (
  SELECT CAST(round(unixepoch(approved.approved_at,'-1 day','subsec')*1000) AS INTEGER)
   FROM ik_door_approvals approved NOT INDEXED CROSS JOIN ik_door_plans plan ON plan.id=approved.plan_id CROSS JOIN ik_jobs job ON job.id=plan.job_id
   WHERE plan.namespace=${vendor} AND job.destination=${home} AND job.state IN ('applying','completed') ORDER BY approved.rowid LIMIT 1)))`
/** Where the old desk stays in charge and is followed, whoever wrote there in these days before still waits. Tickets
 * are often left open there for longer, so those are counted and not listed. After a move nothing is looked back for. */
const LOOK_BACK=30*86400000
/** `vendor` is a product whose people still answer, and which is read here to see who waits. */
const followed=(vendor:string)=>`CASE ${vendor} WHEN 'zendesk' THEN EXISTS(SELECT 1 FROM move_in_zendesk_pulls WHERE session_hash>='follow:' AND session_hash<'follow;')
  WHEN 'mailbox' THEN EXISTS(SELECT 1 FROM mailbox_connections WHERE json_extract(cursor_json,'$.follow')=1) ELSE 0 END`
/** From when a message in another product counts as somebody waiting, as SQL on the row `desk`. It is one answer for a
 * whole list, read once before it. */
export async function waitsSince(env:Env):Promise<string>{
 const {results}=await env.DB.prepare(`SELECT value vendor,${began('value')} at,${followed('value')} followed FROM json_each(?)`)
  .bind(JSON.stringify(Object.keys(names))).all<{vendor:string;at:number|null;followed:number}>()
 const known=results.filter(row=>row.at!==null).map(row=>`WHEN '${row.vendor}' THEN ${Number(row.at)-(row.followed?LOOK_BACK:0)}`)
 return known.length?`CASE desk.vendor ${known.join(' ')} END`:'NULL'
}

/** The tickets finished here that the other desk still has open, from the index that holds only tickets open
 * there. Takes the project. */
export const finishedHereOpenThereIdsSql=`SELECT desk.conversation_id FROM move_in_conversations desk INDEXED BY move_in_open_desk
 CROSS JOIN conversations here ON here.id=desk.conversation_id WHERE desk.project_id=? AND ${openThere('desk')} AND here.resolved_at IS NOT NULL`

/** `c` is a ticket that is finished here and still open there. */
export const openInOtherDeskSql=`EXISTS(SELECT 1 FROM move_in_conversations desk WHERE desk.conversation_id=c.id AND desk.project_id=c.project_id AND ${openThere('desk')})`

/** `m`, the latest public turn of ticket `c`, was written in the other desk after `since`, which `waitsSince` gave, the ticket is open
 * there, and nobody here has finished it since. */
export const waitsInOtherDeskSql=(since:string)=>`EXISTS(SELECT 1 FROM move_in_conversations desk WHERE desk.conversation_id=c.id AND desk.project_id=c.project_id
  AND ${openThere('desk')} AND m.created_at>${since} AND (c.resolved_at IS NULL AND c.status_category IN ('new','open') OR m.created_at>c.resolved_at))`

/** How many of these tickets a reader gets by name. */
export const OLDER_NAMED=20
/** The unfinished tickets that are open in the other desk with their customer's message last, written there no later
 * than `since`: how many, the oldest time, and the longest waiting by number. Takes the project, then what `visible` needs. */
export const olderOpenThereSql=(since:string,visible:string)=>`SELECT count(*) count,min(at) oldest_at,
 json_group_array(json_object('id',id,'source',source,'source_ticket_id',source_ticket_id,'waiting_since',at)) FILTER (WHERE place<=${OLDER_NAMED}) tickets
 FROM (SELECT old.*,row_number() OVER (ORDER BY at,id) place FROM (SELECT ${since} since,c.id,desk.vendor source,desk.source_id source_ticket_id,(
  SELECT CASE WHEN m.actor_role='contact' AND m.erased_at IS NULL AND EXISTS(SELECT 1 FROM move_in_message_sources imported WHERE imported.message_id=m.id) THEN m.created_at END
  FROM messages m WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.actor_role<>'system' ORDER BY m.revision DESC,m.id DESC LIMIT 1) at
 FROM move_in_conversations desk INDEXED BY move_in_open_desk CROSS JOIN conversations c ON c.id=desk.conversation_id
 WHERE desk.project_id=? AND ${openThere('desk')} AND c.resolved_at IS NULL AND c.status_category IN ('new','open') AND ${visible}) old
 WHERE at<=since)`

/** Ticket `c` in the desk it came from, and whether its latest public turn was written there. Null for a ticket that began here. */
export const otherDeskSql=`(SELECT json_object('source',desk.vendor,'source_ticket_id',desk.source_id,'status',desk.source_state,'written_at',(
  SELECT CASE WHEN EXISTS(SELECT 1 FROM move_in_message_sources imported WHERE imported.message_id=m.id) THEN m.created_at END
  FROM messages m WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.actor_role<>'system' ORDER BY m.revision DESC,m.id DESC LIMIT 1))
 FROM move_in_conversations desk WHERE desk.conversation_id=c.id AND desk.project_id=c.project_id AND desk.source_id<>'')`

export interface OtherDesk {source:string;source_ticket_id?:string;status:string;written_at:number|null}
const names:Record<string,string>={zendesk:'Zendesk',helpscout:'Help Scout',intercom:'Intercom',freshdesk:'Freshdesk',mailbox:'the mailbox'}
export const deskName=(vendor:string)=>names[vendor]??vendor

/** For the owner's yes to a reply: people still answer this customer in another product that is followed here. */
export async function answeredThereToo(env:Env,ticketId:string){
 const desk=await env.DB.prepare(`SELECT desk.vendor FROM move_in_conversations desk WHERE desk.conversation_id=? AND ${openThere('desk')} AND ${followed('desk.vendor')}`).bind(ticketId).first<{vendor:string}>()
 return desk&&`This customer is waiting in ${names[desk.vendor]}, where people still answer. This reply goes out from HappyToHelp and does not show there, so they can hear twice. Check that nobody there is answering them.`
}

/** What somebody must know before answering a ticket that another desk may be answering too. */
export function otherDeskView(json:string|null|undefined,here:string){
 const desk=json?JSON.parse(json) as OtherDesk:null
 // History read from a mailbox once is closed. Only a mailbox that is followed says whether somebody waits there.
 if(!desk||desk.source==='mailbox'&&desk.status==='closed')return undefined
 const name=deskName(desk.source),there=sourceCategory(desk.source,desk.status)
 if(desk.source==='mailbox'){
  const {source_ticket_id:_,...mail}=desk
  return {...mail,...(there&&there!==here?{status_note:`In the mailbox it is ${desk.status==='open'?'waiting for an answer':'answered or out of the inbox'}. Here it is ${here}, because it was changed here.`}:{}),
   note:'This customer wrote to a mailbox that people still answer from, and HappyToHelp only reads it. Save a draft, and let the person who answers send it from the mailbox. Once their answer is among its sent mail, this ticket stops waiting. A draft or a private note is only saved when nothing changed in the mailbox since it was last read. An answer sent from HappyToHelp would come from another address and not show in the mailbox, so the customer could hear twice.'}
 }
 return {...desk,
  ...(desk.status==='unavailable'?{status_note:`The last import could not read this ticket in ${name}, so what was written there since is not here.`}
   :there&&there!==here?{status_note:`${name} says ${desk.status}. Here it is ${here}, because it was changed here.`}:{}),
  note:`This customer has been served in ${name}, ticket ${desk.source_ticket_id}. While the business still answers there, an answer sent from HappyToHelp goes to the customer and does not show in ${name}, so the customer can hear twice. Check that nobody has answered there, and agree who answers, before you send.`}
}
