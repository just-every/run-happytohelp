import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {chmod,mkdir,mkdtemp,readFile,rm,stat,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const program=fileURLToPath(new URL('../../scripts/desk-watch/main.mjs',import.meta.url))
/** The program that starts an agent when somebody waits, on a computer of its own: a new home folder, a timer that only notes what it is
 * given, and a local agent stand-in. `key`: what the agent holds. */
export async function deskWatch(app,key){
 const home=await mkdtemp(join(tmpdir(),'h2h-watch-')),bin=join(home,'bin'),noted=join(home,'timer'),starts=join(home,'starts'),alerts=join(home,'alerts');let away=false,work
 const server=createServer(async(request,response)=>{
  const parts=[];for await(const part of request)parts.push(part)
  if(request.url==='/work'){
   await work?.(Buffer.concat(parts).toString(),(await readFile(join(home,'args'),'utf8')).split('\0').slice(0,-1))
   response.end('0');return
  }
  const {authorization,'content-type':type,accept,'mcp-method':method,'mcp-name':name,'mcp-protocol-version':version}=request.headers
  const answer=away?new Response('',{status:503}):await app.request(request.url,{method:'POST',raw:true,body:Buffer.concat(parts),headers:{Authorization:authorization,'Content-Type':type,Accept:accept,'Mcp-Method':method,'Mcp-Name':name,'MCP-Protocol-Version':version}})
  response.writeHead(answer.status,{'Content-Type':answer.headers.get('content-type')??'text/plain'});response.end(await answer.text())
 })
 await new Promise(done=>server.listen(0,'127.0.0.1',done));await mkdir(bin)
 const script=async(name,lines)=>{await writeFile(join(bin,name),'#!/bin/sh\n'+lines);await chmod(join(bin,name),0o755)}
 await script('claude',`echo "$@" >>'${starts}'\nprintf '%s\\000' "$@" >'${home}/args'\nexit "$(curl --noproxy '*' -s --max-time 20 --data-binary @- http://127.0.0.1:${server.address().port}/work)"\n`)
 await script('codex',`echo "$@" >>'${starts}'\nexit 1\n`)
 for(const name of ['osascript','notify-send'])await script(name,`echo "$@" >>'${alerts}'\n`)
 await script('crontab',`case "$1" in -l) cat '${noted}' 2>/dev/null;; -) cat >'${noted}';; esac\n`)
 await script('launchctl',`case "$1" in print) test -e '${noted}';; bootstrap) cat "$3" >'${noted}';; bootout) rm '${noted}';; esac\n`)
 await writeFile(join(home,'.claude.json'),JSON.stringify({mcpServers:{happytohelp:{type:'http',url:`http://127.0.0.1:${server.address().port}/mcp`,headers:{Authorization:'Bearer '+key}}}}))
 return {
  home,
  run:(...args)=>new Promise((done,failed)=>{
   const child=spawn(process.execPath,[program,...args],{env:{HOME:home,PATH:`${bin}:${process.env.PATH}`}});let said=''
   child.stdout.on('data',part=>{said+=part});child.stderr.on('data',part=>{said+=part});child.once('error',failed)
   child.once('close',code=>{assert.ok(!said.includes(key),'the key is never shown');done({code,said})})
  }),
  started:()=>readFile(starts,'utf8').then(text=>text.trim().split('\n').length,()=>0),
  alerts:()=>readFile(alerts,'utf8').then(text=>text.trim().split('\n'),()=>[]),
  timer:()=>readFile(noted,'utf8').catch(()=>''),
  agent(fn){work=fn},
  away(value){away=value},
  left:()=>stat(join(home,'.config/happytohelp/desk-watch')).then(()=>true,()=>false),
  async close(){await new Promise(done=>server.close(done));await rm(home,{recursive:true,force:true})},
 }
}
