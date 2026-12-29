import type {Env} from '../../platform/env'
import {ticketScopeSql} from '../access/ticket-scope'
import {nativeId} from './readers/common'
import type {Run} from './types'

interface Decision {kind:string;sourceId?:string;rejection?:string}
interface Found {source_id:string;conversation_id:string;run_id:string|null}

/** Presence is a current, scoped observation, separate from the immutable plan.
 * A repeated target in a plan need not be owned by that run. Only active
 * provenance can identify which whole import could remove the conversation.
 * Never infer that the words match from an ID, date or message count. */
export async function checkTickets(env:Env,run:Run,decisions:Decision[]){
 const tickets=decisions.filter((d):d is Decision&{sourceId:string}=>d.kind==='ticket'&&!!d.sourceId)
 if(!tickets.length)return
 const ids=tickets.map(d=>nativeId(run.project_id,'zendesk','conversation',d.sourceId))
 const {results}=await env.DB.prepare(`SELECT m.source_id,m.conversation_id,r.id run_id
  FROM json_each(?3) wanted
  CROSS JOIN move_in_conversations m ON m.conversation_id=wanted.value AND m.project_id=?1 AND m.vendor='zendesk'
  CROSS JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id
  LEFT JOIN ik_provenance p ON p.destination=c.project_id AND p.target_kind='conversation' AND p.target_id=c.id AND p.reversed=0
  LEFT JOIN move_in_batches b ON b.kit_job_id=p.job_id
  LEFT JOIN move_in_runs r ON r.id=b.run_id AND r.project_id=?1 AND r.actor_id=?2 AND r.state<>'erased'
  WHERE ${ticketScopeSql('?2')}`).bind(run.project_id,run.actor_id,JSON.stringify(ids)).all<Found>()
 const found=new Map(results.map(row=>[row.source_id,row]))
 return {transcriptChecked:false,tickets:tickets.map(({sourceId,rejection})=>{
  const current=found.get(sourceId)
  return {sourceId,refused:!!rejection,conversationId:current?.conversation_id??null,importId:current?.run_id??null}
 })}
}

/** Count journaled changes, not planned effects. An overlapping import may
 * have completed without writing even one of its reviewed targets. */
export async function undoScope(env:Env,run:Run){
 return env.DB.prepare(`SELECT COUNT(*) changes,COUNT(CASE WHEN target_kind='conversation' THEN 1 END) conversations
  FROM ik_provenance WHERE destination=? AND reversed=0 AND job_id IN
   (SELECT kit_job_id FROM move_in_batches WHERE run_id=?)`)
  .bind(run.project_id,run.id).first<{changes:number;conversations:number}>()
}
