import type {Env} from './env'
import {workflowEnvironment,workflowNow} from '../modules/workflows/clock'
import {rerMail} from '../modules/integrations/rer-mail-contract'
import {expireRerMailOrphans} from '../modules/integrations/rer-mail-retention'
import {followCompany} from '../edition/agent-door/ai-stop'
import {scheduledWork} from './scheduled-due'
import {pruneCounters} from './scheduled-recovery'
import {requestScheduledPass} from './scheduled-door'
import {wakeDesks} from '../modules/outside-desk/look'

/** One discovery query decides the minute. Due work runs as one request to a
 * Durable Object (platform/scheduled-door), so the Cron invocation stays a thin
 * call inside Workers Free's 10 ms CPU; an idle minute keeps its cheap prunes here. */
export async function scheduledTick(event:ScheduledController,env:Env){
 const now=Date.now(),minute=Math.floor(event.scheduledTime/60000)
 const maintenance=minute%15===0
 const clock=await workflowEnvironment(env)
 // Before any work that could write to a customer. A failure here must not stop the minute.
 try{await followCompany(clock,true)}catch(error){console.error('The assistant and automatic messages could not follow the company',error)}
 try{await wakeDesks(env,now)}catch(error){console.error('The other desk could not be looked at',error)}
 const {work,counters}=await scheduledWork(clock,now,workflowNow(clock),minute)
 if(work){
  await requestScheduledPass(env,{maintenance,workflowScope:work===1?null:work})
  return
 }
 if(counters)await pruneCounters(clock,now)
 // Orphaned transport copies are at least a week old. The bounded bucket list
 // also covers copies whose process died before committing any database row.
 if(maintenance&&rerMail(clock))await expireRerMailOrphans(clock)
}
