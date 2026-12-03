import type {Env} from '../../platform/env'
import {agentImportAccess,agentImportScope,assertAgentImportTarget,reviewedAgentImportMeasure,runAgentImport,type AgentImportAction} from '../../modules/move-in/door/agent-run'
import {doorVendor} from '../../modules/move-in/door/source'
import {ToolRefusal,type ClassAndFacts,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {uploadTransportTool} from '../../modules/move-in/door/upload-policy'

const definitions={
 plan:{title:'Preview a private import',class:'sensitive',input:'uploadId'},
 status:{title:'Read private import status',class:'standard',input:'planId'},
 apply:{title:'Apply a reviewed import',class:'access',input:'planId'},
 undo:{title:'Undo an import',class:'destructive',input:'planId'}
} as const

export function importTools(env:Env):ToolDefinition[]{
 const actions=(Object.keys(definitions) as AgentImportAction[]).map((action):ToolDefinition=>{
  const definition=definitions[action],classes:ClassAndFacts['class'][]=[definition.class]
  const id={type:'string',minLength:1,maxLength:256},hex={type:'string',pattern:'^[a-f0-9]{64}$'}
  const isApply=action==='apply'
  return {
   name:`happytohelp.import.${action}`,title:definition.title,description:definition.title+' in the Business-linked workspace. For apply or undo, use a separate idempotency key for each bounded batch.',scope:agentImportScope,
   // Kit status can repair a committed job's lineage, so it is a mutating call.
   readOnly:false,inputSchema:{type:'object',properties:{vendor:{enum:['zendesk','helpscout']},[definition.input]:id,...(isApply?{reviewedFingerprint:hex}:{})},required:['vendor',definition.input,...(isApply?['reviewedFingerprint']:[])],additionalProperties:false},
   outputSchema:{type:'object'},classes,clauses:['MOVE-IN-001','MIGRATION-001'],
   async classify(args,ctx,completed){
    const vendor=String(args.vendor)
    if(!doorVendor(vendor))throw new ToolRefusal('invalid_arguments')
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
    if(!doorVendor(vendor))throw new ToolRefusal('invalid_arguments')
    const input={[definition.input]:String(args[definition.input]),...(isApply?{reviewedFingerprint:String(args.reviewedFingerprint)}:{})}
    return {result:await runAgentImport(env,ctx,vendor,action,input)}
   }
  }
 })
 return [...actions,uploadTransportTool(env)]
}
