#!/usr/bin/env node
import {randomUUID} from 'node:crypto'
import {appendFile,mkdir,readFile,readdir,rename,stat,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {parseArgs} from 'node:util'

const usage=`Usage:
  node scripts/export-conversations.mjs [--since 2026-03-31] [--customer-wrote] FOLDER

Saves conversations from HappyToHelp, whole, in a new folder: conversations.ndjson has one
conversation a line, files/ holds each file under its id, and export.json says how it went.
Without --since it takes everything somebody worked on here from the beginning. --customer-wrote
takes only conversations where a customer wrote since then. The same command goes on where a
stopped one ended. It changes nothing in HappyToHelp.

Set H2H_AGENT_ORIGIN to the HappyToHelp installation and H2H_AGENT_TOKEN_FILE to a private file
containing its Business agent access token.`

async function door(){
 const origin=new URL(process.env.H2H_AGENT_ORIGIN??'')
 if(origin.href!==origin.origin+'/'||origin.username||origin.password||!(origin.protocol==='https:'||origin.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(origin.hostname)))throw new Error('Use the installation origin, with HTTPS unless it is on loopback.')
 const tokenFile=process.env.H2H_AGENT_TOKEN_FILE
 if(!tokenFile||(await stat(tokenFile)).mode&0o077)throw new Error('Use a file only you can read for the Business agent credential.')
 return async function call(tool,args){
  for(let attempt=1;;attempt++){
   let response,data
   try{
    // Read each time, because an agent's token is short-lived and is renewed in place.
    response=await fetch(new URL('/mcp',origin),{method:'POST',redirect:'error',signal:AbortSignal.timeout(120_000),
     headers:{Authorization:'Bearer '+(await readFile(tokenFile,'utf8')).trim(),'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-06-18'},
     body:JSON.stringify({jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name:'happytohelp.conversations.'+tool,arguments:args}})})
    data=await response.json()
   }catch(error){if(attempt===4)throw error;await new Promise(done=>setTimeout(done,attempt*1000));continue}
   const refused=data?.error?.data??data?.error??data?.result?._meta?.['com.runeditrun/error']??(data?.result?.isError?data.result.structuredContent:null)
   if(!refused&&data?.result?.structuredContent)return data.result.structuredContent
   // Somebody wrote while the page was read, or too many calls: the same question again.
   if(['native_evidence_changed','rate_limited'].includes(refused?.code)&&attempt<6){await new Promise(done=>setTimeout(done,attempt*2000));continue}
   throw new Error(`HappyToHelp refused ${tool}: ${refused?.code??'HTTP '+response.status}. ${refused?.reason??refused?.message??''} ${JSON.stringify(refused??{})}`)
  }
 }
}

async function main(){
 const {values,positionals:[folder,...others]}=parseArgs({allowPositionals:true,options:{since:{type:'string'},'customer-wrote':{type:'boolean'},help:{type:'boolean',short:'h'}}})
 if(values.help){console.log(usage);return}
 if(!folder||others.length)throw new Error(usage)
 const call=await door(),stateFile=join(folder,'export.json'),lines=join(folder,'conversations.ndjson')
 await mkdir(folder,{recursive:true,mode:0o700})
 const asked={since:values.since??null,customer_wrote:!!values['customer-wrote']},existing=await readdir(folder)
 const earlier=existing.includes('export.json')?JSON.parse(await readFile(stateFile,'utf8')):null
 if(existing.length&&!earlier)throw new Error('Choose a new or empty folder.')
 if(earlier&&(earlier.complete||earlier.since!==asked.since||earlier.customer_wrote!==asked.customer_wrote))throw new Error('This folder holds another export. Choose a new folder.')
 const state=earlier??{...asked,taken_at:new Date().toISOString(),complete:false,next_cursor:null,conversations:0,files:0,left_out:[]}
 const save=async()=>{await writeFile(stateFile+'.new',JSON.stringify(state,null,2)+'\n',{mode:0o600});await rename(stateFile+'.new',stateFile)}
 await mkdir(join(folder,'files'),{recursive:true,mode:0o700});if(!earlier)await save()
 while(!state.complete){
  const page=await call('export',{...(asked.since?{since:asked.since}:{}),...(asked.customer_wrote?{customer_wrote:true}:{}),...(state.next_cursor?{cursor:state.next_cursor}:{})})
  for(const conversation of page.conversations)for(const {files} of conversation.messages)for(const file of files){
   const parts=[];let offset=0
   while(offset!==null){const part=await call('export_file',{id:conversation.id,file_id:file.id,offset});parts.push(Buffer.from(part.base64,'base64'));offset=part.next_offset}
   const bytes=Buffer.concat(parts);if(bytes.length!==file.size)throw new Error(`File ${file.id} came incomplete.`)
   await writeFile(join(folder,'files',encodeURIComponent(file.id)),bytes,{mode:0o600});state.files++
  }
  await appendFile(lines,page.conversations.map(row=>JSON.stringify(row)+'\n').join(''),{mode:0o600})
  Object.assign(state,{conversations:state.conversations+page.conversations.length,next_cursor:page.next_cursor,complete:page.next_cursor===null,left_out:page.left_out,...(page.held_mail?{held_mail:page.held_mail}:{}),...(page.waiting_mail?{waiting_mail:page.waiting_mail}:{})})
  await save()
 }
 console.log(JSON.stringify({folder,...state},null,2))
}
main().catch(error=>{console.error(error.message);process.exitCode=1})
