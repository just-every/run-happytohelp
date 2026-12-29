import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {chmod,cp,mkdir,mkdtemp,readFile,realpath,rm,stat,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {homedir,tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const source=fileURLToPath(new URL('../../scripts/desk-watch',import.meta.url))
// A clock that the test moves. A wait takes no time, and the test hears of it.
const clock=`import timers from 'node:timers/promises'
import os from 'node:os'
import {readFileSync} from 'node:fs'
import {syncBuiltinESMExports} from 'node:module'
const {ahead,booted}=JSON.parse(readFileSync(process.env.PLAYED_CLOCK,'utf8')),real=Date.now
Date.now=()=>real()+ahead
if(booted!=null)os.uptime=()=>(Date.now()-booted)/1000
const wait=timers.setTimeout
timers.setTimeout=async(ms,value,options)=>{if(ms<5000)return wait(ms,value,options);await Promise.all([fetch(process.env.PLAYED_AT+'/rest/'+ms),wait(300,value,options)])}
syncBuiltinESMExports()
`
const rer=`import {appendFileSync,readFileSync,writeFileSync} from 'node:fs'
const [verb]=process.argv.slice(2),file=process.env.HOME+'/copy.json',copy=JSON.parse(readFileSync(file,'utf8'))
if(verb==='list')process.stdout.write(JSON.stringify({checkouts:[{path:process.cwd(),url:copy.url??null,...(copy.ended?{ended:{reason:copy.ended}}:{})}]}))
else{appendFileSync(process.env.HOME+'/rer',process.argv.slice(2,4).join(' ')+'\\n');if(copy.broken)process.exit(1);writeFileSync(file,JSON.stringify({url:copy.at,at:copy.at}))}
`

/** A computer of its own: a new home folder with a copy of the program in it. Played are its timer, its clock, rer, the agent and the
 * answers of HappyToHelp. `on.work` runs while the agent works and returns how it ends, `on.rest` while a look waits. */
export async function playedComputer(){
 const home=await realpath(await mkdtemp(join(tmpdir(),'h2h-return-'))),bin=join(home,'bin'),copy=join(home,'run-happytohelp'),noted=join(home,'timer'),time=join(home,'clock.json')
 const on={},queue=new Set(),heard={reads:0,works:0,rests:[]};let paused=false
 const read=name=>readFile(join(home,name),'utf8').catch(()=>''),runs=async()=>!!JSON.parse(await read('copy.json')).url
 const server=createServer(async(request,response)=>{
  const parts=[];for await(const part of request)parts.push(part)
  if(request.url==='/work'){heard.works++;response.end(String(await on.work?.()??0));return}
  if(request.url.startsWith('/rest/')){heard.rests.push(Number(request.url.slice(6)));await on.rest?.();response.end();return}
  if(!await runs()){request.socket.destroy();return}
  const {params:{name,arguments:args}}=JSON.parse(Buffer.concat(parts)),lists=name==='happytohelp.outside.list';if(lists)heard.reads++
  const result=lists?{events:[...queue].map(id=>({id,at:new Date().toISOString(),waits:true,open:{tool:'happytohelp.outside_desk.read',args:{id}}})),more:false}
   :{connected:true,state:'',look_error:null,checks:args.check_waits.map(({id,ticket})=>ticket===id&&queue.has(id)?'waiting':'inactive')}
  response.setHeader('Content-Type','application/json');response.end(JSON.stringify(paused?{error:{data:{code:'agents_paused'}}}:{result:{structuredContent:result}}))
 })
 await new Promise(done=>server.listen(0,'127.0.0.1',done));const at=`http://127.0.0.1:${server.address().port}`
 await mkdir(bin);await cp(source,join(copy,'scripts/desk-watch'),{recursive:true});await writeFile(join(copy,'OPERATIONS.json'),'{}');await writeFile(join(copy,'package.json'),'{"type":"module"}')
 await mkdir(join(copy,'node_modules/@runeditrun/rer/global'),{recursive:true});await writeFile(join(copy,'node_modules/@runeditrun/rer/global/rer.mjs'),rer)
 const script=async(name,lines)=>{await writeFile(join(bin,name),'#!/bin/sh\n'+lines);await chmod(join(bin,name),0o755)}
 await script('claude',`cat >/dev/null\nexit "$(curl -s --noproxy '*' ${at}/work)"\n`)
 for(const name of ['osascript','notify-send'])await script(name,`echo "$@" >>'${home}/told'\n`)
 await script('crontab',`case "$1" in -l) cat '${noted}' 2>/dev/null;; -) cat >'${noted}';; esac\n`)
 await script('launchctl',`case "$1" in print) test -e '${noted}';; bootstrap) cat "$3" >'${noted}';; bootout) rm '${noted}';; esac\n`)
 const connections=names=>writeFile(join(home,'.claude.json'),JSON.stringify({mcpServers:Object.fromEntries(
  Object.entries(names).map(([name,key])=>[name,{type:'http',url:at+'/mcp',headers:{Authorization:'Bearer '+key}}])
 )}))
 await connections({happytohelp:'played'})
 await writeFile(join(home,'clock.mjs'),clock)
 const app=state=>writeFile(join(home,'copy.json'),JSON.stringify({at,...state})),sets=value=>writeFile(time,JSON.stringify({ahead:0,booted:null,...value}))
 await app({url:at});await sets({})
 const env={HOME:home,PLAYED_CLOCK:time,PLAYED_AT:at,NODE_OPTIONS:'--import='+join(home,'clock.mjs')}
 const start=(command,args,more)=>{
  const child=spawn(command,args,{cwd:home,env:{...env,...more}});let said=''
  child.stdout.on('data',part=>{said+=part});child.stderr.on('data',part=>{said+=part})
  return {child,done:new Promise((done,failed)=>{child.once('error',failed);child.once('close',(code,signal)=>done({code,signal,said}))})}
 }
 /** What the computer itself runs when the time comes or somebody signs in: the very command it was given, with almost no environment. */
 const fire=async()=>{
  const given=await read('timer');assert.ok(given,'the computer has a timer')
  const line=/^\S+ \S+ \S+ \S+ \S+ (.*)$/.exec(given.trim()),words=[.../<array>(.*)<\/array>/.exec(given)?.[1].matchAll(/<string>(.*?)<\/string>/g)??[]].map(([,word])=>word)
  // Replace the cron shell so an interruption reaches the look itself even on shells that would fork.
  return words.length?start(words[0],words.slice(1)):start('/bin/sh',['-c','exec '+line[1]])
 }
 return {
  at,queue,heard,on,app,connections,clock:sets,fire,timer:()=>read('timer'),pause(value){paused=value},
  run:(...args)=>start(process.execPath,[join(copy,'scripts/desk-watch/main.mjs'),...args],{PATH:`${bin}:${process.env.PATH}`}).done,
  look:async()=>(await fire()).done,runs,
  brought:async()=>(await read('rer')).split('\n').filter(Boolean),
  state:async()=>JSON.parse(await read('.config/happytohelp/desk-watch/state.json')),
  left:()=>stat(join(home,'.config/happytohelp/desk-watch')).then(()=>true,()=>false),
  file:name=>join(home,'.config/happytohelp/desk-watch',name),
  async close(){assert.notEqual(home,homedir());await new Promise(done=>{server.close(done);server.closeAllConnections()});await rm(home,{recursive:true,force:true})},
 }
}
