import type {Env} from '../../../platform/env'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../../vendor/agent-base/modules/agent-door/index'
import {agentImportAccess,agentImportScope} from './agent-run'
import {catchupAccess} from './catchup/access'
import {historyTool} from './catchup/effect-policy'
import {DOOR_VENDORS} from './source'
import {catchupScope} from './catchup/order'

export const uploadAdmissionName='happytohelp.import.upload'
export const catchupUploadName='happytohelp.import.catchup.upload'
const hex={type:'string',pattern:'^[a-f0-9]{64}$'},chunk={type:'integer',minimum:0,maximum:32}

/** Public MCP declaration. The transport consumes raw arguments before the
 * shared policy engine, whose separate admitted tool accepts only a digest. */
export function uploadTransportTool(env:Env):ToolDefinition{
 return transportTool(uploadAdmissionTool(env),DOOR_VENDORS)
}
export function catchupUploadTransportTool(env:Env):ToolDefinition{
 return transportTool(catchupUploadAdmissionTool(env),['zendesk'])
}
function transportTool(admission:ToolDefinition,vendors:readonly string[]):ToolDefinition{
 const properties={vendor:{enum:vendors},name:{type:'string',minLength:1,maxLength:256},uploadId:{type:'string',minLength:1,maxLength:256},
  bundleSha256:hex,totalBytes:{type:'integer',minimum:1,maximum:2_097_152},totalChunks:chunk,index:chunk,chunkSha256:hex,base64:{type:'string',maxLength:87384}}
 return {...admission,description:'Stage a private '+(vendors.length>1?'Zendesk, Help Scout, Intercom or Freshdesk':'Zendesk')+' export chunk. The policy audit retains only its digest.',
  inputSchema:{type:'object',properties,required:Object.keys(properties).filter(key=>key!=='uploadId'),additionalProperties:false}}
}

/** Approved arguments retain only a digest. The actual request must send the
 * matching bytes through the separately bounded upload transport. */
export function uploadAdmissionTool(env:Env):ToolDefinition{
 return admissionTool(uploadAdmissionName,agentImportScope,DOOR_VENDORS,ctx=>agentImportAccess(env,ctx))
}
/** The same digest-only admission under a signed catch-up order. */
export function catchupUploadAdmissionTool(env:Env):ToolDefinition{
 return historyTool(env,admissionTool(catchupUploadName,catchupScope,['zendesk'],ctx=>catchupAccess(env,ctx)))
}
function admissionTool(name:string,scope:string,vendors:readonly string[],access:(ctx:ToolContext)=>Promise<unknown>):ToolDefinition{
 return {
  name,title:'Stage a private import chunk',description:'Authorize the exact body of a private import upload request.',scope,readOnly:false,
  inputSchema:{type:'object',properties:{vendor:{enum:vendors},digest:{type:'string',pattern:'^[a-f0-9]{64}$'}},required:['vendor','digest'],additionalProperties:false},
  outputSchema:{type:'object'},classes:['sensitive'],clauses:['MOVE-IN-001'],
  async classify(args,ctx){await admittedDigest(args,ctx,access);return [{class:'sensitive',facts:{measure:1,kind:'support export chunk'}}]},
  async summary(args){return {items:['Stage a private '+args.vendor+' import chunk',String(args.digest)]}},
  async run(args,ctx){await admittedDigest(args,ctx,access);return {result:{authorized:true}}}
 }
}

// The person door resolves saved approvals by their public tool name. Only
// server-projected digest arguments can execute there or on a matching retry.
async function admittedDigest(args:Record<string,unknown>,ctx:ToolContext,access:(ctx:ToolContext)=>Promise<unknown>){
 if(typeof args.digest!=='string'||!/^[a-f0-9]{64}$/.test(args.digest)||Object.keys(args).some(key=>key!=='digest'&&key!=='vendor'))throw new ToolRefusal('upload_transport_required')
 await access(ctx)
}
