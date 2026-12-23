import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {CallResult} from '../../vendor/agent-base/modules/agent-door/types'
import {ANSWER_TOOL,WITHDRAW} from './outside-desk-names'
import {mayRead} from './owner-answers'
import {WITHDRAWN} from './withdraw-reply'

interface Asked extends ApprovalRecord {number:string;last_public_id:string|null;ticket_state:string;seen_at:number;asked_at:string|null}
const again='Read the ticket as it is now. If the customer still waits, write to what they said last, with a new idempotency_key.'
/** What became of answers that waited for the owner. An agent does not learn it otherwise: nobody calls it back. */
export async function ownerAnswers(env:Env,ctx:ToolContext,projectId:string){
 const {results}=await env.DB.prepare(`SELECT a.*,t.number,t.last_public_id,t.state ticket_state,t.seen_at,(SELECT asked.at FROM agent_door_audit asked WHERE asked.id=json_extract(a.saved,'$.decision_id')) asked_at FROM agent_door_approvals a JOIN outside_tickets t ON t.id=json_extract(a.saved,'$.args.id') AND t.project_id=?
  WHERE json_extract(a.saved,'$.tool')=? AND json_extract(a.saved,'$.tombstone') IS NULL ORDER BY a.rowid DESC LIMIT 30`).bind(projectId,ANSWER_TOOL).all<Asked>()
 const read=await Promise.all(results.map(async row=>{const saved=JSON.parse(row.saved) as SavedApproval;return await mayRead(env,ctx,saved)?view(row,saved,ctx.now()):null}))
 return read.filter(row=>row!==null)
}
function view(row:Asked,{args,expires_at}:SavedApproval,now:number){
 const result=row.result?JSON.parse(row.result) as CallResult:null,base={id:args.id,number:row.number,approval_id:row.id}
 const say=(answer:string,next:string)=>({...base,answer,next})
 if(row.state==='executed')return say('yes_sent','He said yes and the answer went out. Nothing more is needed.')
 if(row.state==='refused')return say('yes_not_sent',`He said yes, but the answer was not sent: ${reasons[result?.code??'']??'it was stopped'}. ${again}`)
 if(row.state==='rejected')return say('no','He said no. Do not send these words. Leave a private note with what you suggest instead, or ask him.')
 if(result?.code===WITHDRAWN)return say('withdrawn','You took it back. Nothing was sent.')
 if(row.state==='expired'||now>=Date.parse(expires_at))return say('no_answer',`He did not answer in time. Nothing was sent. ${again}`)
 // A yes now would send nothing, so the owner is not kept busy with it. Only a look since then can know: the agent read the ticket itself.
 if(row.seen_at>=Date.parse(row.asked_at??'')&&(row.ticket_state!=='waiting'||row.last_public_id!==args.last_message_id))return say('overtaken',`The customer wrote again or somebody answered in the other desk, so his yes would send nothing. Take it back with ${WITHDRAW} and its approval_id. ${again}`)
 return say('waiting','He has not answered yet. Do not send it again. When he says yes it goes out by itself.')
}
const reasons:Record<string,string>={revision_conflict:'the customer wrote again, or somebody answered or finished the ticket in the other desk',approval_evidence_changed:'something he was shown had changed',agents_paused:'agents were paused',
 desk_reconnect:'the other desk no longer accepts the connection',desk_unreachable:'the other desk did not take it',desk_refused:'the other desk refused it',desk_busy:'the other desk asked to wait'}
