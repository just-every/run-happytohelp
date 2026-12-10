import type {Env} from '../../platform/env'
import type {JsonSchema,ToolContext,ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {agentOperation} from '../../platform/agent-authority'
import {agentImportScope} from '../../modules/move-in/door/agent-run'
import {readAdoptionReview} from '../../modules/legacy-import/package-in/v2'
import {adoptionReview,approvalTarget,publicApproval} from '../../modules/legacy-import/adoption/routes'
import {approveAdoption,getAdoption} from '../../modules/legacy-import/adoption/store'
import {getRun,view} from '../../modules/legacy-import/worker/state'
import {startRun,resumeRun,runResult} from '../../modules/legacy-import/worker/control'
import {legacyAgentAccess,agentPackage,refusals} from '../../modules/legacy-import/agent/access'
import {legacyStageTransportTool} from '../../modules/legacy-import/agent/stage-tool'

/** A legacy HappyToHelp package, moved in by the owner's Business agent: stage
 * it into custody, review it, approve that exact package, then start and follow its run. Each is
 * its own call; none sends mail, switches the help desk or touches old data. */
const sha:JsonSchema={type:'string',pattern:'^[a-f0-9]{64}$'},source:JsonSchema={type:'string',minLength:1,maxLength:256}
const input=(properties:Record<string,JsonSchema>)=>({type:'object' as const,properties,required:Object.keys(properties),additionalProperties:false as const})
const name=(action:string)=>`happytohelp.import.legacy.${action}`
const one=[{class:'standard' as const,facts:{measure:1}}]

export function legacyImportTools(env:Env):ToolDefinition[]{
 const admitted=async(ctx:ToolContext,action:string,args:Record<string,unknown>,readPackage=false)=>{
  const access=await legacyAgentAccess(env,ctx,name(action))
  return {access,pkg:await agentPackage(env,access,String(args.manifestSha256),readPackage)}
 }
 const tool=(action:string,title:string,description:string,readOnly:boolean,properties:Record<string,JsonSchema>,run:(args:Record<string,unknown>,ctx:ToolContext)=>Promise<unknown>):ToolDefinition=>({
  name:name(action),title,description,scope:agentImportScope,readOnly,inputSchema:input(properties),outputSchema:{type:'object'},
  // Moving the company's own history into its own help desk carries no other
  // risk: no mail, no switch, no access beyond the approving owner's own.
  classes:['standard'],clauses:['MOVE-IN-001','MIGRATION-001'],
  async classify(args,ctx,completed){await admitted(ctx,action,args);return completed?[...completed]:one},
  async summary(args){return {items:[title,String(args.manifestSha256)]}},
  // Plain JSON: native views leave optional fields undefined.
  async run(args,ctx){return {result:JSON.parse(JSON.stringify(await refusals(()=>run(args,ctx))))}},
 })
 return [
  legacyStageTransportTool(env),
  tool('review','Review a staged legacy HappyToHelp package','Read what approving a staged legacy HappyToHelp package would do: its one source workspace, the separate workspace it opens in, its row counts and whether it can be approved. Counts and ids only.',true,{manifestSha256:sha},async(args,ctx)=>{
   const {access,pkg}=await admitted(ctx,'review',args,true)
   return {...await adoptionReview(env,pkg.sha,access.actor.project_id,readAdoptionReview),rowCounts:pkg.manifest.source.rowCounts}
  }),
  tool('approve','Approve a staged legacy HappyToHelp package','Approve exactly this reviewed package and its source workspace for the move-in. Approval writes no history; start the move-in separately.',false,{manifestSha256:sha,sourceProjectId:source},async(args,ctx)=>{
   const {access,pkg}=await admitted(ctx,'approve',args)
   const project=access.actor.project_id,target=await approvalTarget(env,pkg.sha,project,{approvedManifestSha256:args.manifestSha256,sourceProjectId:args.sourceProjectId,policyVersion:2},readAdoptionReview)
   const previous=await getAdoption(env.DB,pkg.sha)
   // The same agent's repeated approval keeps its version, so a running move-in continues.
   const approval=previous?.session_hash===access.principal.sessionHash&&previous.approver_id===access.principal.actorId?previous
    :await approveAdoption(env.DB,access.principal,pkg.sha,target,[agentOperation(env,access.authority,'legacy_package',pkg.sha,{sql:'EXISTS(SELECT 1 FROM legacy_workspace_adoptions WHERE manifest_sha256=? AND session_hash=?)',params:[pkg.sha,access.principal.sessionHash]})])
   return {manifestSha256:pkg.sha,custodyProjectId:project,destinationProjectId:target,adoption:publicApproval(approval),requiresStart:true}
  }),
  tool('start','Start or resume an approved legacy move-in','Start the move-in of a package this agent approved, or resume it after a pause or stop. It runs in bounded background steps; follow it with the result tool.',false,{manifestSha256:sha},async(args,ctx)=>{
   const {access,pkg}=await admitted(ctx,'start',args,true),existing=await getRun(env,pkg.id),control={approvedManifestSha256:pkg.sha}
   const {status,run}=existing&&['paused','stopped'].includes(existing.state)?await resumeRun(env,access.actor,pkg,control):await startRun(env,access.actor,pkg,control)
   if(status===202)await agentOperation(env,access.authority,'legacy_package',pkg.sha,{sql:'EXISTS(SELECT 1 FROM legacy_import_worker_runs WHERE id=? AND version=? AND session_hash=?)',params:[run.id,run.version,access.actor.session_hash]}).run()
   return {run:view(run)}
  }),
  tool('result','Read a legacy move-in result','Read the state and verified counts of a legacy move-in run in this workspace.',true,{manifestSha256:sha},async(args,ctx)=>{
   const {access,pkg}=await admitted(ctx,'result',args),run=await getRun(env,pkg.id)
   if(!run||run.project_id!==access.actor.project_id)return {run:null}
   return await runResult(env,access.actor,pkg.held,run)
  }),
 ]
}
