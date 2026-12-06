import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {draftOperationPrefix} from '../../modules/conversations/draft-operation'
import {INSTALLER_TOKEN} from '../../vendor/agent-base/modules/agent-door/installer-grants'
import {draftJobTool} from '../delegation/draft-job'
import {specialistWriteTool} from '../delegation/specialist-job'

interface ExecutionReceipt {
 client_id:string
 decision_id:string
 persisted_draft_delta:number
 delivery_delta:number
}

interface DraftReply {
 result?:{isError?:boolean;structuredContent?:Partial<ExecutionReceipt>;_meta?:{'com.runeditrun/decision'?:{id?:string}}}
}

// The door has already authenticated, applied policy and recorded this reply. On a
// replay its decision names a new audit row; an approved call also has a distinct
// execution row. Use the saved outcome and executing client. Erasure can retire
// the wake before its first call, which then records its own zero-draft outcome.
export async function draftExecutionReceipt(env:Env,request:Request,response:Response){
 const token=request.headers.get('Authorization')?.match(/^Bearer[ \t]+([^\s]+)$/i)?.[1]
 const name=request.headers.get('Mcp-Name')
 if(!token||!INSTALLER_TOKEN.test(token)||(name!==null&&name!==draftJobTool&&name!==specialistWriteTool)||response.status!==200||
    response.headers.get('Content-Type')?.split(';')[0]!=='application/json')return response

 const {result}=await response.clone().json<DraftReply>()
 const decision=result?._meta?.['com.runeditrun/decision']?.id
 const counts=result?.structuredContent
 if(result?.isError!==false||!decision||!counts||!('persisted_draft_delta' in counts))return response
 const receipt=await env.DB.prepare(`SELECT json_extract(execution.row,'$.client_id') AS client_id,
   c.decision_id,json_extract(c.outcome,'$.result.persisted_draft_delta') AS persisted_draft_delta,
   json_extract(c.outcome,'$.result.delivery_delta') AS delivery_delta
  FROM agent_door_audit reply
  JOIN agent_door_calls c ON c.agent=reply.agent AND c.key=json_extract(reply.row,'$.idempotency_key')
   AND c.decision_id=coalesce(json_extract(reply.row,'$.replay_of'),reply.id)
  JOIN agent_door_audit execution ON execution.id=coalesce(json_extract(c.outcome,'$.execution_id'),c.decision_id)
  JOIN agent_door_installer_grants g ON g.token_hash=?1 AND g.agent=execution.agent
   AND 'installer-grant:'||g.id=json_extract(execution.row,'$.client_id')
  JOIN h2h_draft_work_grants live ON live.grant_id=g.id AND live.project_id=g.project_id
  LEFT JOIN h2h_agent_operations op ON op.id=?2||c.decision_id AND op.project_id=g.project_id
   AND op.agent_id=g.agent AND op.sponsor_id=g.sponsor AND op.tool=json_extract(execution.row,'$.tool')
   AND op.target_type='conversation' AND op.target_id<>''
  WHERE reply.id=?4 AND json_extract(reply.row,'$.client_id')=json_extract(execution.row,'$.client_id')
   AND execution.agent=c.agent AND json_extract(execution.row,'$.sponsor.id')=g.sponsor
   AND json_extract(execution.row,'$.tool') IN (?3,?5)
   AND json_extract(execution.row,'$.idempotency_key')=c.key AND json_extract(execution.row,'$.outcome')='done'
   AND json_extract(c.outcome,'$.decision.id')=c.decision_id AND c.state='done'
   AND json_extract(c.outcome,'$.result.persisted_draft_delta')=(op.id IS NOT NULL)`)
  .bind(await hashToken(token),draftOperationPrefix,draftJobTool,decision,specialistWriteTool).first<ExecutionReceipt>()
 if(!receipt||receipt.delivery_delta!==0||receipt.delivery_delta!==counts.delivery_delta||
    receipt.persisted_draft_delta!==counts.persisted_draft_delta)throw Error('draft_execution_receipt_unavailable')

 // Keep the two count projections and the existing approval/review envelopes
 // intact for callers that validate every field in the MCP result.
 response.headers.set('Rer-Execution-Receipt',JSON.stringify(receipt))
 return response
}
