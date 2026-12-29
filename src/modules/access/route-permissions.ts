import {apiIntegrationRule} from '../api-integrations/permissions'
import {feedbackRouteRule} from '../feedback/permissions'
import {assuranceRouteRule} from '../assurance/permissions'
import {supportChannelRule} from '../support-channels/permissions'
import type {Permission} from './catalogue'
import {selfServiceRules} from './self-service-routes'
import {r4RouteRule} from './r4-route-permissions'

/**
 * Which permission each authenticated door needs, keyed by `METHOD registered-path`.
 * 'self' is the signed-in person's own account or reading; 'none' is a door a native
 * session never authorizes (public, visitor, device, API-token or platform-admin doors,
 * which keep their own authority). Built-in owner, admin and agent roles keep the
 * handlers' existing checks; this table narrows custom roles and collaborators. A
 * mutating door missing here is refused to a collaborator, and the identity journey
 * fails until it is classified.
 */
type Rule=Permission|'self'|'none'
const P='/api/management/projects/:projectId',D='/api/dashboard/projects/:projectId',C=`${D}/conversations/:conversationId`,K='/api/knowledge/:projectId',X='/api/customer-context/:projectId/:subjectId',L='/api/projects/:project'
const rules:Record<string,Rule>={
 'POST /auth/owner-signin':'none','POST /auth/business-open':'none','POST /auth/confirm':'none',
 'POST /api/rer/business-project':'integrations.install','GET /api/rer/business-project':'self',
 'POST /api/rer/cutover-status':'none',
 // Own account and sign-in
 'POST /auth/signout':'self','POST /api/identity/switch-project':'self','POST /api/identity/password':'self','POST /api/identity/accept-invitation':'self','DELETE /api/identity/session':'self',
 'PUT /api/management/profile':'self',[`POST ${P}/widget-owner-name`]:'self',[`PUT ${P}/agents/:userId/primary`]:'self',
 'POST /api/identity/two-factor/totp':'self','POST /api/identity/two-factor/totp/confirm':'self','POST /api/identity/two-factor/webauthn/options':'self','POST /api/identity/two-factor/webauthn':'self',
 'DELETE /api/identity/two-factor/factors/:factorId':'self','POST /api/identity/two-factor/recovery-codes':'self','POST /api/identity/two-factor/verify':'self','POST /api/identity/two-factor/assertion-options':'self','POST /api/identity/step-up':'self','POST /api/identity/step-up/email':'self',
 'POST /api/identity/password-reset':'members.manage',
 // Conversations
 'POST /api/conversations':'conversations.reply','POST /api/conversations/:id/messages':'conversations.reply','POST /api/conversations/:id/media':'conversations.reply',
 [`PUT ${C}`]:'conversations.manage',[`POST ${C}/actions`]:'conversations.manage',
 [`POST ${C}/notes`]:'conversations.notes',[`DELETE ${C}/notes/:noteId`]:'conversations.notes',
 [`GET ${C}/followers`]:'self',[`POST ${C}/follow`]:'conversations.follow',[`DELETE ${C}/follow`]:'conversations.follow',
 [`POST ${C}/participants`]:'conversations.manage',[`DELETE ${C}/participants/:participantId`]:'conversations.manage',
 [`POST ${C}/tags`]:'conversations.manage',[`DELETE ${C}/tags/:tagId`]:'conversations.manage',
 [`POST ${D}/media`]:'conversations.reply',
 'POST /api/ai-support/projects/:projectId/conversations/:conversationId/generations':'conversations.reply','POST /api/ai-support/projects/:projectId/generations/:id/cancel':'conversations.reply','POST /api/ai-support/projects/:projectId/conversations/:conversationId/suggestions':'conversations.reply',
 [`POST ${L}/conversations/:conversation/delegations`]:'conversations.reply',[`POST ${L}/conversations/:conversation/delegations/:job/cancel`]:'conversations.reply',[`POST ${L}/conversations/:conversation/delegations/:job/input`]:'conversations.reply',
 [`POST ${L}/conversations/:conversation/delegations/:job/result/draft`]:'conversations.reply',[`POST ${L}/conversations/:conversation/delegations/:job/result/replies/:proposal/send`]:'conversations.reply',[`POST ${L}/conversations/:conversation/delegations/:job/result/follow-up-actions/:proposal`]:'conversations.reply',
 // Customer context and contacts
 [`PUT ${X}/consent`]:'contacts.manage',[`POST ${X}/evidence`]:'contacts.manage',[`PUT ${X}/profiles/:type`]:'contacts.manage',[`POST ${X}/insights`]:'contacts.manage',[`POST ${X}/insights/:insightId/dismiss`]:'contacts.manage',[`PUT ${X}/monitoring`]:'contacts.manage',[`POST ${X}/generate/:kind`]:'contacts.manage',[`POST ${X}/jobs/:jobId/abandon`]:'contacts.manage',
 [`POST ${P}/contacts/:contactId/erase`]:'data.erase',
 // Production assistant traces contain provider usage and require report authority.
 'GET /api/ai-support/projects/:projectId/conversations/:conversationId/trace':'reports.view',
 'GET /api/ai-support/projects/:projectId/conversations/:conversationId/obligations':'conversations.manage',
 'POST /api/ai-support/projects/:projectId/conversations/:conversationId/obligations':'conversations.manage',
 'POST /api/ai-support/projects/:projectId/conversations/:conversationId/obligations/:id/accept':'conversations.manage',
 'GET /api/ai-support/projects/:projectId/procedures':'settings.manage',
 'GET /api/ai-support/projects/:projectId/procedures/:key/versions/:versionId/replay-preview':'settings.manage',
 'POST /api/ai-support/projects/:projectId/procedures/:key/versions':'settings.manage',
 'POST /api/ai-support/projects/:projectId/procedures/:key/releases':'settings.manage',
 'POST /api/ai-support/projects/:projectId/procedures/:key/releases/:releaseId/cohort':'settings.manage',
 'POST /api/ai-support/projects/:projectId/procedures/:key/releases/:releaseId/stop':'settings.manage',
 'POST /api/ai-support/projects/:projectId/procedures/:key/releases/:releaseId/revoke-tool':'settings.manage',
 'GET /api/ai-support/projects/:projectId/procedure-reports/:key':'reports.view',
 'POST /api/ai-support/projects/:projectId/procedure-reports/:key/cases/:resolutionId/review':'settings.manage',
 'POST /api/ai-support/projects/:projectId/procedures/:key/versions/:versionId/review':'settings.manage',
 'POST /api/ai-support/projects/:projectId/procedures/:key/releases/:releaseId/check-regression':'settings.manage',
 'GET /api/ai-support/projects/:projectId/procedures/:key/versions/:versionId/reviews':'settings.manage',
 'GET /api/knowledge/:projectId/gaps':'knowledge.edit',
 'GET /api/knowledge/:projectId/proposals':'knowledge.edit',
 'GET /api/knowledge/:projectId/proposals/sources':'knowledge.edit',
 'POST /api/knowledge/:projectId/proposals':'knowledge.edit',
 'POST /api/knowledge/:projectId/proposals/:id/reject':'knowledge.publish',
 'POST /api/knowledge/:projectId/proposals/:id/publish':'knowledge.publish',
 'POST /api/knowledge/:projectId/proposals/:id/analyze-corrections':'knowledge.edit',
 'POST /api/ai-support/projects/:projectId/conversations/:conversationId/obligations/:id/complete':'conversations.manage',
 // Knowledge
 [`GET ${K}/upgrade-report`]:'settings.manage',
 [`POST ${K}/references/insert`]:'knowledge.read',[`POST ${K}/references/preview`]:'knowledge.read',
 [`POST ${K}/articles`]:'knowledge.publish',[`DELETE ${K}/articles/:articleId`]:'knowledge.publish',[`PUT ${K}/articles/:articleId/categories`]:'knowledge.edit',[`PUT ${K}/articles/:articleId/order`]:'knowledge.edit',
 [`GET ${K}/categories/:categoryId/entitlements`]:'knowledge.publish',[`PUT ${K}/categories/:categoryId/entitlements`]:'knowledge.publish',[`POST ${K}/categories`]:'knowledge.edit',[`PUT ${K}/categories/:categoryId`]:'knowledge.edit',[`DELETE ${K}/categories/:categoryId`]:'knowledge.edit',
 [`POST ${K}/datasets`]:'knowledge.publish',[`PUT ${K}/datasets/:datasetId`]:'knowledge.publish',[`POST ${K}/datasets/:datasetId/crawl`]:'knowledge.publish',[`POST ${K}/datasets/:datasetId/refresh`]:'knowledge.publish',[`DELETE ${K}/datasets/:datasetId`]:'knowledge.publish',
 [`POST ${K}/import/:platform`]:'data.import',
 // Members and roles
 [`POST ${P}/agents`]:'members.manage',[`PUT ${P}/agents/:userId`]:'members.manage',[`DELETE ${P}/agents/:userId`]:'members.manage',
 [`DELETE ${P}/invitations/:invitationId`]:'members.manage',[`POST ${P}/invitations/:invitationId/link`]:'members.manage',[`POST ${P}/invitations/:invitationId/resend`]:'members.manage',
 [`POST ${P}/roles`]:'members.manage',[`PUT ${P}/roles/:roleId`]:'members.manage',[`DELETE ${P}/roles/:roleId`]:'members.manage',
 [`PUT ${P}/security`]:'members.manage',[`POST ${P}/agents/:userId/two-factor/reset`]:'members.manage',
 // Security log
 [`GET ${P}/audit`]:'audit.view',[`GET ${P}/audit/export`]:'data.export',[`PUT ${P}/audit/retention`]:'settings.manage',[`POST ${P}/audit/holds`]:'settings.manage',[`POST ${P}/audit/holds/:holdId/release`]:'settings.manage',
 // Reports
 [`GET ${D}/reports`]:'reports.view',
 [`GET ${D}/reports/team`]:'reports.view',
 [`GET ${D}/switch-on`]:'reports.view',
 [`GET ${D}/switch-on/on`]:'reports.view',
 [`GET ${D}/switch-on/:messageId/sources`]:'reports.view',
 [`PUT ${D}/switch-on/:messageId/outside`]:'conversations.reply',
 [`GET ${D}/report-schedules`]:'data.export',
 [`POST ${D}/report-schedules`]:'data.export',
 [`PATCH ${D}/report-schedules/:scheduleId`]:'data.export',
 [`DELETE ${D}/report-schedules/:scheduleId`]:'data.export',
 // Workspace settings
 'POST /api/management/projects':'settings.manage',[`GET ${P}/settings`]:'settings.manage',[`PUT ${P}/settings`]:'settings.manage',[`DELETE ${P}`]:'data.erase',
 [`PUT ${P}/appearance`]:'settings.manage',[`PUT ${P}/artwork`]:'settings.manage',[`PUT ${P}/widget-settings`]:'settings.manage',[`POST ${P}/widget-addresses`]:'settings.manage',[`DELETE ${P}/widget-addresses`]:'settings.manage',[`PUT ${P}/widget-campaigns/:campaignId`]:'settings.manage',[`PUT ${P}/availability`]:'settings.manage',[`PUT ${P}/ai`]:'settings.manage',
 [`POST ${P}/brand-media`]:'settings.manage',[`POST ${P}/activation/check`]:'settings.manage',[`POST ${P}/activation/skip`]:'settings.manage',[`POST ${P}/activation/local-trial`]:'settings.manage',[`POST ${P}/activation/test-mail`]:'settings.manage',
 [`POST ${P}/email-settings/managed/reconcile`]:'settings.manage',[`POST ${P}/email-settings/managed/retry`]:'settings.manage',
 [`PUT ${P}/email-settings`]:'settings.manage',[`PUT ${P}/email-settings/agent-mail`]:'settings.manage',[`POST ${P}/email-settings/test`]:'settings.manage',[`POST ${P}/inbound-emails/:messageId/reconcile`]:'conversations.manage',
 'POST /api/site-preview/projects/:projectId/brand-image-generations':'settings.manage','POST /api/site-preview/projects/:projectId/brand-assets':'settings.manage','PUT /api/site-preview/projects/:projectId/brand-assets/:id/publish':'settings.manage','POST /api/site-preview/projects/:projectId/preview':'settings.manage',
 'POST /api/projects/:projectId/procedures/:key/versions':'settings.manage',
 'POST /api/projects/:projectId/procedures/:key/versions/:versionId/simulations':'settings.manage',
 'POST /api/projects/:projectId/procedures/:key/versions/:versionId/release':'settings.manage',
 'POST /api/training/projects/:project/runs':'settings.manage','POST /api/training/projects/:project/runs/:run/cancel':'settings.manage','POST /api/training/synthetic-workspace':'settings.manage',
 // Integrations and credentials
 [`POST ${P}/connections/tokens`]:'integrations.install',[`PATCH ${P}/connections/tokens/:id`]:'integrations.install',[`POST ${P}/connections/tokens/:id/rotate`]:'integrations.install',[`DELETE ${P}/connections/tokens/:id`]:'integrations.install',
 [`POST ${P}/connections/webhooks`]:'integrations.install',[`DELETE ${P}/connections/webhooks/:id`]:'integrations.install',[`POST ${P}/connections/webhooks/:id/test`]:'integrations.install',
 [`POST ${P}/connections/slack`]:'integrations.install',[`DELETE ${P}/connections/slack/:id`]:'integrations.install',[`POST ${P}/connections/slack/:id/test`]:'integrations.install',
 [`POST ${P}/connections/deliveries/:id/resend`]:'integrations.install',
 [`PUT ${P}/github`]:'integrations.install',[`POST ${P}/github/connect`]:'integrations.install',[`DELETE ${P}/github`]:'integrations.install',
 [`POST ${L}/local-agents/pairings`]:'integrations.install',[`DELETE ${L}/local-agents/:device`]:'integrations.install',[`PUT ${L}/local-agents/:device/settings`]:'integrations.install',
 [`POST ${L}/local-agent-authorizations/decision`]:'integrations.install',[`DELETE ${L}/local-agent-grants/:grant`]:'integrations.install',
 'POST /delegation/authorize':'integrations.install','POST /delegation/settings/revoke':'integrations.install','POST /delegation/settings/clients':'integrations.install',
 // Move in
 'PUT /api/move-in/projects/:projectId/legacy-import/:sha/manifest':'data.import',
 'PUT /api/move-in/projects/:projectId/legacy-import/:sha/files/:file':'data.import',
 'GET /api/move-in/projects/:projectId/legacy-import/:sha/status':'data.import',
 'POST /api/move-in/projects/:projectId/legacy-import/:sha/start':'data.import',
 'POST /api/move-in/projects/:projectId/legacy-import/:sha/resume':'data.import',
 'POST /api/move-in/projects/:projectId/legacy-import/:sha/stop':'data.import',
 'GET /api/move-in/projects/:projectId/legacy-import/:sha/result':'data.import',
 'GET /api/move-in/projects/:projectId/legacy-import':'data.import',
 'GET /api/move-in/projects/:projectId/legacy-import/:sha/adoption':'data.import',
 'POST /api/move-in/projects/:projectId/legacy-import/:sha/adoption/approve':'data.import',
 'POST /api/move-in/projects/:projectId/legacy-import/:sha/discard':'data.import',
 'POST /api/move-in/projects/:projectId/legacy-import/:sha/cleanup-v1':'data.import',
 'POST /api/move-in/projects/:projectId/business-imports':'data.import',
 'POST /api/move-in/projects/:projectId/imports':'data.import','POST /api/move-in/projects/:projectId/imports/:runId/apply':'data.import','POST /api/move-in/projects/:projectId/imports/:runId/resume':'data.import','POST /api/move-in/projects/:projectId/imports/:runId/undo':'data.import',
 'POST /api/move-in/projects/:projectId/imports/:runId/discard':'data.import',
 'POST /api/move-in/projects/:projectId/imports/:runId/review-again':'data.import',
 'POST /api/move-in/projects/:projectId/zendesk/connect':'data.import','DELETE /api/move-in/projects/:projectId/zendesk/connection':'data.import','POST /api/move-in/projects/:projectId/zendesk/pulls':'data.import','POST /api/move-in/projects/:projectId/zendesk/pulls/:pullId/approve':'data.import','POST /api/move-in/projects/:projectId/zendesk/pulls/:pullId/resume':'data.import','POST /api/move-in/projects/:projectId/zendesk/attachments':'data.import','POST /api/move-in/projects/:projectId/zendesk/attachments/:runId/resume':'data.import','POST /api/move-in/projects/:projectId/zendesk/pulls/:pullId/abandon':'data.import',
 'POST /api/outside-desk/projects/:projectId/freshdesk/reviewer':'data.import','PUT /api/outside-desk/projects/:projectId/freshdesk/reviewer':'data.import',
 'POST /api/outside-desk/hook/:token':'none','POST /api/outside-desk/projects/:projectId/zendesk/connect':'data.import','POST /api/outside-desk/projects/:projectId/freshdesk/connect':'data.import','DELETE /api/outside-desk/projects/:projectId':'data.import','PUT /api/outside-desk/projects/:projectId/name':'data.import','POST /api/outside-desk/projects/:projectId/hook':'data.import','POST /api/outside-desk/projects/:projectId/look':'data.import','POST /api/outside-desk/projects/:projectId/rules':'data.import','DELETE /api/outside-desk/projects/:projectId/rules/:id':'data.import',
 'POST /api/move-in/projects/:projectId/imports/:runId/ownership/preview':'data.import','POST /api/move-in/projects/:projectId/imports/:runId/ownership/apply':'data.import',
 'GET /api/move-in/projects/:projectId/cutover':'data.import','POST /api/move-in/projects/:projectId/cutover/steps':'data.import',
 // Doors with their own authority
 // Recovery doors enforce their own HMAC, primary proof or scoped capability;
 // workspace approval additionally requires the live native owner and factor.
 'POST /api/identity/owner-recovery/custody':'none',
 'POST /api/identity/owner-recovery/challenge':'none',
 'POST /api/identity/owner-recovery/authorize':'none',
 'POST /api/identity/owner-recovery/account/request':'none',
 'POST /api/identity/owner-recovery/account/approve':'none',
 'POST /api/identity/owner-recovery/enrol/totp':'none',
 'POST /api/identity/owner-recovery/enrol/passkey-options':'none',
 'POST /api/identity/owner-recovery/complete':'none',
 'POST /api/identity/owner-recovery/cancel':'none',
 'POST /auth/bootstrap':'none','POST /auth/owner-claim':'none','POST /api/identity/login':'none','POST /api/identity/accept-token':'none','POST /api/identity/forgot-password':'none','POST /api/identity/widget/session':'none','POST /api/identity/register':'none','POST /api/identity/verify-email':'none','POST /api/identity/bootstrap':'none','POST /api/identity/link-status':'none','POST /api/identity/email-change/status':'none','POST /api/identity/email-change/confirm':'none','POST /api/identity/magic-link':'none','POST /api/identity/magic-link/consume':'none','POST /api/identity/owner-recovery':'none',
 'POST /api/conversations/:id/widget-events':'none','POST /api/integrations/email/rer/v1/inbound':'none','POST /api/integrations/email/inbound':'none','POST /api/integrations/email/resend/events':'none','POST /api/integrations/email/sendgrid/inbound':'none','POST /api/integrations/email/mailgun/inbound':'none','POST /api/dashboard/demo-inbox':'none',
 'POST /api/delegation/v1/token':'none','POST /api/delegation/v1/effects':'none','POST /api/delegation/v1/revoke':'none',
 'POST /api/local-agents/pair':'none','POST /api/local-agents/heartbeat':'none','POST /api/local-agents/device-authorizations':'none','POST /api/local-agents/device-authorizations/token':'none','POST /api/local-agents/task-sessions':'none','POST /api/local-agents/claim':'none','POST /api/local-agents/jobs/:job/progress':'none','POST /api/local-agents/jobs/:job/result':'none','POST /api/local-agents/jobs/:job/attachments':'none',
}
// Resource routes are mounted under both /api/management and /api/dashboard.
for(const [kind,rule] of [['ais','settings.manage'],['macros','settings.manage'],['plugins','settings.manage'],['contacts','contacts.manage']] as const)for(const base of [P,D]){
 rules[`POST ${base}/${kind}`]=rule;rules[`PUT ${base}/${kind}/:resourceId`]=rule;rules[`DELETE ${base}/${kind}/:resourceId`]=kind==='contacts'?'data.erase':rule
}
for(const base of [P,D])for(const method of ['PUT','DELETE'])rules[`${method} ${base}/contacts/:contactId/do-not-write`]='contacts.manage'
for(const base of [P,D]){rules[`PUT ${base}/agents/:userId`]='members.manage';rules[`DELETE ${base}/agents/:userId`]='members.manage';rules[`POST ${base}/agents/:userId/erase`]='data.erase';rules[`POST ${base}/plugins/:pluginId/:direction`]='settings.manage'}
// Ticket configuration follows existing settings authority; personal views are
// self-owned and their handlers separately guard shared definitions.
for(const base of [P,D]){
 rules[`GET ${base}/triage-settings`]='self'
 rules[`PUT ${base}/triage-settings`]='settings.manage'
 rules[`GET ${base}/conversations/:conversationId/triage`]='self'
 rules[`PATCH ${base}/conversations/:conversationId/triage`]='conversations.manage'
 rules[`GET ${base}/ticket-settings`]='self'
 rules[`GET ${base}/ticket-problem-search`]='conversations.manage'
 rules[`GET ${base}/ticket-merge-search`]='conversations.manage'
 rules[`GET ${base}/conversations/:conversationId/ticket`]='self'
 rules[`PATCH ${base}/conversations/:conversationId/ticket`]='conversations.manage'
 for(const method of ['GET','PATCH'])rules[`${method} ${base}/conversations/:conversationId/ticket/problem`]='conversations.manage'
 for(const action of ['incidents/preview','incidents/apply','solve/preview','solve/apply','suggestions/preview','suggestions/confirm','suggestions/reject'])rules[`POST ${base}/conversations/:conversationId/ticket/problem/${action}`]='conversations.manage'
 rules[`GET ${base}/conversations/:conversationId/ticket/problem/solve/:previewId`]='conversations.manage'
 rules[`GET ${base}/conversations/:conversationId/timer`]='conversations.manage'
 for(const action of ['start','stop','adjust'])rules[`POST ${base}/conversations/:conversationId/timer/${action}`]='conversations.manage'
 for(const kind of ['statuses','fields','groups']){
  rules[`GET ${base}/ticket-${kind}`]='self'
  if(kind==='fields')rules[`GET ${base}/ticket-fields/:id/versions`]='settings.manage'
  rules[`POST ${base}/ticket-${kind}`]='settings.manage'
  rules[`PATCH ${base}/ticket-${kind}/:id`]='settings.manage'
  rules[`DELETE ${base}/ticket-${kind}/:id`]='settings.manage'
 }
 rules[`GET ${base}/ticket-views`]='self'
 rules[`GET ${base}/ticket-views/:viewId`]='self'
 rules[`POST ${base}/ticket-views`]='self'
 rules[`PUT ${base}/ticket-views/:viewId`]='self'
 rules[`DELETE ${base}/ticket-views/:viewId`]='self'
 for(const action of ['preview','apply'])rules[`POST ${base}/tickets/bulk/${action}`]='conversations.manage'
}


for(const base of [P,D]){
 for(const path of ['workflow-calendars','sla-policies','workflow-rules']){
  rules[`POST ${base}/${path}`]='settings.manage';rules[`PATCH ${base}/${path}/:id`]='settings.manage';
 }
 rules[`POST ${base}/workflow-runs/:runId/reconcile`]='settings.manage'
 for(const action of ['preview','publish','pause','cancel'])rules[`POST ${base}/workflow-rules/:id/${action}`]='settings.manage'
 rules[`PUT ${base}/routing-operators`]='settings.manage'
 rules[`PATCH ${base}/sla-alerts/:id/ack`]='conversations.manage'
 rules[`POST ${base}/workflow-schedules`]='self'
 rules[`PATCH ${base}/workflow-schedules/:id`]='self'
 rules[`POST ${base}/workflow-clock`]='settings.manage'
}

for(const base of [P,D]){
 for(const kind of ['companies','company-fields']){
  const rule=kind==='companies'?'contacts.manage':'settings.manage'
  rules[`GET ${base}/${kind}`]=rule
  rules[`POST ${base}/${kind}`]=rule
 }
 for(const tail of ['', '/preview'])rules[`POST ${base}/contacts/:contactId/identity-links${tail}`]='contacts.manage'
 rules[`GET ${base}/contacts/:contactId/identity-links`]='contacts.manage'
 rules[`GET ${base}/companies/:companyId`]='contacts.manage'
 rules[`PATCH ${base}/companies/:companyId`]='contacts.manage'
 for(const method of ['PUT','DELETE'])rules[`${method} ${base}/companies/:companyId/members/:contactId`]='contacts.manage'
 for(const tail of ['merge/preview','merge','history/:historyId/undo'])rules[`POST ${base}/companies/:companyId/${tail}`]='contacts.manage'
 for(const method of ['PATCH','DELETE'])rules[`${method} ${base}/company-fields/:fieldId`]='settings.manage'
 for(const tail of ['preview',':runId/apply',':runId/undo'])rules[`POST ${base}/customer-imports/${tail}`]='data.import'
 rules[`GET ${base}/customer-imports/:runId`]='data.import'
}

for(const base of [P,D]){
 for(const method of ['PUT','DELETE'])rules[`${method} ${base}/crm/hubspot`]='integrations.install'
 for(const method of ['PUT','DELETE'])rules[`${method} ${base}/crm/hubspot/contacts/:contactId`]='integrations.install'
 rules[`POST ${base}/crm/hubspot/contacts/:contactId/refresh`]='integrations.install'
 rules[`GET ${base}/crm/hubspot`]='contacts.manage'
 // CRM handlers resolve current inbox authority and ticket scope for cached reads.
 rules[`GET ${base}/crm/hubspot/contacts/:contactId`]='self'
 rules[`GET ${base}/conversations/:conversationId/crm`]='self'
 rules[`POST ${base}/conversations/:conversationId/crm/refresh`]='integrations.install'
 // Facts from other tools follow the ticket they are shown beside.
 rules[`GET ${base}/conversations/:conversationId/facts`]='self'
 for(const path of ['contacts/:contactId/facts','facts/waiting'])rules[`GET ${base}/${path}`]='contacts.manage'
 for(const method of ['PATCH','DELETE'])rules[`${method} ${base}/facts/:factId`]='contacts.manage'
}

const prefixes=['/api/v1/','/api/management/admin/']
for(const base of [P,D]){
 rules[`POST ${base}/tickets`]='conversations.reply'
 rules[`GET ${base}/tickets/channels`]='conversations.reply'
 rules[`GET ${base}/tickets/channels/:connectionId/templates`]='conversations.reply'
 for(const suffix of ['notices/preview','notices'])rules[`POST ${base}/tickets/${suffix}`]='conversations.reply'
}
for(const action of ['connect','imap'])rules[`POST ${P}/mailboxes/${action}`]='integrations.install'
rules[`POST ${P}/mailboxes`]='integrations.install'
rules[`GET ${P}/mailboxes/:mailboxId/history/folders`]='integrations.install'
rules[`PATCH ${P}/mailboxes/:mailboxId`]='settings.manage'
rules[`DELETE ${P}/mailboxes/:mailboxId`]='integrations.install'
for(const action of ['reconnect','aliases','poll','answered','backfill','live','history'])rules[`POST ${P}/mailboxes/:mailboxId/${action}`]='integrations.install'
rules[`DELETE ${P}/mailboxes/:mailboxId/aliases/:alias`]='integrations.install'
rules[`PUT ${P}/mailboxes/:mailboxId/signatures/:agentId`]='settings.manage'
rules[`POST ${P}/suspended/:id/recover`]='conversations.manage'
rules[`DELETE ${P}/suspended/:id`]='conversations.manage'
rules[`POST ${P}/sender-rules`]='settings.manage'
export function routeRule(method:string,path:string):Rule|undefined{
 const owned=apiIntegrationRule(method,path)??feedbackRouteRule(method,path)??assuranceRouteRule(method,path)
 if(owned)return owned
 if(path==='/api/voice/hooks/:numberId')return 'none'
 if(path.startsWith('/api/voice/projects/:projectId/')){
  if(path.endsWith('/report'))return 'reports.view'
  if(path.endsWith('/context-link')||path.endsWith('/context-candidates'))return 'contacts.manage'
  if(path.endsWith('/withdraw'))return 'conversations.manage'
  if(path.includes('/conversations/'))return method==='GET'?'conversations.manage':'conversations.reply'
  return 'integrations.install'
 }
 if(path==='/api/mobile/v1/devices'||path==='/api/mobile/v1/devices/:deviceId')return 'self'
 if(path.startsWith('/api/mobile/v1/'))return 'none'
 if(path==='/api/escalations/webhooks/:connectionId'||path==='/api/escalations/attachments/:token')return 'none'
 if(path.startsWith('/api/escalations/projects/:projectId/')){
  if(method==='GET')return 'self'
  if(path.endsWith('/connections'))return 'integrations.install'
  if(path.endsWith('/send'))return 'conversations.reply'
  return 'conversations.manage'
 }
 // Internal knowledge GETs never inherit the permissive unclassified-read default.
 if(method==='GET'&&path.startsWith('/api/knowledge/:projectId/')){
  if(path==='/api/knowledge/:projectId/articles'||/\/articles\/:articleId\/(history|translations\/:locale)$/.test(path))return 'knowledge.read'
  return rules[`${method} ${path}`]??selfServiceRules[`${method} ${path}`]??'knowledge.edit'
 }
 if(prefixes.some(prefix=>path.startsWith(prefix)))return 'none'
 return supportChannelRule(method,path)??r4RouteRule(method,path)??rules[`${method} ${path}`]??selfServiceRules[`${method} ${path}`]
}
