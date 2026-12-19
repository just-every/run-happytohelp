import type {Env} from '../../platform/env'
import {ticketScopeSql} from '../access/ticket-scope'
import type {ReportRange} from './calendar'

/** A ticket may predate the window. Reduce each journal independently so repeated
 * cycles and history edits never multiply each other's counts. */
const eventSQL=`WITH tickets AS MATERIALIZED (
 SELECT c.id,
  t.initial_history_complete IS NOT 1
  OR EXISTS(SELECT 1 FROM move_in_conversations i WHERE i.project_id=c.project_id AND i.conversation_id=c.id)
  OR EXISTS(SELECT 1 FROM reporting_legacy_conversations i WHERE i.project_id=c.project_id AND i.conversation_id=c.id) incomplete
 FROM reporting_conversations eligible CROSS JOIN conversations c ON c.id=eligible.conversation_id AND c.project_id=eligible.project_id
 LEFT JOIN conversation_tracking t ON t.project_id=c.project_id AND t.conversation_id=c.id
 WHERE eligible.project_id=?1 AND eligible.created_at<?3 AND ${ticketScopeSql('?4')}
 AND NOT EXISTS(SELECT 1 FROM conversation_merges m WHERE m.project_id=c.project_id AND m.source_id=c.id AND m.undone_at IS NULL)
), transitions AS (
 SELECT h.id,h.conversation_id,json_extract(h.changes_json,'$.status_category.from') prior,
  json_extract(h.changes_json,'$.status_category.to') next
 FROM tickets c CROSS JOIN ticket_history h ON h.project_id=?1 AND h.conversation_id=c.id
 WHERE h.at>=?2 AND h.at<?3 AND json_type(h.changes_json,'$.status_category') IS NOT NULL
), reopens AS (
 SELECT COUNT(DISTINCT id) FILTER (WHERE prior IN ('solved','closed') AND next='open') events,
  COUNT(DISTINCT conversation_id) FILTER (WHERE prior IN ('solved','closed') AND next='open') threads,
  COUNT(*) FILTER (WHERE prior IS NULL OR next IS NULL) incompleteTransitions
 FROM transitions
), cycles AS (
 SELECT COUNT(DISTINCT r.id) resolutions
 FROM tickets c CROSS JOIN conversation_resolutions r ON r.project_id=?1 AND r.conversation_id=c.id
 WHERE r.resolved_at>=?2 AND r.resolved_at<?3
)
SELECT events,threads,incompleteTransitions,resolutions,(SELECT COUNT(*) FROM tickets WHERE incomplete) incompleteThreads
FROM reopens CROSS JOIN cycles`

type Counts={events:number;threads:number;incompleteTransitions:number;resolutions:number;incompleteThreads:number}

export async function conversationEvents(env:Env,projectId:string,range:ReportRange,userId:string,now:number){
 const {startAt,endAt}=range,asOf=Math.min(endAt,now)
 const row=await env.DB.prepare(eventSQL).bind(projectId,startAt,asOf,userId).first<Counts>().catch(()=>null)
 const coverage=!row?'read_failed':(row.incompleteThreads||row.incompleteTransitions||asOf<endAt)?'partial':'complete'
 return {
  from:new Date(startAt).toISOString(),to:new Date(endAt).toISOString(),asOf:new Date(asOf).toISOString(),
  coverage,incompleteThreads:row?.incompleteThreads??null,
  reopenings:{
   source:'ticket_history',definition:'Distinct Solved or Closed to Open events by occurrence time and distinct conversations with those events.',
   coverage,events:row?.events??null,threads:row?.threads??null,incompleteTransitions:row?.incompleteTransitions??null,
  },
  // No authorized correctness adjudications exist in this edition. Even an
  // explicit customer recovery answer describes a different outcome.
  correctResolutions:{
   source:null,resolutionSource:'conversation_resolutions',
   definition:'Distinct resolution IDs resolved in the window with an explicit positive correctness verdict, out of assessed IDs.',
   coverage:'no_source',count:null,assessed:0,unknown:row?.resolutions??null,
  },
 }
}
