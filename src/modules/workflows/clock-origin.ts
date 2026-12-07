import type {Env} from '../../platform/env'
import {matchesCondition,type Condition} from './conditions'
import type {RuleDefinition} from './rule-model'

// For an existing timer, inspect only ticket values still supplied by agent
// changes after this rule was published. A subsequent native write to a field
// supplies its own value. Unrelated ticket edits don't transfer that authority.
const changedInputs=`WITH inputs AS (
 SELECT f.key field,f.value change,h.at,
  row_number() OVER(PARTITION BY f.key ORDER BY h.at,h.id) position,
  max(h.at=c.updated_at) OVER() activity,
  max(f.key='priority' AND EXISTS(SELECT 1 FROM sla_policies p WHERE p.project_id=h.project_id AND p.active=1 AND p.updated_at<=h.at
   AND (EXISTS(SELECT 1 FROM json_each(p.conditions_json,'$.priorities') val WHERE val.value=json_extract(f.value,'$.from'))
    <>EXISTS(SELECT 1 FROM json_each(p.conditions_json,'$.priorities') val WHERE val.value=json_extract(f.value,'$.to'))))) OVER() sla_priority
 FROM h2h_agent_operations op JOIN ticket_history h ON h.id=json_extract(op.result_json,'$.history_id')
 JOIN conversations c ON c.id=h.conversation_id AND c.project_id=h.project_id
 JOIN workflow_events e ON e.project_id=h.project_id AND e.conversation_id=h.conversation_id AND e.at=h.at AND e.source=h.source AND e.kind='changed'
 JOIN json_each(h.changes_json) f
 WHERE op.project_id=?1 AND op.target_id=?2 AND op.target_type='conversation' AND h.project_id=op.project_id AND h.conversation_id=op.target_id
 AND h.source='api' AND e.id>?3 AND e.ticket_version<=?4 AND NOT EXISTS(
  SELECT 1 FROM ticket_history next WHERE next.project_id=h.project_id AND next.conversation_id=h.conversation_id AND next.at>h.at
   AND json_type(next.changes_json,'$.'||f.key) IS NOT NULL
   AND NOT EXISTS(SELECT 1 FROM h2h_agent_operations author WHERE author.project_id=next.project_id AND author.target_id=next.conversation_id
    AND author.target_type='conversation' AND json_extract(author.result_json,'$.history_id')=next.id))
 ) SELECT field,change,activity,sla_priority FROM inputs WHERE position=1`

type Input={field:string;change:string;activity:number;sla_priority:number}
type PredicateResult={field:string;matched:boolean}

export async function legacyClockOrigin(env:Env,run:any,d:RuleDefinition){
 const rows=(await env.DB.prepare(changedInputs).bind(run.project_id,run.conversation_id,run.event_after_id,
  JSON.parse(run.frontier_json).ticket_version).all<Input>()).results
 if(!rows.length)return false
 const fields=new Map(rows.map(row=>[row.field,JSON.parse(row.change)]))
 const anchor=d.time?.field
 if(anchor==='updated_at'&&rows[0].activity||anchor==='assigned_at'&&fields.has('assigned_to')||
    ['status_changed_at','pending_at','on_hold_at','solved_at'].includes(anchor??'')&&fields.has('status_id')||
    anchor==='sla_due_at'&&(rows[0].sla_priority||fields.has('status_id')))return true
 // The native run recorded which predicates matched when it created the episode.
 // Re-evaluate changed fields at their preceding native values and retain the
 // observed results for other fields. An already eligible timer is independent.
 const observed=JSON.parse(run.explanation).conditions as Record<'all'|'any',PredicateResult[]>
 const before=(group:'all'|'any')=>(condition:Condition,index:number)=>{
  const change=fields.get(condition.field)
  if(change&&Object.hasOwn(change,'from'))return matchesCondition({[condition.field]:change.from},condition)
  if(change||condition.field.startsWith('field:')&&fields.has('fields'))return false
  const result=observed?.[group]?.[index]
  return result?.field===condition.field&&result.matched
 }
 return !(d.conditions.all.every(before('all'))&&(!d.conditions.any.length||d.conditions.any.some(before('any'))))
}
