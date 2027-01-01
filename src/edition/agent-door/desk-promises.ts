import {reminderLine} from './reply-plan'
import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {statusReport,type StatusCheck} from '../../modules/outside-desk/answer-status'
import type {DeskRow} from '../../modules/outside-desk/store'
import {businessAccess,currentReminder,recentlyRead,reminderEnd} from '../../modules/outside-desk/reminder-retention'
import {ANSWER_TOOL,READ} from './outside-desk-names'
import {object} from './outside-desk-shared'

const text={type:'string'},maybe={type:['string','null']},count={type:['integer','null']}
const reminder=object({number:text,customer_name:maybe,what:text,by:maybe,expires_at:{type:'integer'},answered_at:{type:'integer'},reply_id:text})
export const owedFields={
 owed:{type:'array',items:reminder,description:'Private reminders from your confirmed public replies. Each expires separately. Check the public words and current records. Only the owner can correct or remove these.'},
 reply_checks:{type:'array',items:object({number:text,state:text,next:text}),description:'Uncertain replies and tickets needing a check after the reply. Never repeat a reply to change a status.'},
 next_owed_offset:{...count,description:'If present, call list with this owed_offset for the next page of reminders and reply checks.'},
}
export const stillOwed={type:'array',items:reminder,description:'Earlier promises on this ticket from this agent. A new reply or a change of status does not settle them.'}
export const emptyPromises={owed:[],reply_checks:[],next_owed_offset:null}
export const owedInput={type:'integer',minimum:0,description:'Continue the reminders and reply checks from next_owed_offset, without watch, check_waits or follow_up. Start again after edits or removals.'}

export interface FollowThrough {
 id:string;number:string;customer_name:string|null;answered_at:number;expires_at:number;content:string|null
 state:string;what:string|null;by:string|null;version:number;status:string|null
}
const sent="w.state='done' AND w.remote_id IS NOT NULL"
const needsCheck=`json_extract(w.rests_on,'$.status.reason') IN ('refused','changed','new_message','unconfirmed')`
/** After quiet cleanup the write holds only the reminder and the
 * fingerprint needed to erase it. A reopened number must belong to that
 * same address before we associate it with the reminder. */
export const replyLinks=`JOIN outside_desks d ON d.project_id=w.project_id
 JOIN h2h_agent_operations o ON o.id=w.id AND o.project_id=w.project_id AND o.target_type='outside_ticket'
 LEFT JOIN outside_tickets t ON t.project_id=w.project_id AND t.number=w.number`
export const matchesTicket=`((w.content IS NOT NULL AND t.id=w.ticket_id AND o.target_id=t.id)
 OR (w.content IS NULL AND o.target_id='' AND json_extract(w.rests_on,'$.owed_for') IS NOT NULL
  AND (t.id IS NULL OR t.customer_hash=json_extract(w.rests_on,'$.owed_for'))))`
export const visibleReply=`w.kind='answer' AND json_valid(w.rests_on) AND ${recentlyRead}
 AND t.state IS NOT 'erased' AND ${matchesTicket}`
export const retainedReplies=`FROM outside_writes w ${replyLinks}
 WHERE w.project_id=? AND o.tool=? AND ${visibleReply}
 AND (${currentReminder} OR (w.content IS NOT NULL AND
  (w.state IN ('sending','unconfirmed') OR (${sent} AND ${needsCheck}))))`
export const dueRows=`SELECT w.id,w.number,t.customer_name,w.state,coalesce(w.settled_at,w.created_at) answered_at,
 ${reminderEnd()} expires_at,
 CASE WHEN ${currentReminder} THEN json_extract(w.rests_on,'$.owed.what') END what,
 CASE WHEN ${currentReminder} THEN json_extract(w.rests_on,'$.owed.by') END "by",coalesce(json_extract(w.rests_on,'$.owed_version'),0) version,
 CASE WHEN ${sent} AND ${needsCheck} THEN json_extract(w.rests_on,'$.status') END status`
export const dueOrder=' ORDER BY answered_at,w.id LIMIT ?'
export function attention(row:FollowThrough,desk:Pick<DeskRow,'vendor'>){
 if(row.state!=='done')return 'Public reply unconfirmed. Check the desk before taking any action. Do not repeat the reply.'
 return row.status?statusReport(desk.vendor,JSON.parse(row.status) as StatusCheck):null
}
const size=50
export async function promises(env:Env,ctx:ToolContext,desk:DeskRow,offset=0,ticket?:string){
 if(!ctx.scopes.includes(ANSWER_TOOL)||!ctx.scopes.includes(READ))return emptyPromises
 const {results}=await env.DB.prepare(`${dueRows} ${retainedReplies} AND o.agent_id=? AND o.sponsor_id=?${ctx.consent?` AND ${businessAccess}=json_array(?,?)`:''}${ticket?' AND t.id=?':''}${dueOrder} OFFSET ?`)
  .bind(desk.project_id,ANSWER_TOOL,ctx.agent.id,ctx.person.id,...ctx.consent?[ctx.clientId??null,ctx.consent]:[],...ticket?[ticket]:[],size+1,offset).all<FollowThrough>()
 const page=results.slice(0,size)
 const owed=page.flatMap(({number,customer_name,what,by,expires_at,answered_at,id})=>what?[{number,customer_name,what,by,expires_at,answered_at,reply_id:id}]:[])
 const reply_checks=page.flatMap(row=>{
  const next=attention(row,desk)
  return next?[{number:row.number,state:row.state==='done'?'written':'unconfirmed',next}]:[]
 })
 return {owed,reply_checks,next_owed_offset:results.length>size?offset+size:null}
}
export function morning(rows:Awaited<ReturnType<typeof promises>>){
 const more=rows.next_owed_offset!==null?' Continue with owed_offset '+rows.next_owed_offset+' before reporting.':''
 const work=rows.owed.length?' Check the public words and every entry in owed against the owner’s records, even on solved tickets. Save longer commitments elsewhere. Dates last through seven days after the due day (UTC), capped at 90 days from the reply. Undated reminders last 30 days. Seven days without a successful look, erasure or disconnection can end them sooner. Report what is due now, conditional or still unclear. The owner can correct or remove reminders under Agents.':''
 const checks=rows.reply_checks.length?' Read reply_checks. Check those tickets now and tell the owner about uncertain replies or statuses. Do not resend.':''
 return work+checks+more+' Reminders cover only this agent’s recorded replies while retained. When asked what is still owed, also check public replies with follow_up "promises", including recent finished tickets and answers typed in the desk. Report gaps. Never infer fulfilment or make a payment from a reminder.'
}

/** Include live reminders in the exact approval the owner sees. A correction
 * before approval changes the summary and calls for a fresh decision. */
export async function earlierPromises(env:Env,ctx:ToolContext,desk:DeskRow,ticket:string){
 const {owed,next_owed_offset}=await promises(env,ctx,desk,0,ticket)
 return [...owed.map(entry=>'Still to check · '+reminderLine(entry)),
  ...(next_owed_offset===null?[]:['More replies to check. Open reminders in Agents before deciding.'])]
}
