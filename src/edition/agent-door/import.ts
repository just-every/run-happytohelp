import type {Env} from '../../platform/env'
import {zendeskFollowTools} from './zendesk-follow'
import {agentImportAccess,agentImportScope,assertAgentImportTarget,reviewedAgentImportMeasure,runAgentImport,type AgentImportAction} from '../../modules/move-in/door/agent-run'
import {DOOR_VENDORS,doorVendor} from '../../modules/move-in/door/source'
import type {ClassAndFacts,ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {invalidArgument} from './refusals'
import {uploadTransportTool} from '../../modules/move-in/door/upload-policy'
import {agentDiscard,agentReviews} from '../../modules/move-in/door/agent-discard'

const definitions:Record<AgentImportAction,{title:string;class:ClassAndFacts['class'];input:string;more?:string}>={
 plan:{title:'Preview a private import',class:'sensitive',input:'uploadId',more:' An account larger than one 2 MiB file moves in several, each applied before the next is previewed. A later file adds to the earlier ones and removes nothing. A Zendesk or Freshdesk ticket or Intercom conversation that went on there may come again, whole, with the people in it: its new messages and its state there are added, nothing is mailed, and what somebody changed here stays. tickets lists the new replies, notes and status of each, and names in differs what stays as it is here. A Help Scout conversation comes in once: what is written there afterwards is refused as source_changed_conflict, so bring its finished conversations first and open ones when you switch. Read rejected before applying; whatToDo says what helps. refusedEarlier names records an applied file refused and that still cannot come in: they come with a later file once what they need, such as their person or group, is there.'},
 status:{title:'Read private import status',class:'standard',input:'planId',more:' For an applied file, arrived compares every record the import wrote with the workspace now and names those that differ.'},
 apply:{title:'Apply a reviewed import',class:'access',input:'planId'},
 undo:{title:'Undo an import',class:'destructive',input:'planId',more:' Undo several files last one first. It refuses rather than discard work done here since.'}
}

const unknownVendor=()=>invalidArgument('vendor','one of '+DOOR_VENDORS.map(vendor=>`"${vendor}"`).join(', '),'zendesk')

export function importTools(env:Env):ToolDefinition[]{
 const actions=(Object.keys(definitions) as AgentImportAction[]).map((action):ToolDefinition=>{
  const definition=definitions[action],classes:ClassAndFacts['class'][]=[definition.class]
  const id={type:'string',minLength:1,maxLength:256},hex={type:'string',pattern:'^[a-f0-9]{64}$'}
  const isApply=action==='apply'
  return {
   name:`happytohelp.import.${action}`,title:definition.title,description:definition.title+' in the Business-linked workspace. For apply or undo, use a separate idempotency key for each bounded batch.'+(definition.more??''),scope:agentImportScope,
   // Kit status can repair a committed job's lineage, so it is a mutating call.
   readOnly:false,inputSchema:{type:'object',properties:{vendor:{enum:DOOR_VENDORS},[definition.input]:id,...(isApply?{reviewedFingerprint:hex}:{})},required:['vendor',definition.input,...(isApply?['reviewedFingerprint']:[])],additionalProperties:false},
   outputSchema:{type:'object'},classes,clauses:['MOVE-IN-001','MIGRATION-001'],
   async classify(args,ctx,completed){
    const vendor=String(args.vendor)
    if(!doorVendor(vendor))throw unknownVendor()
    const id=String(args[definition.input])
    if(!completed&&(action==='apply'||action==='undo')){
     const measure=await reviewedAgentImportMeasure(env,ctx,vendor,action,id)
     return action==='apply'?[{class:'access',facts:{measure,direction:'widens'}}]:[{class:'destructive',facts:{measure}}]
    }
    await assertAgentImportTarget(env,ctx,vendor,action,id)
    if(completed)return [...completed]
    if(action==='plan')return [{class:'sensitive',facts:{measure:1,kind:'support export review'}}]
    return [{class:definition.class,facts:{measure:1}}]
   },
   ...(isApply?{async authority(_args:Record<string,unknown>,ctx:Parameters<ToolDefinition['run']>[1]){const {actor}=await agentImportAccess(env,ctx);return {subject:actor.projectId,widens:true}}}:{}),
   async summary(args){return {items:[String(args.vendor),String(args[definition.input]),...(isApply?[String(args.reviewedFingerprint)]:[])]}},
   async run(args,ctx){
    const vendor=String(args.vendor)
    if(!doorVendor(vendor))throw unknownVendor()
    const input={[definition.input]:String(args[definition.input]),...(isApply?{reviewedFingerprint:String(args.reviewedFingerprint)}:{})}
    return {result:await runAgentImport(env,ctx,vendor,action,input)}
   }
  }
 })
 return [...actions,...reviewTools(env),uploadTransportTool(env),...zendeskFollowTools(env)]
}

/** Reviews nobody approved, and their discard. A discard writes nothing to the
 * workspace: it removes a never-applied review and its private source custody. */
function reviewTools(env:Env):ToolDefinition[]{
 const vendor={enum:DOOR_VENDORS},id={type:'string',minLength:1,maxLength:256}
 const valid=(args:Record<string,unknown>)=>{const value=String(args.vendor);if(!doorVendor(value))throw unknownVendor();return value}
 return [{
  name:'happytohelp.import.reviews',title:'List import reviews nobody approved',description:'List import reviews nobody approved in the Business-linked workspace: this agent\'s never-applied plans and your own Ready uploads under Your imports.',scope:agentImportScope,
  readOnly:true,inputSchema:{type:'object',properties:{vendor},required:['vendor'],additionalProperties:false},outputSchema:{type:'object'},classes:['standard'],clauses:['MOVE-IN-001','MIGRATION-001'],
  async classify(args,ctx){await agentImportAccess(env,ctx);valid(args);return [{class:'standard',facts:{measure:1}}]},
  async summary(args){return {items:[String(args.vendor)]}},
  async run(args,ctx){return {result:await agentReviews(env,ctx,valid(args))}}
 },{
  name:'happytohelp.import.discard',title:'Discard an import review nobody approved',description:'Discard an import review nobody approved, by the id the reviews list gives. Remove its private files unless another plan still needs them. Workspace content is unchanged.',scope:agentImportScope,
  readOnly:false,inputSchema:{type:'object',properties:{vendor,id},required:['vendor','id'],additionalProperties:false},outputSchema:{type:'object'},classes:['destructive'],clauses:['MOVE-IN-001','MIGRATION-001'],
  async classify(args,ctx,completed){await agentImportAccess(env,ctx);valid(args);if(completed)return [...completed];return [{class:'destructive',facts:{measure:1}}]},
  async summary(args){return {items:[String(args.vendor),String(args.id)]}},
  async run(args,ctx){return {result:await agentDiscard(env,ctx,valid(args),String(args.id))}}
 }]
}
