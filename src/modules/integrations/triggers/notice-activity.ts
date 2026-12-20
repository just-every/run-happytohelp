import {heldNoticeDetail} from '../../workflows/notice-hold'
import {customerNoticeKind} from '../../workflows/notify-template'
import type {RuleDefinition} from '../../workflows/rule-model'

// Return only typed action metadata. Never project rule names, condition values,
// template content, destination IDs or membership details into an agent answer.
export function publishedActions(row:Record<string,unknown>,held:boolean,solvedEnabled:boolean){
 const d:RuleDefinition|null=row.definition_json?JSON.parse(String(row.definition_json)):null
 const rule={id:row.id,version:row.published_version,position:row.position}
 if(!d)return {...rule,missing_version:true,actions:[]}
 const categories=JSON.parse(String(row.categories))
 return {...rule,kind:d.kind,event:d.event_kind??null,conditions:{all:d.conditions.all.length,any:d.conditions.any.length},
  timer:d.time?{field:d.time.field,hours:d.time.hours,business_hours:!!d.time.calendar_id}:null,
  routing:d.routing?.strategy??null,
  actions:d.actions.map((a,index)=>{
   const action={index,type:a.type}
   if(a.type==='status'){
    const category=categories[index]??'unknown'
    return {...action,category,...(['solved','closed'].includes(category)?{may_trigger_ticket_solved:solvedEnabled}: {})}
   }
   if(a.type!=='notify')return action
   const customer=customerNoticeKind(a.kind)
   return {...action,kind:a.kind,audience:customer?'requester_and_proven_participants':a.kind==='group'||a.kind==='followers'?a.kind:a.recipient_id?'member':a.kind,
    ...(customer?{effective:!held,requires_resolution:a.kind==='solved'}:{})}
  })}
}

const kinds="('customer_update','request_received','solved')"
export function workflowActivity(db:D1Database,project:string){
 return [
  db.prepare(`SELECT r.id,r.published_version,r.position,v.definition_json,
   (SELECT json_group_object(a.key,t.category) FROM json_each(v.definition_json,'$.actions') a
    JOIN ticket_statuses t ON t.project_id=r.project_id AND t.id=json_extract(a.value,'$.status_id') AND t.active=1) categories
   FROM workflow_rules r LEFT JOIN workflow_rule_versions v ON v.project_id=r.project_id AND v.rule_id=r.id AND v.version=r.published_version
   WHERE r.project_id=? AND r.state='published' ORDER BY r.position,r.id`).bind(project),
  db.prepare(`SELECT kind IN ${kinds} customer,CASE WHEN state='not_delivered' AND detail=? THEN 'held' ELSE state END state,count(*) total FROM workflow_notifications
   WHERE project_id=? GROUP BY 1,2 ORDER BY 1,2`).bind(heldNoticeDetail,project),
  db.prepare(`SELECT
   (SELECT count(*) FROM workflow_events WHERE project_id=? AND state='pending') pending_events,
   (SELECT count(*) FROM workflow_runs r,json_each(r.actions_json) a
    WHERE r.project_id=? AND r.state IN ('running','pending') AND a.key>=r.cursor AND json_extract(a.value,'$.type')='notify'
    AND json_extract(a.value,'$.kind') IN ${kinds}
    AND NOT EXISTS(SELECT 1 FROM workflow_notifications n WHERE n.project_id=r.project_id AND n.id=r.id||':action:'||a.key)) unqueued_customer_actions,
   (SELECT count(*) FROM audit_events a WHERE a.project_id=? AND a.action='workflow.notice.queued'
    AND json_extract(a.detail_json,'$.kind') IN ${kinds} AND NOT EXISTS(
     SELECT 1 FROM workflow_notifications n WHERE n.project_id=a.project_id AND n.id=json_extract(a.detail_json,'$.notice_id'))) missing_customer_records`).bind(project,project,project),
 ]
}

// Count frozen recipient slots independently of claims. A failed batch can
// include successful submissions. A lost or redacted outcome is never a zero.
export function claimActivity(db:D1Database,project:string){
 return db.prepare(`WITH claims AS (
  SELECT CASE WHEN event LIKE 'action:workflow:%:requester' THEN 'workflow' ELSE event END family,state,
   CASE WHEN json_valid(outcome_json) THEN outcome_json END evidence
  FROM notification_trigger_claims WHERE project_id=? AND
   (event IN ('request_received','ticket_solved') OR event LIKE 'action:workflow:%:requester'))
  SELECT family,state,count(*) total,
   sum(coalesce(json_array_length(evidence,'$.recipients'),json_array_length(evidence,'$.deliveries'),0)) recorded_recipients,
   sum(coalesce(json_array_length(evidence,'$.recipients'),json_array_length(evidence,'$.deliveries'),0)=0) missing_audience,
   sum((SELECT count(*) FROM json_each(evidence,'$.deliveries') WHERE json_extract(value,'$.state')='sent')) accepted,
   sum((SELECT count(*) FROM json_each(evidence,'$.deliveries') WHERE json_extract(value,'$.state')='failed')) failed,
   sum((SELECT count(*) FROM json_each(evidence,'$.deliveries') WHERE json_extract(value,'$.state') IN ('uncertain','sending'))) unresolved
  FROM claims GROUP BY family,state ORDER BY family,state`).bind(project)
}
