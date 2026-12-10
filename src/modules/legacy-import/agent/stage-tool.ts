import type {Env} from '../../../platform/env'
import {ToolRefusal,type JsonSchema,type ToolContext,type ToolDefinition} from '../../../vendor/agent-base/modules/agent-door/index'
import {agentImportScope} from '../../move-in/door/agent-run'
import {LEGACY_LIMITS} from '../worker-contract'
import {legacyAgentAccess} from './access'

export const legacyStageName='happytohelp.import.legacy.stage'
/** Raw bytes PUT here, one file per request, under the same bearer as /mcp. */
export const legacyStagePath='/api/rer/agent-import/legacy/'
/** A whole file sent inline in one MCP call fits Base's 100 KB JSON envelope. */
export const INLINE_BYTES=65_536
const hex:JsonSchema={type:'string',pattern:'^[a-f0-9]{64}$'}
const file:JsonSchema={type:'string',pattern:'^(manifest\\.json|rows-\\d{6}\\.json|context-\\d{6}\\.json|object-\\d{6}\\.bin)$'}
const clauses=['MOVE-IN-001','MIGRATION-001']

/** Public MCP declaration. The transport consumes the bytes before the shared
 * policy engine, whose separate admission tool accepts only their digest. */
export function legacyStageTransportTool(env:Env):ToolDefinition{
 return {...legacyStageAdmissionTool(env),
  description:`Stage one file of a legacy HappyToHelp package into this workspace's private custody: manifest.json first, then each file it lists. `
   +`Send a file of up to ${INLINE_BYTES} bytes here as base64. Send any file as raw bytes with PUT ${legacyStagePath}<manifestSha256>/<file> and this door's bearer `
   +`(application/json for manifest.json, else application/octet-stream), up to ${LEGACY_LIMITS.manifestBytes} bytes for the manifest, ${LEGACY_LIMITS.partBytes} for a rows or context file and ${LEGACY_LIMITS.objectBytes} for an object. `
   +'Staging approves nothing: review, approve and start the move-in separately. The policy audit retains only digests.',
  inputSchema:{type:'object',properties:{manifestSha256:hex,file,base64:{type:'string',minLength:1,maxLength:Math.ceil(INLINE_BYTES/3)*4}},required:['manifestSha256','file','base64'],additionalProperties:false}}
}

/** Approved arguments hold coordinates and a digest, never package bytes. */
export function legacyStageAdmissionTool(env:Env):ToolDefinition{
 return {
  name:legacyStageName,title:'Stage a legacy HappyToHelp package file',description:'Authorize the digest of one private legacy package file.',scope:agentImportScope,readOnly:false,
  inputSchema:{type:'object',properties:{manifestSha256:hex,file,sha256:hex,bytes:{type:'integer',minimum:1,maximum:LEGACY_LIMITS.objectBytes}},required:['manifestSha256','file','sha256','bytes'],additionalProperties:false},
  outputSchema:{type:'object'},
  // The company's own history into its own private custody: no mail, no switch, nothing approved.
  classes:['standard'],clauses,
  async classify(args,ctx){await admittedDigest(env,args,ctx);return [{class:'standard',facts:{measure:1}}]},
  async summary(args){return {items:['Stage a legacy package file',String(args.file),String(args.sha256)]}},
  async run(args,ctx){await admittedDigest(env,args,ctx);return {result:{authorized:true}}},
 }
}

async function admittedDigest(env:Env,args:Record<string,unknown>,ctx:ToolContext){
 const keys=['manifestSha256','file','sha256','bytes']
 if(Object.keys(args).some(key=>!keys.includes(key))||typeof args.sha256!=='string'||!/^[a-f0-9]{64}$/.test(args.sha256))throw new ToolRefusal('upload_transport_required')
 await legacyAgentAccess(env,ctx,legacyStageName)
}
