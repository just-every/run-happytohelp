import type {Env} from '../../platform/env'
import {contactAvailableSql} from '../conversations/contact-privacy'
import type {ReportRange} from './calendar'
import {reportCohortSQL} from './read'
import {person} from '../switch-on/turns-sql'

const limit=100
// Nobody wrote, and nobody waits, on a ticket that holds nothing but automatic mail.
const written=`(NOT EXISTS(SELECT 1 FROM inbound_emails machine WHERE machine.project_id=c.project_id AND machine.conversation_id=c.id AND machine.automatic=1)
 OR EXISTS(SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.actor_role<>'system' AND ${person('m')}))`
const open=`(c.status_category NOT IN ('solved','closed') AND ${contactAvailableSql()} AND ${written})`
const requester=`CASE WHEN c.requester_id<>'no-requester:'||c.project_id AND ${written} THEN c.requester_id END`

export interface TopicRow {topic:string|null;conversations:number;people:number;open:number}
export interface OpenTicketRow {id:string;subject:string;status:string;priority:string;created_at:number}

/** Who wrote, what about by tag, and what is still open, for the same cohort as the report's volume. */
export async function reportTickets(env:Env,projectId:string,range:ReportRange,userId:string){
 const query=(sql:string)=>env.DB.prepare(`${reportCohortSQL} ${sql}`).bind(projectId,range.startAt,range.endAt,userId)
 const [totals,topics,tickets]=await Promise.all([
  query(`SELECT COUNT(DISTINCT ${requester}) people,COALESCE(SUM(${open}),0) open FROM cohort c`).first<{people:number;open:number}>(),
  // A ticket counts once under each of its tags; the row with a null topic holds the tickets without one.
  query(`SELECT t.name topic,COUNT(*) conversations,COUNT(DISTINCT ${requester}) people,SUM(${open}) open FROM cohort c
   LEFT JOIN conversation_tags ct ON ct.project_id=c.project_id AND ct.conversation_id=c.id
   LEFT JOIN workspace_tags t ON t.project_id=ct.project_id AND t.id=ct.tag_id
   GROUP BY t.id ORDER BY conversations DESC,t.id IS NULL,t.normalized_name LIMIT ${limit}`).all<TopicRow>(),
  query(`SELECT c.id,c.subject,c.status_category status,c.priority,c.created_at FROM cohort c WHERE ${open} ORDER BY c.created_at,c.id LIMIT ${limit}`).all<OpenTicketRow>(),
 ])
 return {people:totals!.people,topics:topics.results,open:{count:totals!.open,tickets:tickets.results}}
}
