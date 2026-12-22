import type {Env} from '../../../platform/env'
import {auditStatement} from '../../audit/record'
import {followOf} from '../follow-authority'
import type {ImportActor} from '../routes'
import {covered,pullBatches} from './approval'
import type {PullContext} from './context'
import {enqueuePull} from './notify'
import {HOLD_MS,savePull,type PullRow} from './pull-store'
import {resumeBatches} from './takeover'

/** A pull the company's agent runs under the owner's yes, not one a person runs in the browser. */
export const follows=(pull:Pick<PullRow,'session_hash'>)=>!!followOf(pull.session_hash)

/** The owner's yes to following covers each reviewed batch of the agent's pull, as Approve and import does for a person's. */
export async function approveOwn(ctx:PullContext){
 const {env,pull}=ctx,approval=covered(await pullBatches(env,pull.id)).map(batch=>({runId:batch.run_id,fingerprint:batch.review_fingerprint!}))
 ctx.patch.approval_json=JSON.stringify(approval);ctx.patch.approved_at=Date.now();ctx.state='applying';ctx.phase='apply'
 if(approval.length)ctx.statements.push(auditStatement(env.DB,{projectId:pull.project_id,category:'data',action:'import.pull.approved',actor:{type:'user',id:pull.actor_id},source:'rer',target:{type:'import',id:pull.id},detail:{vendor:'zendesk',batches:approval.length,follow:followOf(pull.session_hash)!}}))
}

/** Hours with nothing new leave one row, not one each: a finished pull takes the place of the empty ones before it. */
const EMPTIES_MS=7*24*60*60*1000
export function finishPull(ctx:PullContext){
 ctx.state='applied';ctx.phase='done'
 if(follows(ctx.pull))ctx.statements.push(ctx.env.DB.prepare(`DELETE FROM move_in_zendesk_pulls WHERE project_id=? AND created_at>? AND id<>? AND state='applied' AND substr(session_hash,1,7)='follow:'
  AND NOT EXISTS(SELECT 1 FROM move_in_zendesk_pull_runs r WHERE r.pull_id=move_in_zendesk_pulls.id) AND NOT EXISTS(SELECT 1 FROM move_in_zendesk_refusals r WHERE r.pull_id=move_in_zendesk_pulls.id)`).bind(ctx.pull.project_id,Date.now()-EMPTIES_MS,ctx.pull.id))
}

/** The agent's next call goes on with a pull that stopped, or whose background step was lost, from its last checkpoint. */
export async function continueFollow(env:Env,pull:PullRow,actor:ImportActor){
 const now=Date.now(),lost=!pull.error&&now-pull.updated_at>HOLD_MS&&pull.next_at<now&&(pull.lease_until??0)<now
 if(!pull.error&&!lost)return false
 await resumeBatches(env,pull,actor)
 await savePull(env,{...pull,session_hash:actor.session_hash},{error:null,next_at:0,session_hash:actor.session_hash})
 await enqueuePull(env,pull)
 return true
}
