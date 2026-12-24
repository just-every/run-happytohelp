import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {tellBusiness,tellConnected} from './business'
import {DeskError,readable,type DeskThread,type DeskTicket,type OutsideDesk} from './contract'
import {forgetQuiet} from './keep'
import {draftOutcome,median} from './outcome'
import {activeSql,openDesk,sameDesk,type DeskRow,type TicketRow,type WriteRow} from './store'
import {lastPublic,threadState,waitingSince} from './thread'
import {lineOf} from './words'
import {resolve} from './write'

export const DESK_JOB='outside-desk'
const minute=60000,soon=minute,often=5*minute,seldom=60*minute,day=86400000
/** One look keeps to what one run may do on Cloudflare's free plan: 50 requests to other services. One renews the key, up to
 * `readUntil` ask for lost writes, the list and the threads, one asks for the waiting times and eight go to the Business. A lost
 * write is only asked for while `lostUntil` allows it, so that there is always room for a thread. The rest waits a minute. */
const lostEach=2,lostUntil=14,readUntil=40,readEach=20,toldEach=8

/** The minute tick: one statement, and one queued job for a desk whose time has come. The job runs with its own allowance. */
export async function wakeDesks(env:Env,now:number){
 const {results}=await env.DB.prepare('UPDATE outside_desks SET next_look_at=? WHERE next_look_at<=? RETURNING project_id').bind(now+often,now).all<{project_id:string}>()
 for(const {project_id} of results)await env.JOBS.send({type:DESK_JOB,id:project_id,projectId:project_id})
}

/** One look for who waits. It asks for the open tickets, reads only those that changed since the last look, and never a closed one,
 * except to see what became of a ticket somebody waited on here. */
export async function lookAtDesk(env:Env,projectId:string){
 const now=Date.now(),row=await env.DB.prepare(`SELECT d.*,(${activeSql('d.project_id')}) active FROM outside_desks d WHERE d.project_id=?`).bind(projectId).first<DeskRow&{active:number}>()
 if(!row)return
 const same=sameDesk(row)
 // Forgetting costs as many database calls as a look, so a run does one of the two.
 if(await forgetQuiet(env,row,now)){await env.DB.prepare(`UPDATE outside_desks SET next_look_at=? WHERE ${same.sql}`).bind(now,...same.params).run();return}
 if(!row.active||row.state!=='connected')return
 let next=(row.hook_seen_at??0)>now-day?seldom:often,error:string|null=null,done:string[]=[]
 const tell=toldEach-await tellConnected(env,row)
 try{const found=await look(env,row,await openDesk(env,row),now,tell);done=found.done;if(found.more)next=soon}
 catch(cause){
  if(!(cause instanceof DeskError))throw cause
  error=cause.code
  next=cause.retryAfter?Math.max(soon,cause.retryAfter*1000):often
 }
 // A message that announced itself during this look, also on a ticket named before, is asked for at the next tick.
 await env.DB.prepare(`UPDATE outside_desks SET next_look_at=CASE WHEN hook_seen_at IS ?1 THEN ?2 ELSE ?3 END,
  named_json=CASE WHEN hook_seen_at IS ?1 THEN (SELECT json_group_array(value) FROM json_each(named_json) WHERE value NOT IN (SELECT value FROM json_each(?4))) ELSE named_json END,
  looked_at=CASE WHEN ?5 IS NULL THEN ?3 ELSE looked_at END,look_error=?5 WHERE ${same.sql}`).bind(row.hook_seen_at,now+next,now,JSON.stringify(done),error,...same.params).run()
}

/** Returns the named tickets that were dealt with, and whether something is left for the next minute. */
async function look(env:Env,row:DeskRow,desk:OutsideDesk,now:number,tell:number){
 const [{results:known},{results:lost},{results:drafts},{results:sent}]=await env.DB.batch([
  env.DB.prepare('SELECT * FROM outside_tickets WHERE project_id=?').bind(row.project_id),
  env.DB.prepare(`SELECT * FROM outside_writes WHERE project_id=? AND state IN ('sending','unconfirmed') AND created_at<? LIMIT ?`).bind(row.project_id,now-minute,lostEach),
  env.DB.prepare(`SELECT * FROM outside_writes WHERE project_id=? AND kind='note' AND state='done' AND outcome IS NULL`).bind(row.project_id),
  env.DB.prepare(`SELECT remote_id FROM outside_writes WHERE project_id=? AND kind='answer' AND state='done' AND content IS NOT NULL`).bind(row.project_id),
 ]) as unknown as [{results:TicketRow[]},{results:WriteRow[]},{results:WriteRow[]},{results:Pick<WriteRow,'remote_id'>[]}]
 const own=new Set(sent.map(answer=>answer.remote_id))
 for(const write of lost)if(!desk.spent()||desk.spent()+desk.dear<=lostUntil)await readable(()=>resolve(env,desk,write))
 const {tickets,total}=await desk.waiting(),listed=new Map(tickets.map(ticket=>[ticket.number,ticket])),before=new Map(known.map(ticket=>[ticket.number,ticket]))
 // The desk's own message names a ticket before its search shows the change. The others somebody waited on here, or a draft waits on
 // them, and the list no longer shows them: those not asked for longest come first.
 const gone=known.filter(ticket=>!listed.has(ticket.number)&&(ticket.state==='waiting'||drafts.some(draft=>draft.ticket_id===ticket.id))).sort((a,b)=>a.seen_at-b.seen_at)
 const named=JSON.parse(row.named_json) as string[],left=[...new Set([...named,...gone.map(ticket=>ticket.number)])].slice(0,desk.many)
 const became=await desk.now(left)
 const changed=[...new Map([...listed,...became]).values()].filter(ticket=>before.get(ticket.number)?.stamp!==ticket.stamp&&before.get(ticket.number)?.state!=='erased'&&(ticket.status==='open'||before.has(ticket.number)))
  .sort((a,b)=>a.opened_at-b.opened_at)
 const read:{ticket:DeskTicket;thread:DeskThread|null|undefined}[]=[]
 while(read.length<Math.min(changed.length,readEach)){
  const room=Math.min(readEach-read.length,Math.floor((readUntil-desk.spent())/desk.dear))
  if(room<1)break
  read.push(...await Promise.all(changed.slice(read.length,read.length+room).map(async ticket=>({ticket,thread:await readable(()=>desk.read(ticket.number))}))))
 }
 const statements:D1PreparedStatement[]=[],same=sameDesk(row)
 for(const {ticket,thread} of read)if(thread!==undefined)statements.push(...await ticketStatements(env,row,ticket,thread,before.get(ticket.number),drafts,own,now))
 for(const number of left)if(before.has(number)&&!became.has(number))statements.push(...await ticketStatements(env,row,null,null,before.get(number),drafts,own,now))
 if(left.length)statements.push(env.DB.prepare(`UPDATE outside_tickets SET seen_at=? WHERE project_id=? AND number IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM outside_desks WHERE ${same.sql})`).bind(now,row.project_id,JSON.stringify(left),...same.params))
 statements.push(env.DB.prepare(`UPDATE outside_desks SET open_total=? WHERE ${same.sql}`).bind(total,...same.params),...await measured(env,row,desk,now))
 await env.DB.batch(statements)
 await tellBusiness(env,row,tell)
 const waits=new Set(changed.slice(read.length).map(ticket=>ticket.number)),done=left.filter(number=>!waits.has(number))
 return {done,more:waits.size>0||named.some(number=>!done.includes(number))}
}

/** A ticket that somebody named by its number, before a look has listed it: noted from this reading as a look would note it, so that
 * nobody waits for one. Null when the desk was disconnected or exchanged meanwhile, or the person was erased. */
export async function noteNamed(env:Env,desk:DeskRow,thread:DeskThread){
 const same=sameDesk(desk),statements=await ticketStatements(env,desk,thread.ticket,thread,undefined,[],new Set(),Date.now())
 const done=await env.DB.batch<TicketRow>([...statements,env.DB.prepare(`SELECT * FROM outside_tickets WHERE project_id=? AND number=? AND state<>'erased' AND EXISTS(SELECT 1 FROM outside_desks WHERE ${same.sql})`)
  .bind(desk.project_id,thread.ticket.number,...same.params)])
 return done.at(-1)!.results[0]??null
}

async function ticketStatements(env:Env,desk:DeskRow,ticket:DeskTicket|null,thread:DeskThread|null,known:TicketRow|undefined,drafts:readonly WriteRow[],own:ReadonlySet<string|null>,now:number){
 const statements:D1PreparedStatement[]=[],id=known?.id??crypto.randomUUID(),same=sameDesk(desk)
 for(const draft of drafts)if(draft.ticket_id===known?.id){
  const found=draftOutcome(thread,draft,own)
  if(found)statements.push(env.DB.prepare('UPDATE outside_writes SET outcome=?,sent_text=?,outcome_at=? WHERE id=? AND outcome IS NULL AND content IS NOT NULL').bind(found.outcome,found.sent,now,draft.id))
 }
 if(!thread||!ticket){
  if(known)statements.push(env.DB.prepare("UPDATE outside_tickets SET state='finished',excerpt='',waiting_since=NULL,quiet_at=coalesce(quiet_at,?),seen_at=? WHERE id=?").bind(now,now,known.id))
  return statements
 }
 const state=threadState(thread),last=lastPublic(thread),waits=state==='waiting'
 // Zendesk's stamp counts whole seconds. One that is only just made could hide another message of the same second, so it is read again.
 const stamp=now-Date.parse(thread.ticket.stamp)<5000?'':thread.ticket.stamp
 // An erasure during this look stands: neither the ticket nor what was sent on it is written back.
 // Who already waited when the desk was connected is not reported as somebody who wrote today.
 // The desk's times count whole seconds, so a message from that very second is taken as new and nobody is missed.
 const told=known?.told_id??(last&&last.at<Math.floor(desk.connected_at/1000)*1000?last.id:null)
 statements.push(env.DB.prepare(`INSERT INTO outside_tickets(id,project_id,number,url,subject,customer_name,customer_hash,state,stamp,last_public_id,excerpt,waiting_since,quiet_at,told_id,opened_at,seen_at)
  SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM outside_desks WHERE ${same.sql})
  ON CONFLICT(project_id,number) DO UPDATE SET url=excluded.url,subject=excluded.subject,customer_name=excluded.customer_name,customer_hash=excluded.customer_hash,state=excluded.state,stamp=excluded.stamp,
   last_public_id=excluded.last_public_id,excerpt=excluded.excerpt,waiting_since=excluded.waiting_since,quiet_at=CASE WHEN excluded.state='waiting' THEN NULL ELSE coalesce(outside_tickets.quiet_at,excluded.quiet_at) END,seen_at=excluded.seen_at
  WHERE outside_tickets.state<>'erased'`)
  .bind(id,desk.project_id,ticket.number,ticket.url,lineOf(ticket.subject,300),thread.customer.name,thread.customer.email?await hashToken(thread.customer.email.trim().toLowerCase()):null,state,stamp,
   last?.id??null,waits?lineOf(last!.text):'',waits?waitingSince(thread):null,waits?null:now,told,ticket.opened_at,now,...same.params))
 return statements
}

/** How long customers waited for the first answer, from the desk's own times: once for before, and once a day for since. */
async function measured(env:Env,row:DeskRow,desk:OutsideDesk,now:number){
 if(row.before_json&&(row.measured_at??0)>now-day)return []
 const same=sameDesk(row),minutes=row.before_json?await desk.firstAnswers(row.connected_at,now):await desk.firstAnswers(0,row.connected_at)
 return [env.DB.prepare(`UPDATE outside_desks SET ${row.before_json?'since_json':'before_json'}=?,measured_at=? WHERE ${same.sql}`)
  .bind(JSON.stringify({tickets:minutes.length,median_minutes:median(minutes)}),row.before_json?now:now-day,...same.params)]
}
