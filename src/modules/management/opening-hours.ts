import type {Env} from '../../platform/env'
import {calendarData,type WorkflowCalendar} from '../workflows/calendars'
import {policyData,policyMatches} from '../workflows/sla-policy'

/** The business calendar that governs ordinary widget intake, or null. Before the visitor has a ticket, that is the one of the first
 * active SLA policy that matches. Ticket-specific plan/form/field policies do not apply. */
export async function governingCalendar(env:Env,projectId:string):Promise<WorkflowCalendar|null>{
 const policies=(await env.DB.prepare('SELECT p.* FROM sla_policies p JOIN workflow_calendars cal ON cal.project_id=p.project_id AND cal.id=p.calendar_id WHERE p.project_id=? AND p.active=1 AND cal.active=1 ORDER BY p.position,p.id').bind(projectId).all<any>()).results.map(policyData)
 const policy=policies.find(policy=>policyMatches(policy,{project_id:projectId,brand_id:projectId,channel:'widget',priority:'normal',fields:{}},{}))
 const row=policy&&await env.DB.prepare('SELECT * FROM workflow_calendars WHERE project_id=? AND id=? AND active=1').bind(projectId,policy.calendar_id).first<any>()
 return row?calendarData(row):null
}
const time=/^\d{2}:\d{2}$/
/** The opening hours the owner has set, from that calendar or from the weekly schedule, or null where there are none. */
export async function openingHours(env:Env,projectId:string):Promise<WorkflowCalendar|null>{
 const calendar=await governingCalendar(env,projectId)
 if(calendar)return calendar
 const settings=JSON.parse(await env.DB.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(projectId).first<string>('settings_json')??'{}'),{days,time_from:start,time_to:end}=settings.availability_schedule??{}
 if(!settings.is_availability_schedule_enabled||!Array.isArray(days)||!days.length||!time.test(start)||!time.test(end)||end<=start)return null
 // The schedule names Sunday 7, or 0 in an imported one. A calendar names it 0.
 const weekly=[...new Set(days.map(day=>Number(day)%7))].sort((a,b)=>a-b).map(day=>({day,start,end}))
 return {id:'schedule',name:'',timezone:settings.timezone||'UTC',weekly,holidays:'none',closures:[],active:true}
}
const names=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
/** Those hours in one line, such as “Monday, Tuesday 09:00 to 17:00 (Europe/Berlin)”. */
export function hoursInWords({name,weekly,timezone,holidays,closures}:WorkflowCalendar){
 const days=new Map<string,number[]>()
 for(const {day,start,end} of weekly){const at=`${start} to ${end}`;days.set(at,[...days.get(at)??[],day])}
 const off=[...holidays==='us_federal'?['US federal holidays']:[],...closures.length?['the closed dates']:[]]
 return `${name?`${name}: `:''}${[...days].map(([at,on])=>`${on.sort((a,b)=>(a||7)-(b||7)).map(day=>names[day]).join(', ')} ${at}`).join('; ')} (${timezone.replaceAll('_',' ')}${off.length?`, without ${off.join(' and ')}`:''})`
}
