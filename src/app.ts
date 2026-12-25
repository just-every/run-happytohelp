import {packageInRoutes} from './modules/legacy-import/package-in/routes'
import {handleImportDoor} from './modules/move-in/door'
import {businessProject} from './edition/agent-door/project.ts'
import {ownerClaimStatus} from './edition/agent-door/owner-claim-status'
import {asksOwnerAddress,withOwnerAddress} from './platform/owner-address'
import {OWNER_CLAIM_STATUS_PATH} from './vendor/owner-claim-base/foundation/runtime/owner-claim-status'
import {cutoverStatus} from './modules/cutover-status/routes'
import {isAgentPath} from './edition/agent-door/path'
import {helpscoutWebhooks} from './modules/api-integrations/helpscout'
import {assuranceRoutes} from './modules/assurance/routes'
import {channels} from './modules/support-channels/routes'
import {mobileRoutes} from './modules/mobile/routes'
import {knowledgeHttpDoor} from './modules/knowledge/http-door'
import {api as scopedApi} from './modules/api-integrations/routes'
import {integrationSettings} from './modules/api-integrations/settings'
import { notFoundResponse, rejectedResponse } from './base/rejected-response'
import { deploymentHealth } from './base/deployment-health'
import { release } from './platform/release'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { TrieRouter } from 'hono/router/trie-router'
import type { AppEnv } from './platform/env'
import { projectCors } from './platform/cors'
import { overloadAnswer,overloadedRequest,overloadRetryAfter,retryOverloaded } from './platform/d1-overload'
import { readEffects } from './platform/read-effects'
import {asksOnly} from './platform/business-ask'
import {startBusinessAccess} from './edition/agent-door/business-access-start'
import {busyFormResponse} from './modules/public-site/busy-form'
import { ownerClaim } from './modules/identity/owner-claim'
import { handleOwnerSignin } from './modules/identity/owner-signin.mjs'
import { handleMemberSignin } from './modules/identity/member-signin.mjs'
import { signout } from './modules/identity/signout'
import { demoOwnerClaim } from './demo/owner-claim'
import { routes as identity } from './modules/identity/routes'
import { visitorProfileCredential } from './modules/identity/widget-profile'
import { createConversationRoutes,projectSocketRoutes } from './modules/conversations/routes'
import {forwardSocket} from './modules/conversations/socket-door'
import { routes as ai } from './modules/ai-support/routes'
import { routes as knowledge } from './modules/knowledge'
import { routes as context } from './modules/customer-context'
import { registerLocalComputerRoutes } from './modules/local-computer'
import { localComputerIntegration } from './edition/local-computer'
import {procedureRoutes} from './modules/ai-support/procedures'
import { trainingRoutes } from './modules/training-runs'
import { routes as management,dashboardRoutes,publicWidget,widgetEvents } from './modules/management'
import { inboundEmail } from './modules/integrations'
import { applyMessageEffects } from './message-effects'
import { modelReady } from './modules/management/provisioning/index'
import { routes as sitePreview,brandMediaRoutes } from './modules/site-preview/routes'
import {moveInRoutes} from './modules/move-in/routes'
import {outsideDeskRoutes} from './modules/outside-desk/routes'
import {tags} from './modules/management/tags'
import { previewRoutes } from './modules/site-preview/proxy'
import {AiConfigurationError} from './modules/ai-support/configuration'
import {legacyWidget} from './modules/widget/legacy-project'
import {importedFiles} from './modules/legacy-import/file-door'
import {surveySettings,publicSurveys} from './modules/outcomes/survey-routes'
import {formSettings,publicForms} from './modules/forms'
import {portalApi} from './modules/portal/routes'
import {surveyReports} from './modules/reports/surveys'
import {notificationRequestEnvironment} from './modules/integrations/notification-budget'

import {delegation} from './edition/delegation/routes'
import {consent} from './edition/delegation/consent'
import {nativeDelegation} from './edition/delegation/launch'
import {createOutboundTicketRoutes} from './modules/management/outbound-tickets'
import {feedbackRoutes} from './modules/feedback/routes'
import {createEscalationRoutes} from './modules/escalations/routes'

import {voiceRoutes} from './modules/voice/routes'

// Build the route trie once as routes register. SmartRouter otherwise visits
// the whole route table on the first request to construct its RegExp matchers.
export const app = new Hono<AppEnv>({router:new TrieRouter()})
// Outermost: a read's held records are written after every other D1 statement of its dispatch (platform/read-effects.ts).
app.use('*',readEffects)
// Then what the owner lets his Business do here, before any road into this app (edition/agent-door/business-access-start.ts).
app.use('*',async(c,next)=>{
 await startBusinessAccess(c.env)
 // The agent door asks for it itself, where a call that the database refuses is tried again.
 if(asksOwnerAddress(c.req.path)&&!isAgentPath(c.req.path))c.env=await withOwnerAddress(c.env)
 if(asksOnly(c.env)){const {handleBusinessRequest}=await import('./edition/agent-door/index.ts');const response=await handleBusinessRequest(c.req.raw,c.env);if(response)return response}
 await next()
})
app.use('*',async(c,next)=>{if(isAgentPath(c.req.path)){const {handleAgentRequest}=await import('./edition/agent-door/index.ts');const response=await handleAgentRequest(c.req.raw,c.env);if(response)return response}await next()})
app.use('/api/rer/import/*',async(c,next)=>{const response=await handleImportDoor(c.req.raw,c.env);if(response)return response;await next()})
app.all('/api/rer/agent-import/uploads',async c=>{
 const {handleAgentImportUpload}=await import('./modules/move-in/door/agent-upload')
 return await handleAgentImportUpload(c.req.raw,c.env)??c.notFound()
})
app.all('/api/rer/agent-import/legacy/*',async c=>{
 const {handleAgentLegacyStage}=await import('./modules/legacy-import/agent/stage')
 return await handleAgentLegacyStage(c.req.raw,c.env)??c.notFound()
})
app.all(OWNER_CLAIM_STATUS_PATH,c=>ownerClaimStatus(c.req.raw,c.env))
app.route('/api/rer/cutover-status',cutoverStatus)
app.use('/api/identity/widget/profile',visitorProfileCredential)
app.use('/api/*',knowledgeHttpDoor)
app.use('/delegation/*',knowledgeHttpDoor)
app.use('/api/*',async(c,next)=>{
 c.env=notificationRequestEnvironment(c.env)
 // A configured canonical origin wins; otherwise capture the actual app URL for queued work.
 if(!c.env.APP_ORIGIN)c.env={...c.env,APP_ORIGIN:new URL(c.req.url).origin,H2H_LOCAL:undefined};
 await next();
})
app.route('/api/rer/business-project',businessProject)
app.route('/api/assurance',assuranceRoutes)
// The bearer-only API never enters native cookie/project CORS, including errors.
app.route('/api/v1',scopedApi)
app.route('/api/helpscout',helpscoutWebhooks)
app.use('/api/*',async(c,next)=>{if(c.req.path==='/api/v1'||c.req.path.startsWith('/api/v1/'))return next();return projectCors(c,next)})
app.onError(async(error,c) => {
 // D1's overload, at any call of any route (middleware and authentication included): retried by app.fetch, then 503.
 // A browser's native form post gets its form back to send again; every other caller the JSON answer.
 if(overloadedRequest(c.req.raw,error)){const page=await busyFormResponse(c,overloadRetryAfter);if(page)return rejectedResponse(c.req.raw,page);const answer=overloadAnswer(c.req.raw);return rejectedResponse(c.req.raw,c.json(answer.body,answer.status,answer.headers))}
 if(error instanceof AiConfigurationError)return rejectedResponse(c.req.raw,c.json({error:error.message,code:error.code},error.status))
 // An exception carrying its own response (e.g. 429 with Retry-After) keeps its headers and JSON body.
 if(error instanceof HTTPException) return rejectedResponse(c.req.raw,error.res?error.getResponse():c.json({error:error.message},error.status))
 const status=(error as Error & {status?:number}).status
 if(status && [400,401,403,404,409,413,422,429,503].includes(status)) return rejectedResponse(c.req.raw,c.json({error:error.message},status as 400))
 // D1 messages and bound values can include private text. Keep only a category
 // and the matched route pattern for correlating failures across requests.
 const kind=/^D1_[A-Z_]+:/.exec(error.message)?.[0].slice(0,-1)
 console.error('Request failed', {method:c.req.method,route:c.req.routePath,kind:kind??error.name})
 return rejectedResponse(c.req.raw,c.json({error:'Request failed. Check server diagnostics.'},500))
})
app.get('/health',async c=>{
 try { await Promise.all([c.env.DB.prepare('SELECT 1').first(),c.env.FILES.head('_health_probe')]);return c.json({status:'ok',...deploymentHealth(c.env),release,runtime:'native-rer',database:'reachable',files:'reachable'}) }
 catch { return c.json({status:'unavailable',release,runtime:'native-rer'},503) }
})
app.route('/api/delegation/v1',delegation)
app.route('/api/delegation',nativeDelegation)
app.route('/delegation',consent)
// The Business harness uses /signin for a tool's ordinary sign-in link.
// The agent pages' own header leads to /app.
app.get('/app',c=>c.redirect('/conversations',302))
app.get('/signin',c=>c.redirect('/login'+new URL(c.req.url).search,302))
app.all('/auth/owner-signin',handleOwnerSignin)
app.all('/auth/business-open',handleOwnerSignin)
app.all('/auth/confirm',handleMemberSignin)
app.route('/auth',ownerClaim)
app.route('/auth',signout)
app.route('/auth',demoOwnerClaim)
app.route('/api/identity',identity)
app.route('/api/mobile/v1',mobileRoutes)
// A default assistant answers new conversations only once its provider key is installed.
app.route('/api/conversations',createConversationRoutes(applyMessageEffects,modelReady))
app.route('/api/conversations',widgetEvents)
app.route('/api/projects',projectSocketRoutes)
app.route('/api/ai-support',ai)
app.route('/api/forms',formSettings)
app.route('/api/forms',publicForms)
app.route('/api/portal',portalApi)
app.route('/api/knowledge',knowledge)
app.route('/api/outcomes',surveySettings)
app.route('/api/outcomes',surveyReports)
app.route('/api/outcomes/surveys',publicSurveys)
app.route('/api/customer-context',context)
app.route('/api/training',trainingRoutes)
app.route('/api',procedureRoutes)
app.route('/api/management',integrationSettings)
app.route('/api/management',management)
app.route('/api/management',brandMediaRoutes)
app.route('/api/site-preview',sitePreview)
app.route('/api/imported-files',importedFiles)
app.route('/preview',previewRoutes)
app.route('/api/integrations',inboundEmail)
app.route('/api/feedback',feedbackRoutes(applyMessageEffects))
app.route('/api/support-channels',channels)
app.route('/api/voice',voiceRoutes)
app.route('/api/escalations',createEscalationRoutes(applyMessageEffects))
app.route('/api/dashboard',dashboardRoutes)
app.route('/api/dashboard',tags)
app.route('/api/dashboard',createOutboundTicketRoutes(applyMessageEffects))
app.route('/api/management',createOutboundTicketRoutes(applyMessageEffects))
app.route('/api/move-in',packageInRoutes)
app.route('/api/move-in',moveInRoutes)
app.route('/api/outside-desk',outsideDeskRoutes)
app.route('/api/widget',publicWidget)
app.route('/api/widget',legacyWidget)
registerLocalComputerRoutes(app,localComputerIntegration)

// Drain small rejected uploads so the Worker proxy preserves the HTTP response.
app.notFound(c => notFoundResponse(c.req.raw))
// Every caller (the Worker entry, the dashboard document's server functions and their reads) dispatches
// here, so a read that met D1's overload is retried as a whole, middleware and authentication included.
const dispatchOnce=app.fetch
export const dispatchApplicationRequest:(typeof app)['fetch']=(request,env,executionCtx)=>retryOverloaded(request,()=>dispatchOnce(request,env,executionCtx))
app.fetch=(request,env,executionCtx)=>(env&&forwardSocket(request,env as AppEnv['Bindings'],new URL(request.url).pathname))??dispatchApplicationRequest(request,env,executionCtx)
