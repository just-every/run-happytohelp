import {surveyInspection} from '../../outcomes/survey-notices'
import {surveySigningConfigured} from '../../outcomes/survey-links'
import {workflowActivity,claimActivity,publishedActions} from './notice-activity'
import type {Actor,Env} from '../../../platform/env'
import {demoMode} from '../../../demo/mode'
import {emailMode} from '../email-provider'
import {rerMail} from '../rer-mail-contract'
import {defaultTriggers,type CustomerEvent} from './templates'
import {controlSql,initialControl,noticeHolder,type NoticeControl} from './control'

type Scope={event:CustomerEvent;channel:string;brand_id:string;enabled:number}
export const noticeChannels=['*','email','widget','form','api']
// At equal specificity channel wins. Use this order for preview and dispatch.
export const scopeOrder="(channel<>'*')+(brand_id<>'*') DESC,channel DESC,brand_id DESC"
export const selectedTriggerSql=`SELECT * FROM notification_triggers WHERE project_id=? AND event=?
 AND channel IN ('*',?) AND brand_id IN ('*',?) ORDER BY ${scopeOrder} LIMIT 1`

export const noticeLimits=[
 'Effective choices account for the hold. Mail readiness is separate. This check does not test live routing or delivery.',
 'Any inbound email on the ticket selects the email channel, even on a widget thread. Missing brands use this workspace. Wildcards cover the remaining cases.',
 'The most specific match wins. Channel beats brand on a tie. With no match the built-in choice is on.',
 'On permits one notice per ticket for the first customer message or first resolution. Actual attempts depend on mail settings, template values and an eligible requester or proven participant. Machine mail, suspended intake, imports and merges are excluded.',
 'Pending outbox messages include other work. A claimed notice may be in flight or interrupted. Uncertain outcomes require reconciliation and never retry automatically.',
 'Holding skips unclaimed work through restore, even with delayed processing or a later eligible address. Already claimed work may still finish. Claims and provider acceptance do not prove delivery.',
 'Restore keeps edits and new overrides without sending or replaying anything. Only a first request or resolution after the cutoff can qualify, including the first resolution of an older ticket.',
 'The first hold also covers the away message and the rating request in chat, shown under chat. A hold placed before HappyToHelp could do that covers only the two emails (chat.covered is false). Restore it and hold again to cover all four. A customer who writes after restore can get the away message; a chat solved during the hold is never asked for a rating.',
 'The three holds are independent. Workflow skips explicit customer actions and continues the rule. A status change alone can trigger solved mail and a separate survey.',
 'Published actions still depend on matching conditions, ticket state, authority, audience and transport. Pending events may never match. Unqueued actions have no notice record yet. Sending can mean interrupted or in flight.',
 'Survey email requires an enabled, live resolution cycle with fresh proven customer input, no response or opt-out, a valid address, application origin, signing and mail. Pending includes invitations awaiting suppression or cancellation. Widget ratings and messaging channels are separate.',
 'Recorded recipient counts can be incomplete. Missing or erased evidence leaves attempts unknown. Even a failed workflow can have accepted mail. Check the transport separately.',
 'Inbound routing, staff mail, replies, participant copies of messages, scheduled replies and scripts remain outside these holds.',
]

export async function inspectNotices(env:Env,actor:Actor,agent?:string,consent?:string){
 const project=actor.projectId
 const [settings,choices,counts,activity,rules,notifications,queue,surveys]=await env.DB.batch<Record<string,unknown>>([
  env.DB.prepare(`SELECT ${controlSql('automatic')} control,${controlSql('workflow')} workflow,${controlSql('survey')} survey,
   coalesce(json_extract(settings_json,'$.away_reply_enabled'),1) away_on,coalesce(json_extract(settings_json,'$.csat_widget_enabled'),1) rating_on,
   e.is_enabled, e.inbound_address IS NOT NULL inbound, r.state='active' active,r.route_active
   FROM (SELECT ? project_id) p LEFT JOIN project_settings USING(project_id) LEFT JOIN email_settings e USING(project_id) LEFT JOIN rer_mailboxes r USING(project_id)`).bind(project),
  env.DB.prepare(`SELECT event,channel,brand_id,enabled FROM notification_triggers WHERE project_id=? ORDER BY event,${scopeOrder}`).bind(project),
  claimActivity(env.DB,project),
  env.DB.prepare(`SELECT
    (SELECT count(*) FROM conversation_outbox WHERE project_id=p.id AND delivered_at IS NULL) pending_outbox_messages,
    (SELECT count(*) FROM conversation_outbox o JOIN messages m ON m.id=o.message_id
     WHERE o.project_id=p.id AND o.delivered_at IS NULL AND m.actor_role='contact'
     AND m.id=(SELECT first.id FROM messages first WHERE first.conversation_id=o.conversation_id AND first.project_id=p.id
      AND first.actor_role='contact' ORDER BY first.revision,first.id LIMIT 1)
     AND NOT EXISTS(SELECT 1 FROM notification_trigger_claims n WHERE n.conversation_id=o.conversation_id
      AND n.project_id=p.id AND n.event='request_received')) pending_unclaimed_first_messages,
    (SELECT count(*) FROM mailbox_connections WHERE project_id=p.id AND status='connected') connected_mailboxes,
    EXISTS(SELECT 1 FROM csat_settings WHERE project_id=p.id AND enabled=1) surveys_enabled,
    (SELECT count(*) FROM csat_surveys WHERE project_id=p.id AND state IN ('pending','sending')) open_surveys,
    (SELECT count(*) FROM workflow_notifications WHERE project_id=p.id AND state IN ('pending','sending')) open_workflow_notices,
    (SELECT count(*) FROM workflow_schedules WHERE project_id=p.id AND kind='reply' AND state IN ('pending','sending')) open_scheduled_replies
    FROM projects p WHERE id=?`).bind(project),
  ...workflowActivity(env.DB,project),
  surveyInspection(env.DB,project,Date.now()),
 ])
 const row=settings.results[0],holder=await noticeHolder(actor,agent,consent)
 const status=(raw:unknown)=>{
  const c:NoticeControl=raw?JSON.parse(String(raw)):initialControl
  const owned=c.held&&c.holder===holder
  return {revision:c.revision,held:c.held,through:c.through??null,owned,can_restore:owned||c.held&&!agent&&actor.role==='owner'}
 }
 const control=status(row.control),workflow=status(row.workflow),survey=status(row.survey)
 const claims=(key:string)=>counts.results.filter(r=>r.family===key).map(({family,...result})=>result)
 const scopes=choices.results as Scope[]
 const managed=rerMail(env)
 const mail={mode:demoMode(env)?'demo':emailMode(env),managed,workspace_enabled:row.is_enabled!==0,
  inbound_gateway_configured:!!env.INBOUND_EMAIL_TOKEN,inbound_address_set:!!row.inbound,managed_active:managed&&!!row.active,managed_route_active:managed&&!!row.route_active}
 const events=defaultTriggers.map(base=>{
  const stored=scopes.filter(scope=>scope.event===base.event)
  const channels=[...new Set([...noticeChannels,...stored.map(r=>r.channel)])]
  const brands=[...new Set(['*',project,...stored.map(r=>r.brand_id)])]
  const effective=channels.flatMap(channel=>brands.map(brand_id=>{
   const match=stored.find(s=>(s.channel==='*'||s.channel===channel)&&(s.brand_id==='*'||s.brand_id===brand_id))
   const choice=match??base
   return {channel,brand_id,source:match?'stored':'implicit',source_channel:choice.channel,source_brand_id:choice.brand_id,
    configured:!!choice.enabled,effective:!control.held&&!!choice.enabled}
  }))
  const summary=effective.every(r=>r.effective)?'all_on':effective.some(r=>r.effective)?'mixed':'all_off'
  return {event:base.event,stored,effective,summary,claims:claims(base.event)}
 })
 const held:NoticeControl=row.control?JSON.parse(String(row.control)):initialControl,chatHeld=held.held&&!!held.chat
 const chat={covered:!held.held||chatHeld,away_reply:{configured:!!row.away_on,effective:!!row.away_on&&!chatHeld},chat_rating:{configured:!!row.rating_on,effective:!!row.rating_on&&!chatHeld}}
 const invitations=surveys.results[0]
 return {project_id:project,...control,mail,events,chat,activity:activity.results[0],limits:noticeLimits,
  workflow:{...workflow,rules:rules.results.map(r=>publishedActions(r,workflow.held,events.some(e=>e.event==='ticket_solved'&&e.summary!=='all_off'))),
   ...queue.results[0],notifications:notifications.results,claims:claims('workflow')},
  survey:{...survey,...invitations,effective:!!invitations.enabled&&!survey.held,signing_configured:surveySigningConfigured(env),origin_configured:!!env.APP_ORIGIN}}
}
