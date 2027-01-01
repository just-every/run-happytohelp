import {statusReport} from '../../modules/outside-desk/answer-status'
import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {CallResult} from '../../vendor/agent-base/modules/agent-door/types'
import {sameRules} from '../../modules/outside-desk/revision'
import {DeskError} from '../../modules/outside-desk/contract'
import {openDesk,type DeskRow,type RuleRow,type TicketRow} from '../../modules/outside-desk/store'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/errors'
import {checkedThread,threadNow,type Current} from './outside-desk-shared'
import {ANSWER_TOOL,READ,WITHDRAW} from './outside-desk-names'
import {UNKNOWN} from '../../vendor/agent-base/modules/agent-door/interrupted'
import {readSettled} from './interrupted-yes'
import {mayRead,notePrivate,ownerNote} from './owner-answers'
import {hasRunOut,runOutNext,runsOutAt} from './runs-out'
import {ownRequest,proposal,waiting} from './waiting-answers'
import {recheck,type Reminder} from './reply-plan'
import {WITHDRAWN} from './withdraw-reply'

interface Asked extends ApprovalRecord {status:string|null;write_state:string|null;number:string;ticket:string;asked_at:string|null}
/** One waiting answer beside its ticket as the last look left it. */
interface Held {row:Asked;saved:SavedApproval;ticket:TicketRow}
/** The desk is asked about at most this many of them for one list, the newest first. */
const askedEach=5
const again='Read the latest messages, private notes and rules. Stop routine work unless the customer still waits. Check earlier promises. Only a finished Freshdesk ticket can take a separate follow-up for news owed or requested, with one explicit yes.'
/** What became of answers that waited for the owner. An agent does not learn it otherwise: nobody calls it back. */
export async function ownerAnswers(env:Env,ctx:ToolContext,desk:DeskRow,rules:readonly RuleRow[],offset=0,ticket?:{id:string;now:Current}){
 if(!ctx.scopes.includes(ANSWER_TOOL)||!ctx.scopes.includes(READ))return {answers:[],next_answer_offset:null}
 // Keep live requests ahead of history. The ticket carries whole replies (up
 // to 20,000 characters apiece), so it takes fewer at a time.
 const size=ticket?2:30,at=new Date(ctx.now()).toISOString()
 const pending="a.state='pending' AND json_extract(a.saved,'$.expires_at')>?"
 const rows=await readSettled(env,ctx.origin,async()=>(await env.DB.prepare(`SELECT a.*,t.number,
   json_object('id',t.id,'project_id',t.project_id,'number',t.number,'state',t.state,'stamp',t.stamp,'last_public_id',t.last_public_id,'seen_at',t.seen_at) ticket,
   w.state write_state,json_extract(w.rests_on,'$.status') status,asked.at asked_at
  FROM agent_door_approvals a JOIN outside_tickets t ON t.id=json_extract(a.saved,'$.args.id') AND t.project_id=? AND t.state<>'erased'
  LEFT JOIN agent_door_audit asked ON asked.id=json_extract(a.saved,'$.decision_id')
  LEFT JOIN outside_writes w ON w.id=json_extract(a.result,'$.result.operation') AND w.ticket_id=t.id
  WHERE json_extract(a.saved,'$.tool')=? AND json_extract(a.saved,'$.principal.agent.id')=?
   AND json_extract(a.saved,'$.principal.person.id')=? AND json_extract(a.saved,'$.tombstone') IS NULL
   AND json_extract(a.saved,'$.principal.clientId') IS ? AND json_extract(a.saved,'$.principal.consent') IS ?
   ${ticket?`AND ${pending} AND t.id=? ORDER BY`:`ORDER BY (${pending}) DESC,`} a.rowid DESC LIMIT ? OFFSET ?`)
  .bind(desk.project_id,ANSWER_TOOL,ctx.agent.id,ctx.person.id,ctx.clientId??null,ctx.consent??null,at,...ticket?[ticket.id]:[],size+1,offset).all<Asked>()).results)
 const all=await Promise.all(rows.slice(0,size).map(async(row):Promise<Held|null>=>{
  const saved=JSON.parse(row.saved) as SavedApproval
  return ownRequest(ctx,saved)&&await mayRead(env,ctx,saved)?{row,saved,ticket:JSON.parse(row.ticket)}:null
 }))
 const held=all.filter(item=>item!==null)
 const unsure=ticket?[]:held.filter(item=>item.row.state==='pending'&&!item.row.result&&ctx.now()<Date.parse(item.saved.expires_at)&&!overtakenHere(item)&&changedSince(item)).slice(0,askedEach)
 const moved=new Set(unsure.length?await movedThere(env,desk,unsure):[])
 const overtaken=(item:Held)=>{
  if(!ticket)return overtakenHere(item)||moved.has(item.row.id)
  try{checkedThread(ticket.now,item.saved.args,desk.vendor==='freshdesk');return false}
  catch(error){if(error instanceof ToolRefusal)return true;throw error}
 }
 const shown=held.map(item=>({item,told:view(item,desk.vendor,ctx.now(),rules,overtaken(item))}))
 const count=shown.filter(({told})=>waiting(told.answer)).length
 const room=ticket?Infinity:Math.floor(16000/Math.max(1,count))
 const answers=shown.flatMap(({item:{row,saved},told})=>row.state==='pending'&&waiting(told.answer)?
  [{...told,...proposal(saved,row.asked_at,room)}]:ticket?[]:[told])
 return {answers,next_answer_offset:rows.length>size?offset+size:null}
}
/** Only a look since it was asked can know: the agent read the ticket itself. That the ticket no longer waits says nothing: the agent's own
 * short note answered it too, and a yes still sends the words. */
const overtakenHere=({row,saved,ticket}:Held)=>ticket.seen_at>=Date.parse(row.asked_at??'')&&((ticket.state==='finished')!==(saved.args.finished===true)||ticket.last_public_id!==saved.args.last_message_id)
/** Something about the ticket moved there after the agent asked, or shortly before: the desk's clock is not ours. */
const changedSince=({row,ticket}:Held)=>ticket.stamp===''||Date.parse(ticket.stamp)>=Date.parse(row.asked_at??'')-60000
/** What moved can be a tag, which changes nothing, or a teammate's private note, which stops the answer. The desk is read as the yes itself
 * would read it. Without its answer nobody knows, and the request is told as one that waits. */
async function movedThere(env:Env,desk:DeskRow,held:readonly Held[]){
 try{
  const there=await openDesk(env,desk)
  return (await Promise.all(held.map(async ({row,saved:{args},ticket})=>{
   try{await threadNow(env,there,ticket,args,true);return null}
   catch(error){if(error instanceof ToolRefusal)return row.id;throw error}
  }))).filter(id=>id!==null)
 }catch(error){if(error instanceof DeskError)return [];throw error}
}
function view({row,saved:{args,expires_at,returned}}:Held,vendor:DeskRow['vendor'],now:number,rules:readonly RuleRow[],overtaken:boolean){
 const result=row.result?JSON.parse(row.result) as CallResult:null,until=runsOutAt(args),base={id:args.id,number:row.number,approval_id:row.id,...(until===null?{}:{runs_out_at:new Date(until).toISOString()})}
 const say=(answer:string,next:string)=>({...base,answer,next})
 // The desk's own answer was lost at first. What HappyToHelp has heard from it since stands with the stored words.
 if(row.state==='executed'&&(result?.result as {answer?:{state?:string}}|undefined)?.answer?.state==='unconfirmed'&&row.write_state!=='done')return row.write_state&&reasonOf[row.write_state]?
  say('yes_not_sent',`He said yes, but the answer was not sent: ${reasons[reasonOf[row.write_state]!]}. ${again}`):say('yes_unknown',unsure)
 if(row.state==='executed')return say('yes_sent','The desk recorded the public reply. '+(row.status?statusReport(vendor,JSON.parse(row.status)):'Check the current status there.')+' Check earlier promises even if the ticket is finished.')
 if(row.state==='executing'||result?.code===UNKNOWN||result?.code==='execution_failed')return say('yes_unknown',unsure)
 if(row.state==='refused'&&result?.code==='desk_refused')return say('yes_not_sent','The desk refused the reply. Nothing was sent. Check required fields, status and permissions. Do not automatically repeat these words.')
 if(row.state==='refused')return say('yes_not_sent',`He said yes, but the answer was not sent: ${reasons[result?.code??'']??'it was stopped'}. ${again}`)
 if(row.state==='rejected'){
  const note=ownerNote(result),no=say('no','He said no. Do not send these words. Check for a replacement request before suggesting anything else.'+(note?' '+notePrivate:''))
  return note?{...no,owner_note:note}:no
 }
 if(result?.code===WITHDRAWN)return say('withdrawn','You took it back. Nothing was sent.')
 if(row.state==='expired'||now>=Date.parse(expires_at))return say('no_answer',`${returned?'He said yes once, but nothing was sent, and he did not answer again in time.':'He did not answer in time.'} Nothing was sent. ${again}`)
 // A yes now would send nothing, so the owner is not kept busy with it.
 if(overtaken)return say('overtaken',`The customer wrote again, or somebody answered, left a private note or changed the ticket status, or it can no longer be seen there, so his yes would send nothing. Take it back with ${WITHDRAW} and its approval_id. ${again}`)
 if(!sameRules(args.revision,rules))return say('overtaken',`${args.revision===undefined?'You wrote it before HappyToHelp noted which private notes and rules you had read':'The owner’s rules changed since you wrote it'}, so his yes would send nothing. Take it back with ${WITHDRAW} and its approval_id. ${again}`)
 if(hasRunOut(args,now))return say('waiting',runOutNext(!!returned,WITHDRAW))
 const notice=recheck(row.asked_at,(args.owed as Reminder|null)?.by??null,now)
 return say('waiting',(notice?notice+' ':'')+(returned?'He said yes, but nothing was sent, so he is asked once more by itself.':'He has not answered yet.')+' Do not send it again. When he says yes it goes out by itself.')
}
const unsure='He said yes, and HappyToHelp does not know yet whether the answer went out. Do not send it again. Read the ticket as it is now: if the answer is there, check the status and promises too. If it is still not there after some minutes, ask him before you write to the customer about this.'
const reasonOf:Record<string,string>={changed:'revision_conflict',refused:'desk_refused',failed:'desk_unreachable'}
const reasons:Record<string,string>={revision_conflict:'the customer wrote again, or somebody answered, left a private note or changed the ticket status, or the owner’s rules changed',approval_evidence_changed:'something he was shown had changed',agents_paused:'agents were paused',
 desk_reconnect:'the other desk no longer accepts the connection',desk_unreachable:'the other desk did not take it',desk_refused:'the desk refused the reply',desk_busy:'the other desk asked to wait'}
