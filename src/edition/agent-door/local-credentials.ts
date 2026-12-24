import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {activeGrantSql,type Grant} from '../delegation/common'
import {draftJobScope,draftJobTarget,draftJobTool,isDraftJobGrant} from '../delegation/draft-job'
import {mayReplySql} from '../../modules/access/reply-sql'
import {liveProofSql} from '../../modules/identity/two-factor/state'
import {workspaceFactorMetSql} from '../../modules/identity/two-factor/workspace-policy'
import type {SqlGuard} from '../../platform/integration-authority'
import type {Principal,ToolContext} from '../../vendor/agent-base/modules/agent-door/index.ts'
import {linkedProject,nativePerson} from './people.ts'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index.ts'
import {grantInstallation} from './trust'
import {installerDraftAccess,installerGrantAccess,installerJobScopes,isInstallerGrant} from './installer'
import {isSpecialistGrant,specialistIdentityScope,specialistJob,specialistScopes,specialistTarget} from '../delegation/specialist-job'
import {memberAccess} from '../../modules/access/gate'
export const grantScopes=(scopes:string[])=>scopes.flatMap(scope=>({
 [draftJobScope]:[draftJobTool],
 [specialistIdentityScope]:[...specialistScopes],
 'support.conversation.read':['happytohelp.conversations.read','happytohelp.context.read'],
 'knowledge.article.read':['happytohelp.articles.read'],
 'knowledge.article.update':['happytohelp.articles.update'],
 'knowledge.article.publish':['happytohelp.articles.publish'],
}[scope]??[]))
export async function currentGrant(env:Env,id:string){
 const installation=grantInstallation(env)
 if(!installation)return null
 const grant=await env.DB.prepare(activeGrantSql+' AND g.id=?').bind(Date.now(),installation,id).first<Grant>()
 return grant&&await nativePerson(env,grant.principal_id,false)?grant:null
}
export async function localCredential(env:Env,request:Request){
 const authorization=request.headers.get('authorization'),installation=grantInstallation(env)
 if(!authorization?.startsWith('Bearer ')||request.headers.has('cookie')||!installation)return null
 const grant=await env.DB.prepare(activeGrantSql+' AND g.token_hash=?').bind(Date.now(),installation,await hashToken(authorization.slice(7))).first<Grant>(),link=await linkedProject(env)
 // A signed Business binding cannot provide native proof for a connected application.
 if(!grant||grant.project_id!==link?.project_id||!await nativePerson(env,grant.principal_id,false))return null
 const scopes:string[]=JSON.parse(grant.scopes)
 const draftJob=isDraftJobGrant(grant.project_id,scopes,JSON.parse(grant.targets))
 const specialist=isSpecialistGrant(grant.project_id,scopes,JSON.parse(grant.targets))
 if(scopes.includes(draftJobScope)&&!draftJob||scopes.includes(specialistIdentityScope)&&!specialist)return null
 const agent={id:'edition:'+grant.client_id,name:'Connected application '+grant.client_id,...(draftJob||specialist?{specialist:'support agent'}:{})}
 return {sponsor:{id:grant.principal_id},agent,scopes:grantScopes(scopes),clientId:'edition:'+grant.id}
}
export async function selectedTarget(env:Env,who:Pick<Principal,'person'|'clientId'>,kind:'articles'|'conversations',id:string){
 const link=await linkedProject(env)
 if(!link)throw new ToolRefusal('not_found')
 if(!who.clientId?.startsWith('edition:'))return
 const grant=await currentGrant(env,who.clientId.slice(8))
 if(!grant||grant.principal_id!==who.person.id||grant.project_id!==link.project_id||!JSON.parse(grant.targets).includes(`projects/${link.project_id}/${kind}/${id}`))throw new ToolRefusal('not_found')
}
export async function currentGrantScopes(env:Env,principal:Principal){
 if(isInstallerGrant(principal.clientId)){
  if(principal.source!=='local')return []
  const access=await installerGrantAccess(env,principal)
  return !access?[]:access.job===specialistJob?installerJobScopes(specialistJob):[draftJobTool]
 }
 if(!principal.clientId?.startsWith('edition:'))return principal.scopes.filter(scope=>scope!==draftJobTool)
 const grant=await currentGrant(env,principal.clientId.slice(8))
 if(!grant||grant.principal_id!==principal.person.id)return []
 const access=await memberAccess(env.DB,grant.project_id,principal.person.id)
 const scopes:string[]=JSON.parse(grant.scopes)
 if(scopes.includes(draftJobScope)||scopes.includes(specialistIdentityScope)){
  const draftJob=isDraftJobGrant(grant.project_id,scopes,JSON.parse(grant.targets))
  const allowed=principal.source==='local'&&principal.agent.id==='edition:'+grant.client_id&&
   access?.permissions.has('conversations.reply')&&(draftJob||isSpecialistGrant(grant.project_id,scopes,JSON.parse(grant.targets)))
  return !allowed?[]:draftJob?[draftJobTool]:[...specialistScopes]
 }
 return grantScopes(scopes).filter(scope=>!scope.includes('.articles.')||(scope.endsWith('.read')?(access?.permissions.has('knowledge.read')||access?.permissions.has('knowledge.edit')):access?.permissions.has(scope.endsWith('.publish')?'knowledge.publish':'knowledge.edit')))
}

interface NativeJob {installerJob?:string;scope:string;target:(projectId:string)=>string;tools:readonly string[]}
const draftJob:NativeJob={scope:draftJobScope,target:draftJobTarget,tools:[draftJobTool]}
const specialistJobGrantKind:NativeJob={installerJob:specialistJob,scope:specialistIdentityScope,target:specialistTarget,tools:specialistScopes}

/** Re-evaluate the native job grant in the same transaction as the composer write. */
export const draftJobGrant=(env:Env,ctx:JobContext,projectId:string)=>jobGrant(env,ctx,projectId,draftJob)
/** The specialist job, held by the installing agent or by a connected application through native consent. */
export const specialistJobGrant=(env:Env,ctx:JobContext,projectId:string)=>jobGrant(env,ctx,projectId,specialistJobGrantKind)
type JobContext=Pick<ToolContext,'door'|'consent'|'scopes'|'clientId'|'agent'|'person'>
async function jobGrant(env:Env,ctx:JobContext,projectId:string,job:NativeJob):Promise<SqlGuard&{grantId:string}>{
 if(isInstallerGrant(ctx.clientId)){
  const access=ctx.door==='mcp'&&!ctx.consent&&await installerDraftAccess(env,ctx,projectId,job.installerJob)
  if(!access)throw new ToolRefusal('insufficient_scope')
  return access
 }
 const installation=grantInstallation(env)
 if(ctx.door!=='mcp'||ctx.consent||!job.tools.every(tool=>ctx.scopes.includes(tool))||!ctx.clientId?.startsWith('edition:')||
    !ctx.agent.id.startsWith('edition:')||!installation)throw new ToolRefusal('insufficient_scope')
 const sql=`SELECT 1 WHERE EXISTS(${activeGrantSql}
  AND g.id=? AND g.project_id=? AND g.principal_id=? AND g.client_id=? AND g.token_hash IS NOT NULL
  AND json(g.scopes)=json_array(?) AND json(g.targets)=json_array(?)
  AND EXISTS(SELECT 1 FROM h2h_business_project link WHERE link.singleton=1 AND link.project_id=g.project_id)
  AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=g.project_id AND json_extract(ps.settings_json,'$.suspended_at') IS NOT NULL)
  AND (m.role='owner' OR ${mayReplySql('m')}) AND ${workspaceFactorMetSql('g.project_id','g.principal_id')}
  AND (EXISTS(SELECT 1 FROM credentials cr WHERE cr.user_id=g.principal_id)
       OR EXISTS(SELECT 1 FROM sessions s JOIN session_factors f ON f.token_hash=s.token_hash
                 WHERE s.actor_id=g.principal_id AND s.revoked_at IS NULL AND s.expires_at>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER) AND ${liveProofSql('f')})))`
 const grantId=ctx.clientId.slice(8)
 const params=[Date.now(),installation,grantId,projectId,ctx.person.id,ctx.agent.id.slice(8),job.scope,job.target(projectId)]
 if(!await env.DB.prepare(sql).bind(...params).first())throw new ToolRefusal('insufficient_scope')
 return {sql,params,grantId}
}
