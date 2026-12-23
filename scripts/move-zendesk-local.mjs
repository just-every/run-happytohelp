#!/usr/bin/env node
import {createHash,randomUUID} from 'node:crypto'
import {readFile,stat} from 'node:fs/promises'
import {basename} from 'node:path'
import {parseArgs} from 'node:util'

const chunkSize=65_536
const maxBytes=2*1024*1024
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const usage=`Usage:
  pnpm run move-in --vendor zendesk review EXPORT
  pnpm run move-in --vendor zendesk apply PLAN_ID FINGERPRINT
  pnpm run move-in --vendor helpscout status PLAN_ID
  pnpm run move-in --vendor helpscout undo PLAN_ID

Vendors: zendesk, helpscout, intercom, freshdesk.

Set H2H_AGENT_ORIGIN to the HappyToHelp installation and H2H_AGENT_TOKEN_FILE to a private file containing its Business agent access token.`

async function main(){
 const {values,positionals}=parseArgs({allowPositionals:true,options:{vendor:{type:'string'},help:{type:'boolean',short:'h'}}})
 if(values.help){console.log(usage);return}
 const [action,argument,fingerprint]=positionals
 if(!['zendesk','helpscout','intercom','freshdesk'].includes(values.vendor)||!['review','apply','status','undo'].includes(action)||!argument||positionals.length!==(action==='apply'?3:2))throw new Error(usage)
 if(action==='apply'&&!/^[a-f0-9]{64}$/.test(fingerprint))throw new Error('Apply needs the exact review fingerprint.')
 const origin=new URL(process.env.H2H_AGENT_ORIGIN??'')
 if(origin.href!==origin.origin+'/'||origin.username||origin.password||!(origin.protocol==='https:'||origin.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(origin.hostname)))throw new Error('Use the installation origin, with HTTPS unless it is on loopback.')
 const tokenFile=process.env.H2H_AGENT_TOKEN_FILE
 if(!tokenFile||(await stat(tokenFile)).mode&0o077)throw new Error('Use an owner-readable file for the Business agent credential.')
 const vendor=values.vendor
 async function post(path,body,headers={}){
  // A dropped connection repeats the same request. The upload's hashes and the
  // call's idempotency key make the repeat safe, so a long import carries on.
  for(let attempt=1;;attempt++)try{return await send(path,body,headers)}catch(error){if(!(error instanceof TypeError)||attempt===4)throw error;await new Promise(done=>setTimeout(done,attempt*500))}
 }
 async function send(path,body,headers){
  const token=(await readFile(tokenFile,'utf8')).trim()
  if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))throw new Error('The agent credential file does not contain a Business access token.')
  const response=await fetch(new URL(path,origin),{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',...headers},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(120_000)})
  const data=await response.json().catch(()=>null)
  const code=data?.error?.data?.code??data?.error??data?.result?._meta?.['com.runeditrun/error']?.code??data?.result?.structuredContent?.code
  if(!response.ok||!data||data.error||data.result?.isError){
   // The reader's reason is a fixed code and a place in the file, never a source value.
   const {problem,file,line,pointer}=data?.result?._meta?.['com.runeditrun/error']??{},reason=typeof problem==='string'?` Reason: ${problem}${file?` in ${file}`:''}${line?`, line ${line}`:''}${pointer?`, ${pointer}`:''}.`:''
   throw new Error(`Import request failed (HTTP ${response.status}${typeof code==='string'&&/^[a-z0-9_-]+$/.test(code)?`, ${code}`:''}).${reason}`)
  }
  return data
 }
 async function call(step,args){
  const data=await post('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:`happytohelp.import.${step}`,arguments:{vendor,idempotency_key:randomUUID(),...args}}},{Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-06-18'})
  if(!data.result?.structuredContent)throw new Error('The Business import tool returned no result.')
  return data.result.structuredContent
 }
 if(action==='review'){
  const file=await stat(argument)
  if(!file.isFile()||file.size<1||file.size>maxBytes)throw new Error('Choose a nonempty export up to 2 MiB.')
  const bytes=await readFile(argument),name=basename(argument),bundleSha256=sha(bytes),totalChunks=Math.ceil(bytes.length/chunkSize)
  let staged
  for(let index=0;index<totalChunks;index++){
   const chunk=bytes.subarray(index*chunkSize,(index+1)*chunkSize)
   staged=await post('/api/rer/agent-import/uploads',{name,...(staged?{uploadId:staged.uploadId}:{}),bundleSha256,totalBytes:bytes.length,totalChunks,index,chunkSha256:sha(chunk),base64:chunk.toString('base64')},{'X-Import-Vendor':vendor})
  }
  if(!staged?.complete||staged.bundleSha256!==bundleSha256)throw new Error('The upload did not verify in the installation.')
  console.log(JSON.stringify(await call('plan',{uploadId:staged.uploadId}),null,2))
  return
 }
 if(action==='status'){console.log(JSON.stringify(await call('status',{planId:argument}),null,2));return}
 const desired=action==='apply'?'completed':'undone',args={planId:argument,...(action==='apply'?{reviewedFingerprint:fingerprint}:{})}
 for(let step=0;step<256;step++){
  const result=await call(action,args),state=result.job?.state
  if(state===desired){console.log(JSON.stringify(result,null,2));return}
  if(!['queued','applying','undoing','reversing'].includes(state))throw new Error(`Import ${action} stopped in state ${typeof state==='string'&&/^[a-z]+$/.test(state)?state:'unknown'}.`)
 }
 throw new Error(`Import ${action} reached the command batch limit. Run status before continuing the same plan.`)
}

try{await main()}catch(error){
 console.error(error instanceof Error?error.message:'Move in failed.')
 process.exitCode=1
}
