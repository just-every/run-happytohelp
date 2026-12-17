import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import type {PlannedNotice} from '../../modules/workflows/delegated-rule-plan'
import type {V2Grant} from './effect-authority'

type Action={ruleId:string;version:number;index:number;digest:string;units:number}
type Execution={approval:string;execution:string;at:number;saved:string;marks:string;version:number}
type Reservation={approval:string;execution:string;at:number;digest:string;actions:Action[]}
export type NoticeGrant=V2Grant&{reservation?:Reservation}

const changed=():never=>{throw new Error('Delegated notice reservation unavailable')}
// Database time in whole milliseconds. unixepoch() alone rounds down to the second.
export const dbNowMs="CAST(unixepoch('subsec')*1000 AS INTEGER)"

// Base gives the decision and its execution different IDs. During the native
// write the execution audit and debit exist, but the approval has no result yet.
// Keep only their binding and the per-action measures in the immutable journal.
async function reservation(env:Env,g:V2Grant,fingerprint:string,actions:Action[],native?:string){
 const units=actions.reduce((sum,a)=>sum+a.units,0)
 const classes=JSON.stringify([{class:'customer-send',facts:{measure:units}},{class:'own-tool-work',facts:{measure:1}}])
 const phase=native===undefined
  ? "a.state='executing' AND a.result IS NULL AND c.state='pending' AND json_extract(x.row,'$.outcome')='running'"
  : `a.state='executed' AND c.state='done' AND c.outcome=a.result AND json_extract(x.row,'$.outcome')='done'
   AND json_extract(a.result,'$.outcome')='done' AND json_extract(a.result,'$.execution_id')=x.id
   AND json_extract(a.result,'$.receipt.approval_id')=a.id AND json_extract(a.result,'$.receipt.decision_id')=d.id
   AND json_extract(a.result,'$.receipt.approved_by')=json_array(?) AND json_extract(a.result,'$.result.operation')=?`
 const sql=`FROM agent_door_audit d
 JOIN agent_door_approvals a ON a.id=json_extract(d.row,'$.approval.id')
  AND json_extract(a.saved,'$.decision_id')=d.id AND json_extract(a.saved,'$.result.approval.id')=a.id
 JOIN agent_door_calls c ON c.decision_id=d.id AND c.agent=d.agent AND c.key=json_extract(a.saved,'$.claimKey')
  AND c.key=json_extract(d.row,'$.idempotency_key') AND c.digest=json_extract(a.saved,'$.digest')
 JOIN agent_door_audit x ON x.agent=d.agent AND json_extract(x.row,'$.decision_id')=d.id
  AND json_extract(x.row,'$.operation_id')=d.id AND json_extract(x.row,'$.approval.id')=a.id
  AND x.id=json_extract(x.row,'$.id') AND x.agent=json_extract(x.row,'$.agent.id')
 JOIN agent_door_usage u ON u.decision_id=x.id AND u.agent=d.agent AND u.seed='happytohelp'
  AND u.specialist IS json_extract(a.saved,'$.principal.agent.specialist')
  AND typeof(u.at)='integer' AND u.at/86400000=unixepoch()/86400
 JOIN agent_door_agents agent ON agent.id=d.agent AND agent.specialist IS u.specialist
 WHERE (d.id=? AND d.agent=? AND json_extract(d.row,'$.outcome')='pending'
  AND json_extract(d.row,'$.operation_id')=d.id AND json_extract(a.saved,'$.args.id')=?
  AND json_array_length(a.approvals)=1 AND json_extract(a.saved,'$.approvers')=json_array(?))
 AND (json_extract(a.saved,'$.evidence.effect.fingerprint')=?
  AND json_extract(d.evidence,'$.effect')=json_extract(a.saved,'$.evidence.effect')
  AND json_extract(x.evidence,'$.effect')=json_extract(d.evidence,'$.effect')
  AND json_extract(x.evidence,'$.classes')=u.classes AND json_extract(a.saved,'$.classes')=u.classes AND u.classes=?)
 AND json_extract(a.saved,'$.evidence.effect.leaseExpiresAt')>${dbNowMs}
 AND coalesce(json_extract(a.approvals,'$[0].owner_response_until'),?)>${dbNowMs}
 AND NOT EXISTS(SELECT 1 FROM agent_door_approvals other WHERE other.id<>a.id
  AND (json_extract(other.saved,'$.decision_id')=d.id OR json_extract(other.result,'$.execution_id')=x.id))
 AND (${phase})`
 const params=[g.operation,g.actor,g.ticket,'person:'+g.owner,fingerprint,classes,g.expires*1000,
  ...(native===undefined?[]:[g.ownerPerson,native])]
 const {results}=await env.DB.prepare(`SELECT a.id approval,x.id execution,u.at,a.saved,a.approvals marks,a.version ${sql} LIMIT 2`)
  .bind(...params).all<Execution>()
 if(results.length!==1)return changed()
 const {approval,execution,at,saved,marks,version}=results[0]
 const digest=await hashToken(JSON.stringify([g,fingerprint,approval,execution,at,saved,marks,version,actions]))
 // All bytes read above are checked again under the native batch write lock.
 const guard={sql:`EXISTS(SELECT 1 ${sql} AND (a.id=? AND x.id=? AND u.at=? AND a.saved=? AND a.approvals=? AND a.version=?))`,
  params:[...params,approval,execution,at,saved,marks,version]}
 return {binding:{approval,execution,at,digest,actions},guard}
}

export async function bindNoticeExecution(env:Env,grant:V2Grant,fingerprint:string,notices:PlannedNotice[],digests:string[]){
 const actions=notices.map(({ruleId,version,index,notice},i)=>{
  const units=new Set(notice.recipients.map(r=>r.email)).size
  if(!units||units!==notice.recipients.length||!digests[i])return changed()
  return {ruleId,version,index,digest:digests[i],units}
 })
 const {binding,guard}=await reservation(env,grant,fingerprint,actions)
 return {grant:{...grant,reservation:binding},guard}
}

export async function noticeReservationGuard(env:Env,notice:NoticeGrant,fingerprint:string,native:string,index:number,units:number){
 const {reservation:original,...grant}=notice
 if(!original||!native||!Array.isArray(original.actions)||original.actions[index]?.units!==units)return changed()
 const {binding,guard}=await reservation(env,grant,fingerprint,original.actions,native)
 if(binding.approval!==original.approval||binding.execution!==original.execution||
    binding.at!==original.at||binding.digest!==original.digest)return changed()
 return {guard,actions:original.actions}
}
