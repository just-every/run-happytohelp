import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import {openSync,writeSync} from 'node:fs'
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname,join,matchesGlob,relative,resolve} from 'node:path'
import {unstable_getMiniflareWorkerOptions} from 'wrangler'
import {applyMigrations} from '../../journeys/kit/app.mjs'

// The Worker that `rer build` emitted, unchanged, over local D1, R2, Durable Objects, queue and cron. clock.c
// moves the wall clock of workerd and its SQLite, so a working week passes in about a minute (Linux with a C compiler).
// Only the network edge is a fake: `outbound` answers and records what the Worker sends out.
const require=createRequire(import.meta.url),{Miniflare,convertV4MiniflareOptions}=createRequire(require.resolve('wrangler'))('miniflare')
const emitted=resolve(new URL('../../../dist/server/wrangler.json',import.meta.url).pathname)
const RealDate=Date

export async function startBuiltApp({bindings={},outbound,origin,cf}){
 const directory=await mkdtemp(join(tmpdir(),'h2h-week-')),clock=join(directory,'clock'),shift=openSync(clock,'w'),requests=[]
 let ahead=0
 const setClock=at=>{ahead=at-RealDate.now();const value=Buffer.alloc(8);value.writeBigInt64LE(BigInt(ahead));writeSync(shift,value,0,8,0)}
 setClock(RealDate.now())
 execFileSync('cc',['-shared','-fPIC','-O2','-o',join(directory,'clock.so'),new URL('./clock.c',import.meta.url).pathname])
 Object.assign(process.env,{LD_PRELOAD:join(directory,'clock.so'),WEEK_CLOCK:clock})
 // The signer in this process keeps the same calendar as the Worker.
 globalThis.Date=class extends RealDate{
  constructor(...args){super(...(args.length?args:[RealDate.now()+ahead]))}
  static now(){return RealDate.now()+ahead}
 }
 const {workerOptions,main}=unstable_getMiniflareWorkerOptions(emitted),{modulesRules,...options}=workerOptions,root=dirname(main),modules=[]
 for(const entry of await readdir(root,{withFileTypes:true,recursive:true})){
  if(!entry.isFile())continue
  const path=join(entry.parentPath,entry.name),rule=modulesRules.find(rule=>rule.include.some(glob=>matchesGlob(relative(root,path),glob)))
  if(rule)modules.push({type:rule.type,path})
 }
 modules.sort((a,b)=>(b.path===main)-(a.path===main))
 const outboundService=async request=>{
  const entry={url:request.url,method:request.method,headers:Object.fromEntries(request.headers),body:request.method==='GET'?'':await request.clone().text(),at:Date.now()}
  requests.push(entry)
  return outbound(request,entry)
 }
 let current={...bindings},mf,db
 const start=async()=>{
  mf=new Miniflare(convertV4MiniflareOptions({...options,name:'h2h-week',modules,modulesRoot:root,cf,unsafeTriggerHandlers:true,
   bindings:{...options.bindings,...Object.fromEntries(Object.entries(current).filter(([,value])=>value!==undefined))},outboundService,
   resourcePersistencePath:join(directory,'state'),resourceTmpPath:join(directory,'tmp')}))
  await mf.ready
  db=await mf.getD1Database('DB')
 }
 const call=async(path,{body,token,method=body===undefined?'GET':'POST',headers={},status}={})=>{
  const response=await mf.dispatchFetch(origin+path,{method,redirect:'manual',body:body===undefined?undefined:JSON.stringify(body),
   headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{}),...headers}})
  const text=await response.text()
  let data
  try{data=text?JSON.parse(text):null}catch{data=text}
  if(status!==undefined&&response.status!==status)throw new Error(`${path}: expected ${status}, got ${response.status}: ${text.slice(0,500)}`)
  return {status:response.status,headers:response.headers,data}
 }
 try{
  await start()
  await applyMigrations(db)
 }catch(error){await mf?.dispose();await rm(directory,{recursive:true,force:true});throw error}
 return {
  origin,call,requests,setClock,
  get db(){return db},
  async ok(path,options={}){const {status,data}=await call(path,options);if(status<200||status>299)throw new Error(`${path}: ${status} ${JSON.stringify(data).slice(0,500)}`);return data},
  first:(sql,...args)=>db.prepare(sql).bind(...args).first(),
  sql:async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results,
  async configure(changes){await mf.dispose();current={...current,...changes};await start()},
  async tick(){const result=await (await mf.getWorker()).scheduled({cron:'* * * * *',scheduledTime:new Date()});if(result.outcome!=='ok')throw new Error('scheduled tick: '+result.outcome)},
  async close(){await mf.dispose();await rm(directory,{recursive:true,force:true});delete process.env.LD_PRELOAD;globalThis.Date=RealDate},
 }
}
