import {knowledgeWriteEnvironment} from './modules/knowledge/write-boundary'
import {consumeTicketContinuation} from './modules/tickets/continuation'
import type {Env,Job,LegacyCleanupJob} from './platform/env'
import {boundedDatabase,queueStatements} from './platform/d1-budget'
import {consumeJob} from './jobs'
import {errorReason} from './platform/error-reason'
import {withWorkflowInvocation} from './modules/workflows/invocation'
import {PULL_JOB} from './modules/move-in/zendesk-source/notify'
export async function consumeQueue(batch:MessageBatch<Job|LegacyCleanupJob>,env:Env){
 const budget=boundedDatabase(env.DB,queueStatements.limit,queueStatements.reserve)
 env=withWorkflowInvocation({...env,DB:budget.database})
 for(const message of batch.messages){
  const job=message.body
  try{
   // Tombstone cleanup has no native workspace/session capability and must not
   // acquire the ordinary knowledge-write boundary or project activity guard.
   if(job.type==='legacy-package.cleanup'){await consumeJob(job,env);message.ack();continue}
   if(!('projectId' in job))throw new Error('Unsupported persisted job')
   // An import holds what the other service said word for word, as it does through the agent door, and stops at a
   // row that reads otherwise than its review. Text that repeats a help article is no exception.
   const jobEnv=job.type==='knowledge.upgrade'||job.type==='move-in'||job.type===PULL_JOB?env:knowledgeWriteEnvironment(env,()=>({projectId:job.projectId}))
   if(!await consumeTicketContinuation(job,jobEnv))await consumeJob(job,jobEnv)
   message.ack()
  }catch(error){console.error('Persisted job handler failed',job.type,job.id,errorReason(error));message.retry()}
 }
 return budget.metrics
}
