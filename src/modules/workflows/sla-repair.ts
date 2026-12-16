import {d1ParameterBytes,utf8Length} from '../../platform/d1-budget'
import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {liveSlaTicketSql} from './sla-scope'
import {slaEvents,slaEventSources,type SlaSources} from './sla-events'
import {advanceSla,applySlaEvent,newSlaState,slaNextCheck,type SlaState} from './sla-clocks'

// The old writer could leave a wait on a second (or later) resolution.
// Do not rematch today's settings or move the snapshot's processing frontier.
const pageSize=40
const legacy=`json_extract(s.state_json,'$.reply_order') IS NULL
 AND json_extract(s.state_json,'$.response_count')>1 AND json_extract(s.state_json,'$.resolution_count')>1`
type Snapshot={id:string;project_id:string;created_at:number;resolved_at:number|null;ticket_version:number;revision:number;policy_id:string;policy_json:string;calendar_json:string;state_json:string;updated_at:number;next_check_at:number|null;last_event_id:number;future:number|null}

function repair(row:Snapshot,sources:SlaSources){
 const old=JSON.parse(row.state_json) as SlaState,at=old.cursor_at
 const policy=JSON.parse(row.policy_json),calendar=JSON.parse(row.calendar_json)
 const key={p:row.project_id,c:row.id,v:row.ticket_version,r:row.revision,event:row.last_event_id,policy:row.policy_id,was:row.state_json,previous:row.next_check_at,updated:row.updated_at,policy_json:row.policy_json,calendar_json:row.calendar_json}
 const journal=sources.journal.filter(e=>e.at<=at&&e.id<=row.last_event_id)
 const events=slaEvents(row,{journal,messages:sources.messages.filter(m=>m.created_at<=at),history:sources.history.filter(h=>h.at<=at)},at)
 const state=newSlaState(row.created_at)
 const unchanged={...key,state:JSON.stringify({...old,reply_order:1}),next:row.next_check_at,moves:{},finished:{}}
 if(!events.some(e=>e.kind==='operator_reply'&&!JSON.parse(e.after_json).is_note))return unchanged
 for(const event of events)applySlaEvent(state,policy,calendar,event)
 advanceSla(state,policy,calendar,at)
 // A later customer turn can insert a cycle. Match the old waits to their
 // original starts in sequence, never to the new occupant of a cycle number.
 const waits=(s:SlaState)=>s.clocks.filter(c=>c.metric===(policy.next_response_minutes===null?'unattended':'next_response'))
 const current=waits(state),moves:Record<number,number>={},finished:Record<number,number>={}
 let index=0
 for(const prior of waits(old)){
  while(index<current.length&&current[index].started_at!==prior.started_at)index++
  const clock=current[index++]
  if(!clock)throw new Error('SLA history no longer matches the saved response starts')
  if(clock.cycle!==prior.cycle)moves[prior.cycle]=clock.cycle
  if(clock.completed_at===clock.started_at&&prior.completed_at!==prior.started_at)finished[prior.cycle]=clock.completed_at
 }
 if(!Object.keys(finished).length&&!Object.keys(moves).length&&state.response_count===old.response_count&&state.waiting===old.waiting)return unchanged
 const checks=[slaNextCheck(state,policy,calendar),row.future].filter((n):n is number=>n!==null)
 // If a newly separated customer wait was already due at this frontier, let
 // normal due processing record its genuine alert under the corrected cycle.
 if(index<current.length&&state.clocks.some(c=>c.completed_at===null&&c.metric!=='resolution'&&(c.breached||c.metric!=='unattended'&&!state.pause_reason&&c.remaining_minutes<=policy.approaching_minutes)))checks.push(at)
 return {...key,state:JSON.stringify(state),moves,finished,next:checks.length?Math.min(...checks):null}
}

// Move only the cycle link. IDs belong to audit, acknowledgments and delivery
// receipts forever. Temporary negative cycles avoid uniqueness collisions when
// several adjacent waits shift. All statements share one atomic D1 batch.
const field=(name:string)=>`json_extract(u.value,'$.${name}')`
const match=`s.project_id=${field('p')} AND s.conversation_id=${field('c')} AND s.state_json=${field('was')}
 AND s.next_check_at IS ${field('previous')} AND s.last_event_id=${field('event')} AND s.updated_at=${field('updated')} AND s.policy_id=${field('policy')}
 AND s.policy_json=${field('policy_json')} AND s.calendar_json=${field('calendar_json')}
 AND EXISTS(SELECT 1 FROM conversations c WHERE c.project_id=s.project_id AND c.id=s.conversation_id
 AND c.revision=${field('r')} AND c.ticket_version=${field('v')} AND ${liveSlaTicketSql()})`
const alertMatch=`sla_alerts.project_id=s.project_id AND sla_alerts.conversation_id=s.conversation_id AND sla_alerts.policy_id=s.policy_id
 AND sla_alerts.metric IN ('next_response','unattended') AND ${match}`
const move=`json_extract(u.value,'$.moves."'||sla_alerts.cycle||'"')`
const finish=`json_extract(u.value,'$.finished."'||sla_alerts.cycle||'"')`
async function save(env:Env,changes:ReturnType<typeof repair>[]){
 const payload=JSON.stringify(changes)
 const batch:D1PreparedStatement[]=[]
 const statement=(sql:string)=>batch.push(env.DB.prepare(sql).bind(payload))
 if(changes.some(c=>Object.keys(c.finished).length))statement(`UPDATE sla_alerts SET state='resolved',resolved_at=${finish},
  notification_next_attempt_at=CASE WHEN notification_state='pending' THEN NULL ELSE notification_next_attempt_at END,
  slack_next_attempt_at=CASE WHEN slack_state='pending' THEN NULL ELSE slack_next_attempt_at END,
  notification_state=CASE WHEN notification_state='pending' THEN 'complete' ELSE notification_state END,
  slack_state=CASE WHEN slack_state='pending' THEN 'cancelled' ELSE slack_state END
  FROM json_each(?1) u JOIN ticket_sla_state s WHERE ${alertMatch} AND sla_alerts.state<>'resolved' AND ${finish} IS NOT NULL`)
 if(changes.some(c=>Object.keys(c.moves).length)){
  statement(`UPDATE sla_alerts SET cycle=-${move} FROM json_each(?1) u JOIN ticket_sla_state s WHERE ${alertMatch} AND ${move} IS NOT NULL`)
  statement(`UPDATE sla_alerts SET cycle=-cycle FROM json_each(?1) u JOIN ticket_sla_state s WHERE ${alertMatch} AND cycle<0`)
 }
 statement(`UPDATE ticket_sla_state AS s SET state_json=${field('state')},next_check_at=${field('next')} FROM json_each(?1) u WHERE ${match}`)
 const result=await env.DB.batch(batch)
 return result[result.length-1].meta.changes===changes.length
}

type Scope={ids:string[]}|{project:string;start?:number;end?:number}|{due:number}|{channel:'notification'|'slack';now:number}
export async function repairSlaPage(env:Env,scope:Scope){
 const [where,...params]='ids' in scope?['c.id IN (SELECT value FROM json_each(?))',JSON.stringify(scope.ids)]:
  'project' in scope?['s.project_id=? AND c.created_at>=? AND c.created_at<?',scope.project,scope.start??0,scope.end??Number.MAX_SAFE_INTEGER]:
  'due' in scope?['s.next_check_at<=?',scope.due]:
  [`(s.project_id,s.conversation_id) IN (SELECT project_id,conversation_id FROM sla_alerts WHERE ${scope.channel}_state='pending' AND state='open' AND coalesce(${scope.channel}_next_attempt_at,0)<=?)`,scope.now]
 const rows=(await env.DB.prepare(`SELECT s.*,c.id,c.created_at,c.resolved_at,c.ticket_version,c.revision,
  (SELECT min(e.at) FROM workflow_events e WHERE e.project_id=c.project_id AND e.conversation_id=c.id AND (e.at>s.updated_at OR e.id>s.last_event_id)) future
  FROM ticket_sla_state s JOIN conversations c ON c.project_id=s.project_id AND c.id=s.conversation_id
  WHERE ${where} AND ${legacy} AND ${liveSlaTicketSql()} LIMIT ${pageSize+1}`).bind(...params).all<Snapshot>()).results
 if(!rows.length)return true
 const page=rows.slice(0,pageSize)
 const sources=await slaEventSources(env,page,Math.max(...page.map(r=>r.updated_at)))
 const changes:ReturnType<typeof repair>[]=[]
 let bytes=2
 for(const row of page){
  const change=repair(row,sources.get(row.id)!)
  bytes+=utf8Length(JSON.stringify(change))+1
  if(bytes>d1ParameterBytes){
   if(!changes.length)throw new Error('SLA history exceeds the storage parameter limit')
   break
  }
  changes.push(change)
 }
 return await save(env,changes)&&changes.length===rows.length
}

/** Reads never aggregate a partly repaired cohort. A lost compare-and-swap
 * re-reads the winner. Large cohorts make durable progress a page at a time. */
export async function ensureSlaHistory(env:Env,scope:Scope){
 for(let i=0;i<40;i++)if(await repairSlaPage(env,scope))return
 throw new HTTPException(503,{message:'SLA history is updating. Please try again shortly.'})
}
