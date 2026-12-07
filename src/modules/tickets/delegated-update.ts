import type {Env} from '../../platform/env'
import type {V2Grant} from '../../edition/agent-door/effect-authority'
import {conversationHasMessages} from '../management/inbox-visible'
import {contactAvailableSql} from '../conversations/contact-privacy'
import {evidenceUnavailable,planUpdateRules} from '../workflows/delegated-rule-plan'
import type {WorkflowGuard} from '../workflows/actions'
import {priorityCustodySql} from './delegated-visibility'
import {priorities} from './model'

export const delegatedUpdate=Symbol('reviewed delegated ticket update')
export type UpdateInput={id:string;version:number;subject?:string;priority?:string}
const columns=['id','project_id','ticket_version','revision','last_message_id','updated_at','subject','priority','status_id','status_category','channel','brand_id','group_id','assigned_to','requester_id','contact_id','resolved_at'] as const
const quietTicket=`c.last_message_id IS NOT NULL AND c.status_category NOT IN ('solved','closed')
 AND c.contact_id=c.requester_id AND c.brand_id=c.project_id AND c.resolved_at IS NULL
 AND ${conversationHasMessages()} AND ${contactAvailableSql()}
 AND NOT EXISTS(SELECT 1 FROM contact_erasures WHERE project_id=c.project_id AND contact_id=c.contact_id)
 AND NOT EXISTS(SELECT 1 FROM move_in_native_fences WHERE project_id=c.project_id AND conversation_id=c.id)
 AND NOT EXISTS(SELECT 1 FROM move_in_conversations WHERE project_id=c.project_id AND conversation_id=c.id AND vendor<>'mailbox')
 AND NOT EXISTS(SELECT 1 FROM reporting_legacy_conversations WHERE project_id=c.project_id AND conversation_id=c.id)
 AND NOT EXISTS(SELECT 1 FROM conversation_followers WHERE conversation_id=c.id)
 AND NOT EXISTS(SELECT 1 FROM sla_policies WHERE project_id=c.project_id AND active=1)
 AND NOT EXISTS(SELECT 1 FROM ticket_sla_state WHERE project_id=c.project_id AND conversation_id=c.id)
 AND NOT EXISTS(SELECT 1 FROM sla_alerts WHERE project_id=c.project_id AND conversation_id=c.id AND state='open')
 AND NOT EXISTS(SELECT 1 FROM workflow_events WHERE project_id=c.project_id AND conversation_id=c.id AND state='pending')
 AND NOT EXISTS(SELECT 1 FROM workflow_runs WHERE project_id=c.project_id AND conversation_id=c.id AND state IN ('running','pending'))
 AND NOT EXISTS(SELECT 1 FROM workflow_time_state WHERE project_id=c.project_id AND conversation_id=c.id AND eligible=1)
 AND NOT EXISTS(SELECT 1 FROM workflow_schedules WHERE project_id=c.project_id AND conversation_id=c.id AND state IN ('pending','sending'))`

export async function prepareDelegatedUpdate(env:Env,projectId:string,input:UpdateInput){
 if(!input||Object.keys(input).some(k=>!['id','version','priority'].includes(k))||typeof input.id!=='string'||!input.id||
    !Number.isSafeInteger(input.version)||input.version<0||!priorities.some(p=>p===input.priority))
  evidenceUnavailable('The requested ticket update cannot be classified')
 const before=await env.DB.prepare(`SELECT ${columns.map(key=>'c.'+key).join(',')},${priorityCustodySql} custody FROM conversations c
  WHERE c.id=? AND c.project_id=? AND c.ticket_version=? AND ${quietTicket}`).bind(input.id,projectId,input.version).first<Record<string,any>>()
 if(!before)evidenceUnavailable('Ticket frontier, activity or downstream work prevents a complete update plan')
 const after={...before,subject:before.subject,priority:input.priority!}
 const changed=before.priority!==after.priority
 const historical=before.custody==='mailbox-history'
 const {guards:workflowGuards,rules,notices,digests,rulesDigest}=await planUpdateRules(env,projectId,before,after,changed,historical)
 if(changed&&before.custody==='shared')evidenceUnavailable('The customer-readable ticket has additional company viewers')
 if(changed&&before.custody==='requester'&&!notices.some(n=>n.notice.recipients.some(r=>r.id===before.contact_id)))
  evidenceUnavailable('The customer-readable priority change requires an enumerated requester notice')
 const visibility=changed&&before.custody==='requester'
  ?{kind:'requester' as const,requesterId:String(before.contact_id),priority:{from:before.priority,to:after.priority}}
  :{kind:'internal' as const,custody:changed?before.custody:'no-change'}
 const ticketGuard:WorkflowGuard={sql:`EXISTS(SELECT 1 FROM conversations c WHERE c.project_id=? AND c.id=? AND (${quietTicket})
  AND ${columns.map(key=>'c.'+key+' IS ?').join(' AND ')} AND (${priorityCustodySql})=?)`,params:[projectId,input.id,...columns.map(key=>before[key]),before.custody]}
 const guards=[ticketGuard,...workflowGuards]
 // Read the complete set in one D1 snapshot. Each statement stays within D1's expression depth.
 const valid=await env.DB.batch(guards.map(g=>env.DB.prepare(`SELECT 1 WHERE (${g.sql})`).bind(...g.params)))
 if(valid.some(row=>!row.results.length))evidenceUnavailable('The ticket, workflow or audience changed while planning')
 const evidence={projectId,conversationId:input.id,version:input.version,revision:before.revision,lastMessageId:before.last_message_id,updatedAt:before.updated_at,visibility,
  before:{priority:before.priority,subject:before.subject},after:{priority:after.priority,subject:after.subject},rulesDigest,notices}
 const effects=[
  {kind:'internal' as const,write:'conversation-and-ticket-history',conversationId:input.id,before:evidence.before,after:evidence.after},
  ...notices.map(item=>({kind:'delivery' as const,customerRecipients:item.notice.recipients.length,...item}))
 ]
 return {evidence,effects,guards,rules,digests,changed}
}
export type ReviewedUpdate=Awaited<ReturnType<typeof prepareDelegatedUpdate>>&{grant:V2Grant;fingerprint:string;authorityGuards:WorkflowGuard[]}
