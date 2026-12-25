import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {CallResult} from '../../vendor/agent-base/modules/agent-door/types'
import {sameRules} from '../../modules/outside-desk/revision'
import type {RuleRow} from '../../modules/outside-desk/store'
import {ANSWER_TOOL,WITHDRAW} from './outside-desk-names'
import {UNKNOWN} from '../../vendor/agent-base/modules/agent-door/interrupted'
import {readSettled} from './interrupted-yes'
import {mayRead,notePrivate,ownerNote} from './owner-answers'
import {WITHDRAWN} from './withdraw-reply'

interface Asked extends ApprovalRecord {write_state:string|null;number:string;last_public_id:string|null;ticket_state:string;seen_at:number;asked_at:string|null}
const again='Read the ticket as it is now, with its private notes and the rules. If the customer still waits, write to what they said last, with a new idempotency_key.'
/** What became of answers that waited for the owner. An agent does not learn it otherwise: nobody calls it back. */
export async function ownerAnswers(env:Env,ctx:ToolContext,projectId:string,rules:readonly RuleRow[]){
 const results=await readSettled(env,ctx.origin,async()=>(await env.DB.prepare(`SELECT a.*,t.number,t.last_public_id,t.state ticket_state,t.seen_at,(SELECT state FROM outside_writes WHERE id=json_extract(a.result,'$.result.operation')) write_state,(SELECT asked.at FROM agent_door_audit asked WHERE asked.id=json_extract(a.saved,'$.decision_id')) asked_at FROM agent_door_approvals a JOIN outside_tickets t ON t.id=json_extract(a.saved,'$.args.id') AND t.project_id=?
  WHERE json_extract(a.saved,'$.tool')=? AND json_extract(a.saved,'$.tombstone') IS NULL ORDER BY a.rowid DESC LIMIT 30`).bind(projectId,ANSWER_TOOL).all<Asked>()).results)
 const read=await Promise.all(results.map(async row=>{const saved=JSON.parse(row.saved) as SavedApproval;return await mayRead(env,ctx,saved)?view(row,saved,ctx.now(),rules):null}))
 return read.filter(row=>row!==null)
}
function view(row:Asked,{args,expires_at,returned}:SavedApproval,now:number,rules:readonly RuleRow[]){
 const result=row.result?JSON.parse(row.result) as CallResult:null,base={id:args.id,number:row.number,approval_id:row.id}
 const say=(answer:string,next:string)=>({...base,answer,next})
 // The desk's own answer was lost at first. What HappyToHelp has heard from it since stands with the stored words.
 if(row.state==='executed'&&(result?.result as {answer?:{state?:string}}|undefined)?.answer?.state==='unconfirmed'&&row.write_state!=='done')return row.write_state&&reasonOf[row.write_state]?
  say('yes_not_sent',`He said yes, but the answer was not sent: ${reasons[reasonOf[row.write_state]!]}. ${again}`):say('yes_unknown',unsure)
 if(row.state==='executed')return say('yes_sent','He said yes and the answer went out. Nothing more is needed.')
 if(result?.code===UNKNOWN)return say('yes_unknown',unsure)
 if(row.state==='refused')return say('yes_not_sent',`He said yes, but the answer was not sent: ${reasons[result?.code??'']??'it was stopped'}. ${again}`)
 if(row.state==='rejected'){
  const note=ownerNote(result),no=say('no','He said no. Do not send these words. Leave a private note with what you suggest instead, or ask him.'+(note?' '+notePrivate:''))
  return note?{...no,owner_note:note}:no
 }
 if(result?.code===WITHDRAWN)return say('withdrawn','You took it back. Nothing was sent.')
 if(row.state==='expired'||now>=Date.parse(expires_at))return say('no_answer',`${returned?'He said yes once, but nothing was sent, and he did not answer again in time.':'He did not answer in time.'} Nothing was sent. ${again}`)
 // A yes now would send nothing, so the owner is not kept busy with it. Only a look since then can know: the agent read the ticket itself.
 if(row.seen_at>=Date.parse(row.asked_at??'')&&(row.ticket_state!=='waiting'||row.last_public_id!==args.last_message_id))return say('overtaken',`The customer wrote again, somebody answered in the other desk or the ticket can no longer be seen there, so his yes would send nothing. Take it back with ${WITHDRAW} and its approval_id. ${again}`)
 if(!sameRules(args.revision,rules))return say('overtaken',`${args.revision===undefined?'You wrote it before HappyToHelp noted which private notes and rules you had read':'The owner’s rules changed since you wrote it'}, so his yes would send nothing. Take it back with ${WITHDRAW} and its approval_id. ${again}`)
 return say('waiting',(returned?'He said yes, but nothing was sent, so he is asked once more by itself.':'He has not answered yet.')+' Do not send it again. When he says yes it goes out by itself.')
}
const unsure='He said yes, and HappyToHelp does not know yet whether the answer went out. Do not send it again. Read the ticket as it is now: if the answer is there, nothing more is needed. If it is still not there after some minutes, ask him before you write to the customer about this.'
const reasonOf:Record<string,string>={changed:'revision_conflict',refused:'desk_refused',failed:'desk_unreachable'}
const reasons:Record<string,string>={revision_conflict:'the customer wrote again, or somebody answered, left a private note or finished the ticket in the other desk, or the owner’s rules changed',approval_evidence_changed:'something he was shown had changed',agents_paused:'agents were paused',
 desk_reconnect:'the other desk no longer accepts the connection',desk_unreachable:'the other desk did not take it',desk_refused:'the other desk refused it to the person who connected it',desk_busy:'the other desk asked to wait'}
