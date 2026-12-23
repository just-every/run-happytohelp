import type {Env} from '../../../platform/env'
import {controlSql} from '../../integrations/triggers/control'
import {selectedTriggerSql} from '../../integrations/triggers/inspection'
import {defaultTriggers,type CustomerEvent} from '../../integrations/triggers/templates'
import {calendarData,type WorkflowCalendar} from '../../workflows/calendars'
import {evaluateConditions} from '../../workflows/conditions'
import {customerNoticeKind} from '../../workflows/notify-template'
import {routingMemberSql} from '../../workflows/routing-candidates'
import {publishedRules,type RuleDefinition} from '../../workflows/rule-model'
import {policyData,type SlaPolicy} from '../../workflows/sla-policy'

export const noticeKey=(event:CustomerEvent,channel:string)=>`${event} ${channel}`
/** Rules and promised times read the ticket's own channel. A ticket that mail opened carries the same one as a chat. */
export const ticketChannel='widget'
interface Person {id:string;name:string;/** Chose to hear of tickets nobody has. */unassigned:number;/** Gets mail about a customer's new message. */hears:number;routes:number;skills:string[]}
/** Who would get a new ticket: one of `free`, or while none of them is available everybody in `others`. */
export interface Receivers {rule:string|null;free:string[];others:string[]}
type Published={id:string;definition:RuleDefinition}

/** What this workspace has set today, as far as a message of the old service would have met it. */
export interface HandlingRules {projectId:string;notices:ReadonlySet<string>;held:boolean;timed:Published[];calendars:ReadonlyMap<string,WorkflowCalendar>;policies:SlaPolicy[];categories:ReadonlyMap<string,string>
 /** Published rules that can mail a customer and that the messages alone cannot decide. */undecided:number
 nameOf(id:string|null):string|null;receivers(subject:string):Receivers|null}

// A ticket of the replay has these and nothing else, so a rule that asks for more cannot be decided.
const known=new Set(['subject','status_id','status_category','channel'])
const decidable=({conditions,time}:RuleDefinition)=>time?.field!=='sla_due_at'&&time?.field!=='assigned_at'&&[...conditions.all,...conditions.any].every(condition=>known.has(condition.field))
const mailsCustomer=(definition:RuleDefinition)=>definition.actions.some(action=>action.type==='notify'&&customerNoticeKind(action.kind))

export async function handlingRules(env:Env,projectId:string):Promise<HandlingRules>{
 const scopes=defaultTriggers.flatMap(({event})=>['email','widget'].map(channel=>({event,channel})))
 const [[control,calendars,policies,statuses,members,groups,...choices],rules]=await Promise.all([env.DB.batch<any>([
  env.DB.prepare(`SELECT json_extract(${controlSql('automatic')},'$.held') held FROM project_settings WHERE project_id=?`).bind(projectId),
  env.DB.prepare('SELECT * FROM workflow_calendars WHERE project_id=? AND active=1').bind(projectId),
  env.DB.prepare('SELECT p.* FROM sla_policies p JOIN workflow_calendars cal ON cal.project_id=p.project_id AND cal.id=p.calendar_id WHERE p.project_id=? AND p.active=1 AND cal.active=1 ORDER BY p.position,p.id').bind(projectId),
  env.DB.prepare('SELECT id,category FROM ticket_statuses WHERE project_id=?').bind(projectId),
  env.DB.prepare(`SELECT u.id,u.name,coalesce(p.is_notified_on_unassigned_activity,0) unassigned,coalesce(choice.email,1) hears,o.capacity>0 AND ${routingMemberSql()} routes,o.skills_json FROM memberships m JOIN users u ON u.id=m.user_id
   LEFT JOIN routing_operators o ON o.project_id=m.project_id AND o.user_id=m.user_id LEFT JOIN user_project_preferences p ON p.project_id=m.project_id AND p.user_id=m.user_id
   LEFT JOIN notification_preferences choice ON choice.project_id=m.project_id AND choice.user_id=m.user_id AND choice.kind='customer_updated'
   LEFT JOIN member_roles mr ON mr.project_id=m.project_id AND mr.user_id=m.user_id LEFT JOIN project_roles pr ON pr.project_id=mr.project_id AND pr.id=mr.role_key WHERE m.project_id=? ORDER BY u.name,u.id`).bind(projectId),
  env.DB.prepare('SELECT group_id,user_id FROM ticket_group_members WHERE project_id=?').bind(projectId),
  ...scopes.map(({event,channel})=>env.DB.prepare(selectedTriggerSql).bind(projectId,event,channel,projectId)),
 ]),publishedRules(env,['time','event','routing'],projectId)])
 const published:Published[]=rules.map(row=>({id:String(row.id),definition:JSON.parse(row.definition_json) as RuleDefinition})),working=published.filter(rule=>rule.definition.kind!=='routing')
 const timed=working.filter(({definition})=>definition.kind==='time'&&decidable(definition)),held=!!control.results[0]?.held
 const people=new Map(members.results.map((row):[string,Person]=>[row.id,{...row,skills:JSON.parse(row.skills_json||'[]')}])),inGroup=(id:string)=>groups.results.filter(row=>row.group_id===id).map(row=>String(row.user_id))
 const names=(ids:string[])=>[...new Set(ids)].flatMap(id=>people.get(id)?.name??[]),listeners=[...people.values()].filter(person=>person.unassigned).map(person=>person.id)
 return {projectId,held,notices:new Set(held?[]:scopes.filter((_,index)=>choices[index].results[0]?.enabled!==0).map(({event,channel})=>noticeKey(event,channel))),
  timed,calendars:new Map(calendars.results.map(row=>[String(row.id),calendarData(row)])),policies:policies.results.map(policyData),
  categories:new Map(statuses.results.map(row=>[String(row.id),String(row.category)])),undecided:working.filter(rule=>mailsCustomer(rule.definition)&&!timed.includes(rule)).length,
  nameOf:id=>id&&people.get(id)?.name||null,
  receivers(subject){
   for(const {definition} of published){
    if(definition.kind!=='routing')continue
    if(!decidable(definition))return null
    if(!evaluateConditions({subject,status_id:'new',status_category:'new',channel:ticketChannel},definition.conditions).matched)continue
    const {strategy,user_id,group_id,skills}=definition.routing!,group=group_id?inGroup(group_id):null,may=(id:string)=>{const person=people.get(id);return !!person?.routes&&skills.every(skill=>person.skills.includes(skill))&&(!group||group.includes(id))}
    return {rule:definition.name,free:names((strategy==='named'?[user_id!]:group??[...people.keys()]).filter(may).filter(id=>people.get(id)!.hears)),others:names([...group??[],...listeners])}
   }
   return {rule:null,free:[],others:names(listeners)}
  }}
}
