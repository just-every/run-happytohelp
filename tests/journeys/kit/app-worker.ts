import {app} from '../../../src/app'
import {consumeQueue} from '../../../src/queue'
import {deliverJobs} from '../../../src/platform/job-door'
import {runScheduledInvocation} from '../../../src/platform/scheduled'
import {scheduledTick} from '../../../src/platform/scheduled-tick'
import {routeRule} from '../../../src/modules/access/route-permissions'
import {handleEmail} from '../../../src/modules/integrations'
import {isPublicSitePath} from '../../../src/modules/public-site/path'
import {publicHelpHostResponse,publicSiteRoutes} from '../../../src/modules/public-site'
import {guardOverload} from '../../../src/platform/d1-overload'
import {knowledgeStatements} from './knowledge-statements'
import {laterRequest} from './moved-clock'
import type {Env} from '../../../src/platform/env'
import {startedEnv} from '../../../src/platform/start-env'
export {ConversationSocket} from '../../../src/modules/conversations/socket'

// The real application router over real D1/R2/Durable Objects. With
// H2H_TEST_CAPTURE_QUEUE, queued jobs wait for the test to run them, so a test
// controls when background work happens; otherwise the Miniflare queue runs them.
const captured:unknown[]=[]
// This entry stands below src/server.ts, so the owner's choice about the Business is applied here as it is there.
const bindings=(bound:Env):Env=>{const env=bound.RER_BUSINESS_ACCESS?startedEnv(bound):bound;return env.H2H_TEST_CAPTURE_QUEUE?{...env,JOBS:{send:async(job:unknown)=>{captured.push(job)},sendBatch:async(batch:{body:unknown}[])=>{captured.push(...batch.map(item=>item.body))}} as unknown as Env['JOBS']}:env}
// Count all three cron branches against the same enforced platform limit.
const writing=(sql:string)=>/^\s*(?:INSERT|UPDATE|DELETE|REPLACE)\b/i.test(sql)||/^\s*WITH\b[\s\S]*\b(?:INSERT|UPDATE|DELETE|REPLACE)\b/i.test(sql)
function scheduledMeter(db:D1Database){
 const counts={statements:0,calls:0,refused:0,pruned:false,writes:0,rowsRead:0,rowsWritten:0},consumers:Record<string,{statements:number;completed:boolean}>={}
 const database=(name:string,input=db):D1Database=>{
  const rebase=(input as any)[Symbol.for('happytohelp.d1.layer')];if(rebase)return rebase((inner:D1Database)=>database(name,inner))
  const own=consumers[name]={statements:0,completed:false},raw=new WeakMap<object,D1PreparedStatement>(),sqls=new WeakMap<object,string>()
  const hit=(n:number,sql='')=>{if(name==='invocation'&&n===1&&writing(sql))counts.writes++;if(counts.statements+n>1000){counts.refused++;throw new Error('D1 invocation statement limit')}if(name==='invocation'){counts.statements+=n;counts.calls++};own.statements+=n;if(sql.includes('DELETE FROM abuse_counters'))counts.pruned=true}
  const read=(result:any)=>{if(name==='invocation')for(const item of Array.isArray(result)?result:[result]){counts.rowsRead+=Number(item?.meta?.rows_read||0);counts.rowsWritten+=Number(item?.meta?.rows_written||0)};return result}
  const wrap=(statement:D1PreparedStatement,sql:string):D1PreparedStatement=>{
   // first() reads through all() so the rows the statement read are counted.
   const first=async(column?:string)=>{hit(1,sql);const rows=read(await statement.all()).results;return column===undefined?rows[0]??null:rows[0]?.[column]??null}
   const result={bind:(...args:unknown[])=>wrap(statement.bind(...args),sql),first,...Object.fromEntries(['all','run','raw'].map(key=>[key,async(...args:unknown[])=>{hit(1,sql);return read(await (statement as any)[key](...args))}]))} as D1PreparedStatement
   raw.set(result,statement);sqls.set(result,sql);return result
  }
  return {prepare:(sql:string)=>wrap(input.prepare(sql),sql),batch:async(statements:D1PreparedStatement[])=>{hit(statements.length);if(name==='invocation')counts.writes+=statements.filter(statement=>writing(sqls.get(statement)??'')).length;return read(await input.batch(statements.map(statement=>raw.get(statement)??statement)))},exec:()=>{throw new Error('Cron exec is not metered')},dump:()=>db.dump()} as D1Database
 }
 return {counts,consumers,database}
}
// Storage faults for one request, named by test-only headers. x-test-before-batch
// and x-test-after-batch run a real D1 write around each atomic batch, as a
// concurrent request would; x-test-fault fails D1 or R2 before or after commit,
// or makes the queue refuse (queue-unavailable) or silently lose (queue-lost) sends.
// db-once throws before the Kth matching D1 statement; db-interrupt commits
// that statement, then denies all further storage/queue work for this invocation.
// x-test-statement-at supplies K, with optional x-test-statement SQL matching.
// d1-overloaded answers D1's overload error from the Kth matching statement on, for
// x-test-overloads statements (every one when absent), across the whole invocation.
const faulted=(request:Request,env:Env):Env=>{
 const before=request.headers.get('x-test-before-batch'),after=request.headers.get('x-test-after-batch'),fault=request.headers.get('x-test-fault')
 // x-test-before-statement runs a real D1 write once, just before the first statement (alone or in a batch)
 // matching x-test-statement; x-test-fault no-database refuses every database access.
 const beforeStatement=request.headers.get('x-test-before-statement'),statementPattern=request.headers.get('x-test-statement')
 if(!before&&!after&&!fault&&!beforeStatement)return env
 if(fault==='no-database')return {...env,DB:{prepare(){throw new Error('Database access forbidden')},batch(){throw new Error('Database access forbidden')},exec(){throw new Error('Database access forbidden')}} as unknown as D1Database}
 const DB=env.DB,FILES=env.FILES;let puts=0,fired=false,seen=0,faultFired=false,interrupted=false
 const counted=fault==='db-once'||fault==='db-interrupt'||fault==='d1-overloaded',at=Number(request.headers.get('x-test-statement-at')??1),pattern=statementPattern?new RegExp(statementPattern,'i'):undefined
 let overloads=Number(request.headers.get('x-test-overloads')??Infinity)
 const alive=()=>{if(interrupted)throw new Error('Injected invocation termination')}
 const checkpoint=(sqls:string[])=>{
  alive()
  if(!counted||faultFired)return false
  for(const sql of sqls)if(!pattern||pattern.test(sql)){
   if(fault==='d1-overloaded'){if(++seen>=at&&overloads-->0)throw new Error('D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.');continue}
   if(++seen===at){faultFired=true;if(fault==='db-once')throw new Error('Injected transient D1 failure');return true}
  }
  return false
 }
 const committed=(stop:boolean)=>{if(stop){interrupted=true;alive()}}
 const fire=async()=>{if(!fired){fired=true;await DB.exec(beforeStatement!)}}
 const targets=new WeakMap<object,D1PreparedStatement>(),sqls=new WeakMap<object,string>()
 const intercept=(statement:D1PreparedStatement,sql:string):D1PreparedStatement=>{const proxy=new Proxy(statement,{get(target,key){
  if(key==='bind')return (...values:unknown[])=>intercept(target.bind(...values),sql)
  if(key==='run'||key==='all'||key==='first'||key==='raw')return async(...args:unknown[])=>{const stop=checkpoint([sql]);if(beforeStatement&&pattern?.test(sql))await fire();const result=await (target as any)[key](...args);committed(stop);return result}
  const value=(target as any)[key];return typeof value==='function'?value.bind(target):value
 }});targets.set(proxy,statement);sqls.set(proxy,sql);return proxy}
 const prepare=(sql:string)=>{alive();return counted||beforeStatement&&pattern?.test(sql)?intercept(DB.prepare(sql),sql):DB.prepare(sql)}
 const queue=fault==='queue-unavailable'?{send:async()=>{throw new Error('Injected queue delivery failure')},sendBatch:async()=>{throw new Error('Injected queue delivery failure')}}:fault==='queue-lost'?{send:async()=>{},sendBatch:async()=>{}}:counted?{send:async(job:unknown)=>{alive();await env.JOBS.send(job as any)},sendBatch:async(jobs:any[])=>{alive();await env.JOBS.sendBatch(jobs)}}:undefined
 return {...env,...(queue?{JOBS:queue as unknown as Env['JOBS']}:{}),
  DB:{prepare,async exec(sql:string){const stop=checkpoint([sql]),result=await DB.exec(sql);committed(stop);return result},async batch(statements:D1PreparedStatement[]){
   const stop=checkpoint(statements.map(statement=>sqls.get(statement)??''))
   if(fault==='db-before')throw new Error('Injected D1 failure')
   if(before)await DB.exec(before)
   if(beforeStatement&&statements.some(statement=>pattern?.test(sqls.get(statement)??'')))await fire()
   const result=await DB.batch(statements.map(statement=>targets.get(statement)??statement))
   if(after)await DB.exec(after)
   if(fault==='db-after')throw new Error('Injected lost D1 response')
   committed(stop)
   return result
  }} as unknown as D1Database,
  FILES:{get:FILES.get.bind(FILES),head:FILES.head.bind(FILES),delete:FILES.delete.bind(FILES),list:FILES.list.bind(FILES),async put(...args:Parameters<R2Bucket['put']>){
   alive()
   if(fault==='second-copy'&&++puts===2)throw new Error('Injected R2 copy failure')
   if(fault==='unknown-copy'){await FILES.put(...args);throw new Error('Injected lost R2 response')}
   return FILES.put(...args)
  }} as unknown as R2Bucket,
 }
}
const worker={
 async fetch(request:Request,env:Env,context:ExecutionContext){
  env=faulted(request,bindings(env))
  const path=new URL(request.url).pathname
  if(path==='/_test/routes')return Response.json([...new Map(app.routes.filter(route=>route.method==='GET').map(route=>[route.path,{method:route.method,path:route.path}])).values()])
  if(path.startsWith('/_test/knowledge-')){const response=await knowledgeStatements(request,env,path);if(response)return response}
  if(path==='/_test/queue/take')return Response.json(captured.splice(0))
  // Mutating routes no role rule classifies: a collaborator is refused them by default, and the roles journey expects none.
  if(path==='/_test/unclassified-routes')return Response.json([...new Set(app.routes.filter(route=>!['GET','HEAD','OPTIONS','ALL'].includes(route.method)&&routeRule(route.method,route.path)===undefined).map(route=>`${route.method} ${route.path}`))])
  if(path==='/_test/queue/run'){
   const jobs=await request.json<any[]>(),acked:number[]=[],retried:number[]=[]
   await consumeQueue({messages:jobs.map((body,index)=>({id:String(index),body,ack(){acked.push(index)},retry(){retried.push(index)}}))} as any,env)
   return Response.json({acked,retried})
  }
  // The Email Worker entry for mail Miniflare's local trigger cannot parse (no usable From): the same
  // message shape Email Routing hands the Worker, with its rejection reported back.
  if(path==='/_test/email'){
   const url=new URL(request.url),raw=await request.arrayBuffer();let rejected:string|undefined
   await handleEmail({from:url.searchParams.get('from')||'',to:url.searchParams.get('to')||'',headers:new Headers(),raw:new Response(raw).body,rawSize:raw.byteLength,setReject:(reason:string)=>{rejected=reason},forward:async()=>{throw new Error('forward is not used')},reply:async()=>{throw new Error('reply is not used')}} as any,env,context)
   return Response.json({rejected})
  }
  // The cron tick; `after` runs the operator-mail dispatch that many milliseconds later, as a later tick would.
  if(path==='/_test/scheduled'){const {after=0}=await request.json<{after?:number}>().catch(()=>({after:0}));const originalNow=Date.now
   // Long retention journeys move the runtime clock, so the actual scheduled
   // integration sees the same time as the edge; application policy is untouched.
   const moved=after>=86400000||request.headers.get('x-test-clock')==='advance';if(moved)Date.now=()=>originalNow()+after
   const meter=scheduledMeter(env.DB)
   try{await runScheduledInvocation({...env,DB:meter.database('invocation')},{now:Date.now()+(moved?0:after),consumerEnv:(name,input)=>({...input,DB:meter.database(name,input.DB)})});for(const consumer of Object.values(meter.consumers))consumer.completed=true;delete meter.consumers.invocation;return Response.json({ran:true,...meter.counts,consumers:meter.consumers})}finally{Date.now=originalNow}}
  // x-test-door: public reaches the Worker entry's public doors (src/server.ts) in its order, under its overload
  // guard: a configured help host, then a public site path (help center, portal, request forms, alias API), then the
  // application (the native form posts those pages make).
  if(request.headers.get('x-test-door')==='public')return guardOverload(request,async()=>await publicHelpHostResponse(request,env)??(await isPublicSitePath(path,env)?publicSiteRoutes.fetch(request,env,context):app.fetch(request,env,context)))
  return app.fetch(request,env,context)
 },
 // The deployed Queue entry (src/server.ts): each message's job runs in the Durable Object.
 async queue(batch:MessageBatch<any>,env:Env){await deliverJobs(batch,env)},
 // The deployed Cron entry (src/server.ts), reached through Miniflare's scheduled trigger; its pass runs in the Durable Object.
 async scheduled(event:ScheduledController,env:Env){await scheduledTick(event,bindings(env))},
 // The deployed Email Worker entry (src/server.ts), reached through Miniflare's local email trigger.
 async email(message:ForwardableEmailMessage,env:Env,context:ExecutionContext){return handleEmail(message as any,bindings(env),context)},
}

// x-test-ahead: this many milliseconds later, for app.ahead in app.mjs.
// x-test-navigation: this host, in a browser's own navigation. The dispatch from Node sends its loopback host and its fetch's Sec-Fetch headers.
const atEdge=(request:Request)=>{const host=request.headers.get('x-test-navigation');if(!host)return request;const headers=new Headers(request.headers);headers.set('host',host);headers.set('sec-fetch-mode','navigate');headers.set('sec-fetch-dest','document');return new Request(request,{headers})}
export default {...worker,fetch:(received:Request,env:Env,context:ExecutionContext,request=atEdge(received))=>
 laterRequest(env,Number(request.headers.get('x-test-ahead')??0),DB=>metered(request,{...env,DB},context))}
async function metered(request:Request,env:Env,context:ExecutionContext){
 if(!request.headers.has('x-test-meter-d1'))return worker.fetch(request,env,context)
 const meter=scheduledMeter(env.DB),pending:Promise<unknown>[]=[],ctx={...context,waitUntil:(work:Promise<unknown>)=>{pending.push(work)}} as ExecutionContext
 const response=await worker.fetch(request,{...env,DB:meter.database('invocation')},ctx)
 await Promise.all(pending)
 const result=new Response(response.body,response)
 result.headers.set('x-test-d1-statements',String(meter.counts.statements));result.headers.set('x-test-d1-calls',String(meter.counts.calls));result.headers.set('x-test-d1-refused',String(meter.counts.refused));result.headers.set('x-test-d1-writes',String(meter.counts.writes));result.headers.set('x-test-d1-rows-read',String(meter.counts.rowsRead));result.headers.set('x-test-d1-rows-written',String(meter.counts.rowsWritten))
 return result
}
