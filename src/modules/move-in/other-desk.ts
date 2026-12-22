/** A ticket brought in from another product can still be answered there. What an import last
 * read there is kept beside the ticket, and these questions are asked of it. */
import {sourceCategory} from './ticket-state'

/** The other desk still waits for somebody to answer. Pending and on hold are its owner's own decision to wait. */
const openThere=(desk:string)=>`${desk}.source_state IN ('new','open','active')`

/** When this workspace began to follow each product, as JSON from vendor to Unix milliseconds: the start of
 * the first import from it that still stands. It is read from the import journals, so it is known for a
 * workspace that moved long ago, holds for pulls and for files alike, and an undone first try does not count.
 * It depends on no ticket, so SQLite works it out once for a whole list. */
const followedSince=`(SELECT json_group_object(vendor,since) FROM (SELECT vendor,min(at) since FROM (
  SELECT r.vendor,coalesce((SELECT p.created_at FROM move_in_zendesk_pull_runs pr JOIN move_in_zendesk_pulls p ON p.id=pr.pull_id WHERE pr.run_id=r.id ORDER BY p.created_at LIMIT 1),r.created_at) at
   FROM move_in_runs r WHERE r.project_id=(SELECT project_id FROM h2h_business_project WHERE singleton=1) AND r.state IN ('applying','completed','erased')
  UNION ALL SELECT plan.namespace,CAST(round(unixepoch(approved.approved_at,'subsec')*1000) AS INTEGER)
   FROM ik_door_plans plan JOIN ik_door_approvals approved ON approved.plan_id=plan.id JOIN ik_jobs job ON job.id=plan.job_id
   WHERE job.destination=(SELECT project_id FROM h2h_business_project WHERE singleton=1) AND job.state IN ('applying','completed')
 ) GROUP BY vendor))`

/** `c` is a ticket that is finished here and still open there. */
export const openInOtherDeskSql=`EXISTS(SELECT 1 FROM move_in_conversations desk WHERE desk.conversation_id=c.id AND desk.project_id=c.project_id AND ${openThere('desk')})`

/** `m`, the latest public turn of ticket `c`, was written in the other desk after this workspace began to follow
 * it, the ticket is open there, and nobody here has finished it since. Tickets left open there for years are older. */
export const waitsInOtherDeskSql=`EXISTS(SELECT 1 FROM move_in_conversations desk WHERE desk.conversation_id=c.id AND desk.project_id=c.project_id
  AND ${openThere('desk')} AND m.created_at>(${followedSince}->>desk.vendor) AND (c.resolved_at IS NULL AND c.status_category IN ('new','open') OR m.created_at>c.resolved_at))`

/** Ticket `c` in the desk it came from, and whether its latest public turn was written there. Null for a ticket that began here. */
export const otherDeskSql=`(SELECT json_object('source',desk.vendor,'source_ticket_id',desk.source_id,'status',desk.source_state,'written_at',(
  SELECT CASE WHEN EXISTS(SELECT 1 FROM move_in_message_sources imported WHERE imported.message_id=m.id) THEN m.created_at END
  FROM messages m WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.actor_role<>'system' ORDER BY m.revision DESC,m.id DESC LIMIT 1))
 FROM move_in_conversations desk WHERE desk.conversation_id=c.id AND desk.project_id=c.project_id AND desk.source_id<>'')`

export interface OtherDesk {source:string;source_ticket_id:string;status:string;written_at:number|null}
const names:Record<string,string>={zendesk:'Zendesk',helpscout:'Help Scout',intercom:'Intercom',freshdesk:'Freshdesk'}

/** What somebody must know before answering a ticket that another desk may be answering too. */
export function otherDeskView(json:string|null|undefined,here:string){
 const desk=json?JSON.parse(json) as OtherDesk:null
 if(!desk||desk.source==='mailbox')return undefined
 const name=names[desk.source]??desk.source,there=sourceCategory(desk.source,desk.status)
 return {...desk,
  ...(desk.status==='unavailable'?{status_note:`The last import could not read this ticket in ${name}, so what was written there since is not here.`}
   :there&&there!==here?{status_note:`${name} says ${desk.status}. Here it is ${here}, because it was changed here.`}:{}),
  note:`This customer has been served in ${name}, ticket ${desk.source_ticket_id}. While the business still answers there, an answer sent from HappyToHelp goes to the customer and does not show in ${name}, so the customer can hear twice. Check that nobody has answered there, and agree who answers, before you send.`}
}
