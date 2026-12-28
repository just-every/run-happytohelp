import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {copyFileSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const minute=60_000,noon=Date.UTC(2026,0,1,12)
// A look waits after a start that went well. Here that takes no time.
const quick='data:text/javascript,'+encodeURIComponent(`import timers from 'node:timers/promises';import {syncBuiltinESMExports} from 'node:module';timers.setTimeout=async()=>{};syncBuiltinESMExports()`)
const time=minutes=>new Date(noon+minutes*minute).toLocaleString('en-US',{timeZone:'UTC'})

// Each command gets a new process with the same private store. Only the clock, desk, agent and timer are stand-ins.
function watcher(homes,{history,every=5}={}){
 const home=mkdtempSync(join(tmpdir(),'desk-watch-'))
 homes.push(home)
 for(const name of ['main.mjs','look.mjs','store.mjs','app.mjs','review.mjs','readers.mjs','card-folder.mjs'])copyFileSync(new URL('../../scripts/desk-watch/'+name,import.meta.url),join(home,name))
 const put=(name,source)=>writeFileSync(join(home,name),source)
 for(const name of ['agents.mjs','desk.mjs','timer.mjs'])put(name,"export * from './inputs.mjs'")
 put('inputs.mjs',`
  export {safeAddress} from '${new URL('../../scripts/desk-watch/agents.mjs',import.meta.url)}'
  export {call,request} from '${new URL('../../scripts/desk-watch/desk.mjs',import.meta.url)}'
  import {open,paths,keep,Trouble} from './store.mjs'
  const input=JSON.parse(process.env.INPUT)
  Date.now=()=>input.now
  if(input.init){
   open()
   keep(paths.settings,{agent:'codex',every:input.every})
   if(input.history)keep(paths.state,input.history)
  }
  export const tell=()=>{},timer=()=>({on:()=>!input.missing})
  export const agents={codex:{name:'Codex'}},connection=()=>({})
  export const start=async()=>({ok:!input.fail,how:input.fail?'ended with code 1':'finished',said:''})
  export class Paused extends Error{}
  export async function checkDesk(){if(input.disconnected)throw new Trouble('Disconnected')}
  const reads=[input.waiting,input.after]
  let last
  export async function waiting(){
   if(!reads.length)return last
   const result=reads.shift()
   if(result==='pause')throw new Paused('Paused')
   if(result==='error')throw new Trouble('Unavailable')
   return last=result
  }
 `)
 let init=true
 function run(command,minutes,options){
  const input={init,history,every,now:noon+minutes*minute,...options}
  const result=spawnSync(process.execPath,['--import',quick,'main.mjs',command,...(command==='look'?['--timed']:[])],{
   cwd:home,env:{HOME:home,TZ:'UTC',LANG:'en_US.UTF-8',INPUT:JSON.stringify(input)},encoding:'utf8'
  })
  init=false
  assert.ifError(result.error)
  assert.equal(result.stderr,'')
  assert.ok([0,1].includes(result.status))
  return {code:result.status,text:result.stdout}
 }
 const state=()=>JSON.parse(readFileSync(join(home,'.config/happytohelp/desk-watch/state.json')))
 return {state,look:(when,waiting,options)=>run('look',when,{waiting,...options}),status:(when,options)=>run('status',when,options)}
}

const groups={
 'a timer can be present before a look, or long after the last one'(homes){
  const w=watcher(homes),hourly=watcher(homes,{every:60})
  assert.match(w.status(0).text,/no looks/i)
  w.look(0,[])
  hourly.look(0,[])
  assert.doesNotMatch(w.status(5).text,/delayed|stale/i)
  assert.doesNotMatch(hourly.status(45).text,/delayed|stale/i)
  assert.match(w.status(45).text,/delayed/i)
  const stale=w.status(1440)
  assert.equal(stale.code,0)
  assert.match(stale.text,/delayed/i)
  assert.match(stale.text,/stale/i)
  assert.equal(w.status(5,{missing:true}).code,1)
 },
 'the queue can answer before a separate desk connection check fails'(homes){
  const w=watcher(homes)
  assert.equal(w.look(0,[1],{disconnected:true}).code,1)
  const report=w.status(1)
  assert.equal(report.code,1)
  assert.match(report.text,/waiting.*1\b/i)
  assert.match(report.text,/disconnected/i)
  assert.equal(w.state().starts.length,0)
 },
 'a pause preserves the queue observation and holds a retry until looks resume'(homes){
  const w=watcher(homes)
  w.look(12,[1],{fail:true})
  w.look(15,[1])
  w.look(20,'pause')
  const paused=w.status(20)
  assert.equal(paused.code,0)
  assert.ok(paused.text.includes(time(15))&&paused.text.includes(time(20)))
  assert.doesNotMatch(paused.text,/next try/i)
  w.look(45,'pause')
  const overdue=w.status(45)
  assert.doesNotMatch(overdue.text,/next try/i)
  assert.match(overdue.text,/hold.*paused/i)
  assert.equal(w.state().retry.at,noon+42*minute)
  w.look(46,[1],{after:[]})
  w.look(51,[1])
  assert.equal(w.state().starts.length,2)
  assert.deepEqual(w.state().done,[1])
  assert.doesNotMatch(w.status(51).text,/paused|retry/i)
 },
 'a successful exit and a read of the original messages are separate evidence'(homes){
  for(const [after,left] of [[[],0],[[1],1],[[1,2],2],['error',null]]){
   const w=watcher(homes)
   assert.equal(w.look(0,[1,2],{after}).code,Number(left===2))
   const saved=w.state(),{text}=w.status(1)
   assert.deepEqual(w.state(),saved)
   assert.equal(saved.starts[0].after.left,left)
   assert.equal(saved.queue.waits,left===null?2:after.length)
   if(left===null){
    assert.match(text,/unavailable/i)
    assert.doesNotMatch(text,/0 of 2/)
   }
   else assert.ok(text.includes(left+' of 2'))
   w.look(5,[1,2])
   assert.equal(w.state().starts.length,1)
  }
 },
 'a legacy pause and a finished process cannot date the count or establish an empty queue'(homes){
  const w=watcher(homes,{history:{looked_at:noon,waits:1,paused:true,starts:[{at:noon-minute,for:1,how:'finished'}]}})
  const {text}=w.status(1)
  assert.match(text,/unknown/i)
  assert.doesNotMatch(text,/0 of 1|waiting then/i)
 },
}

/** What `status` may say, and what it may not. Every group runs, and each that fails is named. */
export function deskWatchStatusJourney(){
 const homes=[],failed=[]
 try{for(const [name,group] of Object.entries(groups))try{group(homes)}catch(cause){failed.push(new Error(name,{cause}))}}
 finally{for(const home of homes)rmSync(home,{recursive:true,force:true})}
 if(failed.length)throw new AggregateError(failed,'desk-watch status')
}
