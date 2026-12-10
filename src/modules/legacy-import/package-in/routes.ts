import {Hono} from 'hono'
import {createMiddleware} from 'hono/factory'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv} from '../../../platform/env'
import {importActor} from '../../move-in/routes'
import {enforceRole} from '../../access/gate'
import {LEGACY_CONTRACT_VERSION,LEGACY_LIMITS,LEGACY_ROUTE} from '../worker-contract'
import {CustodyError,assertCustody} from '../custody'
import {checksum} from '../worker/reader'
import {packageCustody,readCustodyManifest,uploadPrincipal,requireV2Capability} from './v2'
import {fileLimit,intakeFile,intakeManifest,limitCode,listedFile} from './intake'
import {PackageError,refuse} from './errors'
import {readBody} from './body'
import {exclusions,inventory,storageKey} from './manifest'
import {requireSha} from './storage'

export const packageInRoutes=new Hono<AppEnv>()
const root=`${LEGACY_ROUTE}/:sha`
packageInRoutes.onError((error,c)=>{
 c.header('Cache-Control','no-store')
 if(error instanceof HTTPException)return error.res?error.getResponse():c.json({error:error.message},error.status)
 if(error instanceof CustodyError)return c.json({error:error.code.replaceAll('_',' '),code:error.code},error.status as 400)
 if(error instanceof PackageError)return c.json({error:error.message,code:error.code},error.status as 400)
 return c.json({error:'Package storage is temporarily unavailable',code:'storage_unavailable'},503)
})
// Intake owns uploads and inventory; runner controls retain their own admission.
const intake=createMiddleware<AppEnv>(async(c,next)=>{
 c.header('Cache-Control','no-store')
 try{await importActor(c);await enforceRole(c,c.get('actor'),'data.import')}catch(error){if(error instanceof HTTPException)throw error;refuse(503,'database_unavailable','Workspace authorization is temporarily unavailable')}
 const version=c.req.header('X-Legacy-Contract-Version')
 if(version!==undefined&&version!==String(LEGACY_CONTRACT_VERSION))refuse(422,'unsupported_package','Unsupported package contract version')
 await requireV2Capability(c.env)
 requireSha(c.req.param('sha')!)
 await next()
})
packageInRoutes.put(`${root}/manifest`,intake,async c=>{
 if(c.req.header('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')refuse(415,'unsupported_media_type','Manifest must be application/json')
 const sha=c.req.param('sha')!,projectId=c.req.param('projectId')!
 if(c.req.header('X-Manifest-SHA256')!==sha)refuse(409,'approval_mismatch','Approved manifest fingerprint differs')
 const {bytes,sha256}=await readBody(c.req.raw,fileLimit('manifest'),limitCode('manifest'))
 const {manifest,alreadyPresent}=await intakeManifest(c.env,uploadPrincipal(c),sha,bytes,sha256)
 return c.json({data:{manifestSha256:sha,runId:`legacy-package:${sha}`,projectId,sourceProjectId:manifest.source.projectId,alreadyPresent}},alreadyPresent?200:201)
})
packageInRoutes.put(`${root}/files/:file`,intake,async c=>{
 if(c.req.header('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/octet-stream')refuse(415,'unsupported_media_type','Package files must be application/octet-stream')
 const sha=c.req.param('sha')!,file=c.req.param('file')!,principal=uploadPrincipal(c)
 const part=await listedFile(c.env,principal,sha,file,c.req.query('excludeTables'))
 const {bytes,sha256}=await readBody(c.req.raw,fileLimit(part.kind),limitCode(part.kind),part.bytes)
 const {alreadyPresent}=await intakeFile(c.env,principal,sha,part,bytes,sha256)
 return c.json({data:{file,kind:part.kind,bytes:bytes.length,sha256,alreadyPresent}},alreadyPresent?200:201)
})
packageInRoutes.get(`${root}/status`,intake,async c=>{
 const sha=c.req.param('sha')!,projectId=c.req.param('projectId')!,exclude=exclusions(c.req.query('excludeTables'))
 const manifest=await readCustodyManifest(c.env,projectId,sha,uploadPrincipal(c)),{files,excluded}=inventory(manifest,exclude)
 const rawLimit=c.req.query('limit'),limit=rawLimit===undefined?100:Number(rawLimit)
 if(!Number.isInteger(limit)||limit<1||limit>LEGACY_LIMITS.statusPage)refuse(400,'invalid_request','Invalid status page size')
 const binding=`${sha}:${exclude.join(',')}:`,raw=c.req.query('cursor');let offset=0
 if(raw){try{const decoded=atob(raw);if(!decoded.startsWith(binding)||!/^\d+$/.test(decoded.slice(binding.length)))throw Error();offset=Number(decoded.slice(binding.length));if(!Number.isSafeInteger(offset)||offset>files.length)throw Error()}catch{refuse(400,'invalid_cursor','Invalid package status cursor')}}
 const handle=await packageCustody(c.env,projectId,sha,uploadPrincipal(c)),slice=files.slice(offset,offset+limit)
 const keys=await c.env.DB.prepare('SELECT key FROM legacy_package_keys WHERE manifest_sha256=? AND generation=? AND cleanup_state=0 AND key IN (SELECT value FROM json_each(?))').bind(sha,handle.generation,JSON.stringify(slice.map(part=>storageKey(sha,part)))).all<{key:string}>(),registered=new Set(keys.results.map(row=>row.key))
 const page={checkedFiles:0,presentFiles:0,presentBytes:0},missing=[]
 for(const part of slice){
  const object=await c.env.FILES.head(storageKey(sha,part));page.checkedFiles++
  if(object&&registered.has(object.key)&&object.customMetadata?.custodyBody==='accepted'&&object.customMetadata?.manifestSha256===sha&&object.customMetadata?.custodyProjectId===projectId&&object.customMetadata?.custodyGeneration===String(handle.generation)&&object.size===part.bytes&&checksum(object)===part.sha256){page.presentFiles++;page.presentBytes+=part.bytes}
  else missing.push({kind:part.kind,file:part.file,bytes:part.bytes,sha256:part.sha256,reason:!object||object.customMetadata?.custodyBody!=='accepted'?'missing':object.size!==part.bytes?'size_mismatch':'checksum_mismatch'})
 }
 await assertCustody(c.env,handle,uploadPrincipal(c))
 const next=offset+limit
 return c.json({data:{manifestSha256:sha,runId:`legacy-package:${sha}`,projectId,sourceProjectId:manifest.source.projectId,expectedFiles:files.length,expectedBytes:files.reduce((n,p)=>n+p.bytes,0),excluded,page,missing,nextCursor:next<files.length?btoa(binding+next):null}})
})
