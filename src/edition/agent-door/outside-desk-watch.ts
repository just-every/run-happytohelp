import {hashToken} from '../../platform/auth'
import type {Env} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {readable,type DeskReviewer,type DeskThread} from '../../modules/outside-desk/contract'
import {sameChoice} from '../../modules/outside-desk/reviewer'
import {askedIn,askedState,isQuestion,privateAnswer,questionNow,untouched} from '../../modules/outside-desk/own-notes'
import {activeSql,sameDesk,type DeskRow,type TicketRow} from '../../modules/outside-desk/store'
import {lastPublic,threadState} from '../../modules/outside-desk/thread'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {isOwnKeyAgent} from '../../vendor/agent-base/modules/agent-door/own-keys'
import {targetId} from './input'
import {excludedPeople,heardThere,heardSql,omitted,withoutApproval} from './outside-desk-heard'
import {ANSWER_TOOL,DRAFT,EARLIER,LIST,READ} from './outside-desk-names'
import {connectedDesk,object,openTicket,threadThere,type Current} from './outside-desk-shared'

export const watchInput={type:'object',additionalProperties:false,properties:{since:{type:'integer',minimum:0},ticket:targetId},
 description:'Only for the optional Freshdesk timer. Returns references instead of ticket contents. Omit for the ordinary list.'}
export const watchOutput=object({destination:targetId,message:{type:['string','null']},now:{type:'integer'},items:{type:'array',items:object({
 id:targetId,ticket:targetId,at:{type:'integer'},kind:{enum:['draft','question','answer']},reference:{type:['string','null']}})}})
export const workKey=(ctx:ToolContext)=>isOwnKeyAgent(ctx.agent.id)&&[LIST,READ,EARLIER,DRAFT,'events:read'].every(scope=>ctx.scopes.includes(scope))
 &&!ctx.scopes.includes(ANSWER_TOOL)&&!ctx.scopes.includes(REPLY_TOOL)

// The same waiting audience as the desktop. A ticket can rule the reviewer out but
// never supply the address. Check the exact choice again when admitting the write.
export async function noteNotice(env:Env,row:DeskRow,ticket:TicketRow,thread:DeskThread,person:DeskReviewer){
 if(row.look_error||threadState(thread)!=='waiting'||!thread.separateFromCustomer?.(person)||
  thread.messages.some(message=>message.from==='customer'&&message.author_id===person.id))return
 const email=thread.customer.email
 if(!email||ticket.customer_hash!==await hashToken(email.trim().toLowerCase()))return
 const since=Date.now()-7*86400000,{results:out}=await excludedPeople(env,row.project_id,since).all<{email:string}>()
 if(!out.length)return
 const eligible=`SELECT 1 FROM outside_tickets t WHERE t.id=? AND t.last_public_id=? AND t.customer_hash=? AND ${heardSql}
  AND t.customer_hash NOT IN (SELECT value FROM json_each(?)) AND ${withoutApproval}`
 const values=[ticket.id,lastPublic(thread)!.id,ticket.customer_hash,row.project_id,since,omitted(out)]
 if(!await env.DB.prepare(eligible).bind(...values).first())return
 const same=sameChoice(row)
 return {email:person.email,sql:`EXISTS(SELECT 1 FROM outside_desks WHERE ${same.sql} AND state='connected' AND look_error IS NULL)
  AND ${activeSql('?')} AND EXISTS(${eligible})`,params:[...same.params,row.project_id,...values]}
}

interface Note {id:string;ticket_id:string;created_at:number;reference:string|null;answered_by:string|null}
/** A queue change is only a reason to check. Ask Freshdesk before showing a notice or doing new work.
 * A reply already followed by a draft, or no longer visible to the agent, needs no start. */
function current({thread,own}:Current,note:Note){
 const row=own.find(item=>item.id===note.id)
 if(!row||row.state!=='done'||row.outcome||!untouched(thread,row)||threadState(thread)!=='waiting'||lastPublic(thread)?.id!==row.base_id)return false
 if(!note.answered_by){
  if(!isQuestion(row)&&own.slice(own.indexOf(row)+1).some(other=>other.kind==='note'&&other.state==='done'&&!isQuestion(other)))return false
  return !askedIn(row)||questionNow(thread,row,own)==='stands'
 }
 const answer=privateAnswer(thread,row,own)
 if(answer?.id!==note.answered_by||!thread.messages.slice(-50).includes(answer))return false
 const after=thread.messages.slice(thread.messages.indexOf(answer)+1)
 return !own.some(item=>item.kind==='note'&&!isQuestion(item)&&item.state==='done'&&after.some(message=>message.id===item.remote_id))
}

/** Only this key's confirmed notes for eligible customer turns, with the same exclusions as outside.list.
 * No words, addresses or desk ticket numbers go to the timer. The empty request registers nothing on the server. */
export async function watchDesk(env:Env,ctx:ToolContext,row:DeskRow,{since,ticket}:{since?:number;ticket?:string}){
 if(!workKey(ctx)||row.vendor!=='freshdesk')throw new ToolRefusal('insufficient_scope')
 const now=Date.now(),project=row.project_id,same=sameDesk(row)
 const destination=await hashToken(JSON.stringify([ctx.origin,project,row.account,row.connected_at,ctx.agent.id]))
 const quiet={destination,now,message:null,items:[]}
 if(since===undefined||row.state!=='connected'||row.look_error)return quiet
 const recent=now-7*86400000
 const {results:out}=await excludedPeople(env,project,recent).all<{email:string}>()
 if(!out.length)return quiet
 const {results:notes}=await env.DB.prepare(`SELECT w.id,w.ticket_id,w.created_at,json_extract(w.rests_on,'$.reference') reference,json_extract(w.rests_on,'$.answered_by') answered_by
  FROM outside_tickets t JOIN outside_writes w ON w.project_id=t.project_id AND w.ticket_id=t.id AND w.base_id=t.last_public_id
  JOIN h2h_agent_operations o ON o.id=w.id AND o.project_id=t.project_id AND o.target_id=t.id
  WHERE ${heardSql} AND coalesce(t.customer_hash,'') NOT IN (SELECT value FROM json_each(?)) AND ${withoutApproval}
   AND o.agent_id=? AND o.sponsor_id=? AND w.created_at>=? AND w.kind='note' AND w.state='done' AND w.remote_id IS NOT NULL AND w.content IS NOT NULL AND w.outcome_at IS NULL
   AND (coalesce(${askedState('w.rests_on')},'stands')='stands' OR json_extract(w.rests_on,'$.answered_by') IS NOT NULL)
   AND NOT EXISTS(SELECT 1 FROM outside_writes u WHERE u.project_id=t.project_id AND u.ticket_id=t.id AND u.state IN ('sending','unconfirmed'))
   AND ${activeSql('t.project_id')} AND EXISTS(SELECT 1 FROM outside_desks WHERE ${same.sql})${ticket?' AND t.id=?':''}
  ORDER BY w.created_at DESC,w.id LIMIT 100`).bind(project,recent,omitted(out),ctx.agent.id,ctx.person.id,Math.max(since,recent),...same.params,...ticket?[ticket]:[]).all<Note>()
 let found=notes
 if(ticket){
  const [waiting]=found.length?[]:await heardThere(env,project,recent,1,out,false,ticket)
  if(!waiting&&!found.length)return quiet
  const opened=await openTicket(env,ctx,ticket)
  const desk=await connectedDesk(env,row),thread=await readable(()=>desk.read(opened.ticket.number))
  if(!thread||opened.ticket.customer_hash!==(thread.customer.email?await hashToken(thread.customer.email.trim().toLowerCase()):null))return quiet
  const live=await threadThere(env,desk,opened.ticket,thread)
  if(live.own.some(write=>write.state==='sending'||write.state==='unconfirmed'))return quiet
  if(waiting){
   if(threadState(thread)!=='waiting'||lastPublic(thread)?.id!==opened.ticket.last_public_id)return quiet
   return {...quiet,message:waiting.id}
  }
  found=notes.filter(note=>current(live,note))
 }
 return {...quiet,items:found.map(note=>({id:(note.answered_by?'answer:':'note:')+note.id,ticket:note.ticket_id,at:note.created_at,
  kind:note.answered_by?'answer':note.reference?'question':'draft',reference:note.reference}))}
}
