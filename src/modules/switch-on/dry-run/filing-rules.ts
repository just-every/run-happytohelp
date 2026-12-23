import type {Env} from '../../../platform/env'
import {controlSql} from '../../integrations/triggers/control'
import {selectedTriggerSql} from '../../integrations/triggers/inspection'
import {defaultTriggers,type CustomerEvent} from '../../integrations/triggers/templates'
import {calendarData,type WorkflowCalendar} from '../../workflows/calendars'
import {customerNoticeKind} from '../../workflows/notify-template'
import {publishedRules,type RuleDefinition} from '../../workflows/rule-model'
import {policyData,type SlaPolicy} from '../../workflows/sla-policy'

export const noticeKey=(event:CustomerEvent,channel:string)=>`${event} ${channel}`
/** What this workspace has set today and a message of the old service would have met. */
export interface FilingRules {projectId:string;notices:ReadonlySet<string>;timed:{id:string;definition:RuleDefinition}[];calendars:ReadonlyMap<string,WorkflowCalendar>
 policies:SlaPolicy[];categories:ReadonlyMap<string,string>;
 /** Published rules that can mail a customer and that the messages alone cannot decide. */
 undecided:number
 /** Whether new tickets are given to people by rule, which mails the team when nobody is free. */
 routed:boolean}

// A replayed ticket has these and nothing else, so a rule that asks for more cannot be decided.
const known=new Set(['subject','status_id','status_category','channel'])
const mailsCustomer=(definition:RuleDefinition)=>definition.actions.some(action=>action.type==='notify'&&customerNoticeKind(action.kind))
const decidable=({conditions,time}:RuleDefinition)=>time?.field!=='sla_due_at'&&time?.field!=='assigned_at'&&[...conditions.all,...conditions.any].every(condition=>known.has(condition.field))

export async function filingRules(env:Env,projectId:string):Promise<FilingRules>{
 const scopes=defaultTriggers.flatMap(({event})=>['email','widget'].map(channel=>({event,channel})))
 const [[control,calendars,policies,statuses,...choices],rules]=await Promise.all([env.DB.batch<any>([
  env.DB.prepare(`SELECT json_extract(${controlSql('automatic')},'$.held') held FROM project_settings WHERE project_id=?`).bind(projectId),
  env.DB.prepare('SELECT * FROM workflow_calendars WHERE project_id=? AND active=1').bind(projectId),
  env.DB.prepare('SELECT p.* FROM sla_policies p JOIN workflow_calendars cal ON cal.project_id=p.project_id AND cal.id=p.calendar_id WHERE p.project_id=? AND p.active=1 AND cal.active=1 ORDER BY p.position,p.id').bind(projectId),
  env.DB.prepare('SELECT id,category FROM ticket_statuses WHERE project_id=?').bind(projectId),
  ...scopes.map(({event,channel})=>env.DB.prepare(selectedTriggerSql).bind(projectId,event,channel,projectId)),
 ]),publishedRules(env,['time','event','routing'],projectId)])
 const published=rules.filter(row=>row.kind!=='routing').map(row=>({id:String(row.id),definition:JSON.parse(row.definition_json) as RuleDefinition}))
 const timed=published.filter(({definition})=>definition.kind==='time'&&decidable(definition))
 return {projectId,notices:new Set(control.results[0]?.held?[]:scopes.filter((_,index)=>choices[index].results[0]?.enabled!==0).map(({event,channel})=>noticeKey(event,channel))),
  timed,calendars:new Map(calendars.results.map(row=>[String(row.id),calendarData(row)])),policies:policies.results.map(policyData),
  categories:new Map(statuses.results.map(row=>[String(row.id),String(row.category)])),
  undecided:published.filter(rule=>mailsCustomer(rule.definition)&&!timed.includes(rule)).length,routed:rules.some(row=>row.kind==='routing')}
}
