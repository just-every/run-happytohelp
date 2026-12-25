// Install the demo's effect guard before loading any event handlers.
import {withDemo} from './vendor/base/modules/demo/index.mjs'
import {withCompany} from './edition/first-run'
import type {Env,Job} from './platform/env'
import {DurableObject} from 'cloudflare:workers'
import {deliverJobs} from './platform/job-door'
import type {ConversationSocket as Socket} from './modules/conversations/socket'
import {originalRequest,dispatchDoor} from './modules/conversations/dispatch-door'
import {fetchEntry} from './modules/conversations/request-dispatch'
import {startEnv,startFault} from './platform/start-env'
import {withOwnerAddress} from './platform/owner-address'
import {clearBusinessAccess,startBusinessAccess} from './edition/agent-door/business-access-start'

// Export the existing class name without evaluating socket authorization, presence or Start in the HTTP Worker.
export class ConversationSocket extends DurableObject<Env> {
 private socketInstance?:Promise<Socket>
 constructor(ctx:DurableObjectState,env:Env){super(ctx,startEnv(env)??env)}
 private socket(){
  return this.socketInstance??=import('./modules/conversations/socket').then(({ConversationSocket})=>new ConversationSocket(this.ctx,this.env))
 }
 async alarm(){return (await this.socket()).alarm()}
 async webSocketMessage(ws:WebSocket,message:string|ArrayBuffer){return (await this.socket()).webSocketMessage(ws,message)}
 async webSocketClose(ws:WebSocket,code:number,reason:string){return (await this.socket()).webSocketClose(ws,code,reason)}
 async webSocketError(ws:WebSocket){return (await this.socket()).webSocketError(ws)}
 async fetch(request:Request){
  if(request.url!==dispatchDoor)return (await this.socket()).fetch(request)
  const {fetchRequest}=await import('./server-fetch')
  const execution={waitUntil:(work:Promise<unknown>)=>this.ctx.waitUntil(work),passThroughOnException(){}} as ExecutionContext
  return fetchRequest(originalRequest(request),this.env,execution)
 }
}

const worker = {
 fetch:fetchEntry,
 async queue(batch:MessageBatch<Job>,env:Env){
  await deliverJobs(batch,env)
 },
 async scheduled(event:ScheduledController,env:Env){
  await (await import('./platform/scheduled-tick')).scheduledTick(event,env)
 },
 async email(message:ForwardableEmailMessage,env:Env,execution:ExecutionContext){
  await (await import('./modules/conversation-actions/partner-gateway')).handleEmail(message,env,execution)
 },
} satisfies ExportedHandler<Env,Job>

const companyWorker = withCompany(worker)
const handlers = withDemo({
 ...worker,
 async fetch(request:Request,env:Env,ctx:ExecutionContext){return (await companyWorker(env)).fetch(request,env,ctx)},
 async queue(batch:MessageBatch<Job>,env:Env){return (await companyWorker(env)).queue(batch,env)},
 async scheduled(event:ScheduledController,env:Env){return (await companyWorker(env)).scheduled(event,env)},
},{
 seed:async(...args:Parameters<typeof import('./demo').seedDemo>)=>(await import('./demo')).seedDemo(...args),
 owner:async(...args:Parameters<typeof import('./demo').demoOwner>)=>(await import('./demo')).demoOwner(...args),
})
// The Worker applies its start settings once, for every handler (src/platform/start-env.ts).
const started=async(env:Env)=>{const applied=startEnv(env);if(!applied)throw new Error(startFault);await startBusinessAccess(applied);return withOwnerAddress(applied)}
export default {
 async fetch(request:Request,env:Env,ctx:ExecutionContext){
  const applied=startEnv(env)
  return applied?handlers.fetch(request,applied,ctx):new Response(startFault,{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})
 },
 async queue(batch:MessageBatch<Job>,env:Env){return handlers.queue(batch,await started(env))},
 async scheduled(event:ScheduledController,env:Env){const applied=await started(env);await clearBusinessAccess(applied);return handlers.scheduled(event,applied)},
 async email(message:ForwardableEmailMessage,env:Env,ctx:ExecutionContext){return handlers.email(message,await started(env),ctx)},
} satisfies ExportedHandler<Env,Job>
