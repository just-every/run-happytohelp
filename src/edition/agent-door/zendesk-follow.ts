import type {Env} from '../../platform/env'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {agentImportAccess,agentImportScope} from '../../modules/move-in/door/agent-run'
import {FOLLOW,followSession} from '../../modules/move-in/follow-authority'
import {getConnection} from '../../modules/move-in/zendesk-connection/store'
import {CALLBACK_PATH} from '../../modules/move-in/zendesk-connection/http'
import {continueFollow,follows} from '../../modules/move-in/zendesk-source/follow'
import {getPull,latestPulls} from '../../modules/move-in/zendesk-source/pull-store'
import {startPull} from '../../modules/move-in/zendesk-source/start'
import {followView} from './zendesk-follow-view'

/** What the owner reads before the first pull. */
const WORDS='Your yes lets your manager copy new tickets, messages and statuses from your Zendesk into HappyToHelp, now and each time it looks, without asking you again. It only reads Zendesk, and nothing is sent to your customers. You can take it back at any time.'
type Access=Awaited<ReturnType<typeof agentImportAccess>>
const standingYes=async(env:Env,{claim}:Access,native:string)=>(await env.DB.prepare('SELECT id FROM agent_door_standing_approvals WHERE installation=? AND surface=? AND native_owner=? AND revoked_at IS NULL').bind(claim.installationId,FOLLOW,native).first<{id:string}>())?.id
const ownerOf=(access:Access)=>access.binding.owner_id
const page=(ctx:ToolContext,projectId:string)=>`${ctx.origin}/projects/${encodeURIComponent(projectId)}/move-in`

/** Connecting is the owner's own act at Zendesk. Without it the agent hears what the owner does, step by step. */
async function connected(env:Env,ctx:ToolContext,projectId:string){
 const connection=await getConnection(env,projectId),url=page(ctx,projectId)
 if(connection?.state==='connected')return connection
 if(connection?.state==='reconnect')throw new ToolRefusal('zendesk_reconnect_required',undefined,{url,reason:`Zendesk no longer accepts the sign-in for ${connection.subdomain}.zendesk.com. Ask the owner to open ${url}, choose Zendesk, enter the same account and identifier and choose Connect. What came across stays, and your next pull goes on where the last one stopped.`})
 throw new ToolRefusal('zendesk_not_connected',undefined,{url,reason:`Zendesk is not connected here. Only the owner or an admin of this workspace can connect it. Ask them for two steps. 1. In Zendesk Admin Center, open Apps and integrations → APIs → OAuth clients and add a client: a name, Client kind Public, redirect URL ${ctx.origin}${CALLBACK_PATH}, allowed scopes read and hc:read. 2. Open ${url}, choose Zendesk, enter the name before .zendesk.com and the client's Identifier, choose Connect and allow access as a Zendesk admin. No key or password goes through you. Then call this again.`})
}

export function zendeskFollowTools(env:Env):ToolDefinition[]{
 const input={type:'object' as const,properties:{},additionalProperties:false},clauses=['MOVE-IN-001','MIGRATION-001']
 const read=async(ctx:ToolContext)=>{
  const access=await agentImportAccess(env,ctx),{projectId}=access.actor,[pull]=(await latestPulls(env,projectId,1)).results
  return {connection:await getConnection(env,projectId),following:!!await standingYes(env,access,ownerOf(access)),pull,page:page(ctx,projectId)}
 }
 return [{
  name:'happytohelp.import.zendesk.pull',title:'Bring in what is new in Zendesk',scope:agentImportScope,readOnly:false,classes:['standard'],clauses,inputSchema:input,outputSchema:{type:'object'},
  description:'For a business that still answers customers in Zendesk. Reads what changed there since the last pull (new tickets, messages, private notes and statuses) and applies it here in the background. Nothing is sent to anybody. Call it about once an hour, with a new idempotency_key each time, then read happytohelp.import.zendesk.status after a minute, then list needs_reply with oldest_first. The first call brings the tickets that changed in the last 90 days. It goes on with a pull that stopped, and there is only ever one at a time. The owner connects Zendesk once. The first call waits for one yes to following this Zendesk, and later calls run without asking.',
  standing:{words:{[FOLLOW]:WORDS},relay:false,kind:()=>FOLLOW},
  async classify(_args,ctx,completed){const {actor}=await agentImportAccess(env,ctx);if(!completed)await connected(env,ctx,actor.projectId);return [{class:'standard',facts:{measure:1}}]},
  async summary(_args,ctx){const {actor}=await agentImportAccess(env,ctx),connection=await getConnection(env,actor.projectId);return {items:[`Zendesk account ${connection?.subdomain}.zendesk.com`,'Copy new tickets, messages and statuses into HappyToHelp']}},
  async run(_args,ctx){
   const access=await agentImportAccess(env,ctx),{projectId}=access.actor,connection=await connected(env,ctx,projectId)
   const standing=await standingYes(env,access,ownerOf(access))
   // A policy that asks each time gives a yes to this pull alone. One that limits or reviews lets a call run with no yes at all, which following needs.
   if(!standing&&!ctx.approvers.length)throw new ToolRefusal('follow_needs_owner_yes',undefined,{url:page(ctx,projectId),reason:`Following Zendesk needs one yes from the owner. The company's policy sets a limit on messages to customers, or a review of your actions, so no such yes can be kept. The owner can lift that in Business policy, or run each pull on ${page(ctx,projectId)} with Pull new and changed history.`})
   const actor={project_id:projectId,actor_id:access.actor.id,session_hash:followSession({standing:standing??'',agent:ctx.agent.id,consent:ctx.consent!})}
   const {id,started}=await startPull(env,actor,connection.subdomain)
   let pull=(await getPull(env,id))!,went='started'
   if(!started){
    went='already_running'
    if(follows(pull)&&await continueFollow(env,pull,actor)){went='continued';pull=(await getPull(env,id))!}
   }
   return {result:{this_call:went,...await followView(env,{connection,following:!!standing,pull,page:page(ctx,projectId)})}}
  },
 },{
  name:'happytohelp.import.zendesk.status',title:'Read how the Zendesk pull went',scope:agentImportScope,readOnly:true,classes:['standard'],clauses,inputSchema:input,outputSchema:{type:'object'},
  description:'How the latest pull from Zendesk went: whether Zendesk is connected, whether the owner said yes to following it, what came across, which records were refused and why, and what to do next.',
  async classify(_args,ctx){await agentImportAccess(env,ctx);return [{class:'standard',facts:{measure:1}}]},
  async summary(){return {items:['Read how the Zendesk pull went']}},
  async run(_args,ctx){return {result:await followView(env,await read(ctx))}},
 }]
}
