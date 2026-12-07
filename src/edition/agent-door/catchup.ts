import type {Env} from '../../platform/env'
import {ToolRefusal,type JsonSchema,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {historyTool} from '../../modules/move-in/door/catchup/effect-policy'
import {catchupScope} from '../../modules/move-in/door/catchup/order'
import {catchupAccess,presentedOrder} from '../../modules/move-in/door/catchup/access'
import {acceptOrder,discardOrderReview,listOrderReviews} from '../../modules/move-in/door/catchup/reviews'
import {assertCatchupTarget,measureCatchup,runCatchup,type CatchupAction} from '../../modules/move-in/door/catchup/run'
import {catchupUploadTransportTool} from '../../modules/move-in/door/upload-policy'

const prefix='happytohelp.import.catchup.',clauses=['MOVE-IN-001','MIGRATION-001']
const id={type:'string',minLength:1,maxLength:256},hex={type:'string',pattern:'^[a-f0-9]{64}$'}
const reviewLabel={type:'string',pattern:'^[a-z0-9][a-z0-9-]{0,31}$'}
const object=(properties:Record<string,JsonSchema>,required=Object.keys(properties))=>({type:'object' as const,properties,required,additionalProperties:false})
const definitions={
 plan:{title:'Preview this order\'s Zendesk catch-up',class:'sensitive',input:'uploadId'},
 status:{title:'Read this order\'s import status',class:'standard',input:'planId'},
 reconcile:{title:'Reconcile this order\'s applied import',class:'standard',input:'planId'},
 apply:{title:'Apply this order\'s reviewed catch-up',class:'access',input:'planId'},
 undo:{title:'Undo this order\'s import',class:'destructive',input:'planId'}
} as const

/** One owner-approved Zendesk catch-up, usable while general imports stay
 * closed. Every tool needs the signed work order the token's consent names. */
export function catchupTools(env:Env):ToolDefinition[]{
 const historyPlan={...object({uploadId:id,reviewLabel},[]),oneOf:[{required:['uploadId']},{required:['reviewLabel']}]}
 const runs=(Object.keys(definitions) as CatchupAction[]).map((action):ToolDefinition=>{
  const definition=definitions[action as keyof typeof definitions],name=prefix+action,isApply=action==='apply'
  return {name,title:definition.title,description:action==='plan'?'Review this order’s fresh upload by uploadId, or preserve a named original review by reviewLabel before discard.':definition.title+' under the signed work order. Use a separate idempotency key for each bounded apply or undo batch.',scope:catchupScope,
   readOnly:false,inputSchema:action==='plan'?historyPlan:object({[definition.input]:id,...(isApply?{reviewedFingerprint:hex}:{})}),outputSchema:{type:'object'},classes:[definition.class],clauses,
   async classify(args,ctx,completed){
    if(action==='plan'&&args.reviewLabel!==undefined){
     if(ctx.grant?.catalogue!=='rer-agent-classes/2')throw new ToolRefusal('insufficient_scope')
     await catchupAccess(env,ctx)
     return [{class:'sensitive',facts:{measure:1,kind:'support export review'}}]
    }
    const target=String(args[definition.input])
    if(!completed&&(action==='apply'||action==='undo')){
     const measure=await measureCatchup(env,ctx,action,target)
     return action==='apply'?[{class:'access',facts:{measure,direction:'widens'}}]:[{class:'destructive',facts:{measure}}]
    }
    await assertCatchupTarget(env,ctx,action,target)
    if(completed)return [...completed]
    return [{class:definition.class,facts:action==='plan'?{measure:1,kind:'support export review'}:{measure:1}}]
   },
   ...(isApply?{async authority(_args:Record<string,unknown>,ctx:Parameters<ToolDefinition['run']>[1]){const {actor}=await catchupAccess(env,ctx);return {subject:actor.projectId,widens:true}}}:{}),
   async summary(args){return {items:[String(args.reviewLabel??args[definition.input]),...(isApply?[String(args.reviewedFingerprint)]:[])]}},
   async run(args,ctx){
    if(args.reviewLabel!==undefined)throw new ToolRefusal('effect_evidence_unavailable')
    const input={[definition.input]:String(args.reviewLabel??args[definition.input]),...(isApply?{reviewedFingerprint:String(args.reviewedFingerprint)}:{})}
    return {result:await runCatchup(env,ctx,action,input,name)}
   }}
 })
 const tools:ToolDefinition[]=[{
  name:prefix+'order',title:'Present the signed catch-up order',description:'Present the Business-signed Zendesk catch-up order this access token was issued for. It records the order and checks its named reviews; the workspace is unchanged.',scope:catchupScope,
  readOnly:false,inputSchema:object({order:{type:'string',minLength:1,maxLength:16384}}),outputSchema:{type:'object'},classes:['standard'],clauses,
  classify(_args,ctx){presentedOrder(ctx);return [{class:'standard',facts:{measure:1}}]},
  async summary(){return {items:['Zendesk catch-up order']}},
  async run(args,ctx){return {result:await acceptOrder(env,ctx,args.order)}}
 },{
  name:prefix+'reviews',title:'List the order\'s original reviews',description:'List the original Ready reviews the order names, with their stored reviewer and state.',scope:catchupScope,
  readOnly:true,inputSchema:object({}),outputSchema:{type:'object'},classes:['standard'],clauses,
  async classify(_args,ctx){await catchupAccess(env,ctx);return [{class:'standard',facts:{measure:1}}]},
  async summary(){return {items:['Zendesk catch-up reviews']}},
  async run(_args,ctx){return {result:await listOrderReviews(env,ctx)}}
 },{
  name:prefix+'discard',title:'Discard one of the order\'s original reviews',description:'Discard one never-approved original review the order names, by its label, under its original reviewer. Workspace content is unchanged.',scope:catchupScope,
  readOnly:false,inputSchema:object({label:{type:'string',pattern:'^[a-z0-9][a-z0-9-]{0,31}$'}}),outputSchema:{type:'object'},classes:['destructive'],clauses,
  async classify(args,ctx,completed){await catchupAccess(env,ctx);if(typeof args.label!=='string')throw new ToolRefusal('invalid_arguments');if(completed)return [...completed];return [{class:'destructive',facts:{measure:1}}]},
  async summary(args){return {items:[String(args.label)]}},
  async run(args,ctx){return {result:await discardOrderReview(env,ctx,String(args.label),prefix+'discard')}}
 },...runs]
 return [...tools.map(tool=>historyTool(env,tool)),catchupUploadTransportTool(env)]
}
