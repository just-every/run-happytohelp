import type {Env} from '../../../platform/env'
// @ts-expect-error The shared exporter classifier is JavaScript; use its exact policy.
import {classifySnapshot} from '../../../../scripts/legacy-export/secrets.mjs'
import {LEGACY_LIMITS} from '../worker-contract'
import {admitCustody,putCustody,descriptorOrdinal,type CustodyPrincipal} from '../custody'
import {packageCustody,readCustodyManifest,validateV2Manifest} from './v2'
import {refuse} from './errors'
import {parseJson} from './body'
import {descriptors,exclusions,safeFile,validateManifest,type Descriptor} from './manifest'

/** One package's custody intake, shared by the owner's browser upload and the
 * owner's Business agent: the same digest, scope, row and secret-policy checks,
 * and the same custody writes under whichever principal is staging it. */

/** Bounded bytes for one file, by kind. */
export const fileLimit=(kind:Descriptor['kind']|'manifest')=>kind==='manifest'?LEGACY_LIMITS.manifestBytes:kind==='object'?LEGACY_LIMITS.objectBytes:LEGACY_LIMITS.partBytes
export const limitCode=(kind:Descriptor['kind']|'manifest')=>kind==='manifest'?'manifest_too_large':kind==='object'?'object_too_large':'part_too_large'

/** The manifest's own bytes admit custody for its one source workspace. */
export async function intakeManifest(env:Env,principal:CustodyPrincipal,sha:string,bytes:Uint8Array,sha256:string){
 if(sha256!==sha)refuse(422,'digest_mismatch','Manifest bytes differ from its fingerprint')
 const manifest=validateV2Manifest(validateManifest(parseJson(bytes)))
 const handle=await admitCustody(env,{...principal,sha,sourceProjectId:manifest.source.projectId,destinationProjectId:manifest.source.projectId,mappingPolicyVersion:2})
 const {alreadyPresent}=await putCustody(env,handle,principal,{kind:'manifest',body:bytes,sha256:sha,bytes:bytes.length,takeover:true})
 return {manifest,alreadyPresent}
}

/** The listed file a staged manifest names. AI usage history stays omitted unless asked for. */
export async function listedFile(env:Env,principal:CustodyPrincipal,sha:string,file:string,excludeTables?:string){
 if(!safeFile(file))refuse(400,'invalid_filename','Invalid package filename')
 const manifest=await readCustodyManifest(env,principal.projectId,sha,principal),part=descriptors(manifest).find(p=>p.file===file)
 if(!part)return refuse(400,'invalid_filename','File is not listed in the manifest')
 if(part.kind==='chunk'&&exclusions(excludeTables).includes(part.table!))refuse(409,'excluded_file','AI usage history is omitted from this upload')
 return part
}

/** One listed file's verified bytes into custody. */
export async function intakeFile(env:Env,principal:CustodyPrincipal,sha:string,part:Descriptor,bytes:Uint8Array,sha256:string){
 if(bytes.length!==part.bytes)refuse(422,'size_mismatch','File size differs from its manifest')
 if(sha256!==part.sha256)refuse(422,'digest_mismatch','File bytes differ from its manifest')
 if(part.kind!=='object'){
  const rows=parseJson(bytes,'invalid_request')
  if(!Array.isArray(rows)||rows.length!==part.count)refuse(422,'row_count_mismatch','File row count differs from its manifest')
  if(rows.some(row=>!row||typeof row!=='object'||Array.isArray(row)))refuse(422,'invalid_scope','Expected source rows')
  try{classifySnapshot({tables:{[part.table!]:rows}})}catch{refuse(422,'source_policy_refused','File refused by the source secret policy. Re-export with credentials omitted.')}
 }
 const handle=await packageCustody(env,principal.projectId,sha,principal)
 return putCustody(env,handle,principal,{kind:part.kind,ordinal:descriptorOrdinal(part.kind,part.file),body:bytes,sha256,bytes:bytes.length,takeover:true})
}
