import type {Env,Job} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {ANSWER_TOOL} from '../../edition/agent-door/outside-desk-names'
import {tellBusiness,tellConnected} from './business'
import {DeskError,readable,type DeskThread,type DeskTicket,type OutsideDesk} from './contract'
import {forgetQuiet} from './keep'
import {draftOutcome,median} from './outcome'
import {askedIn,askedState,isQuestion,settleQuestion,tidyNotes} from './own-notes'
import {activeSql,openDesk,sameDesk,type DeskRow,type TicketRow,type WriteRow} from './store'
import {lastPublic,threadState,waitingSince} from './thread'
import {lineOf} from './words'
import {resolve} from './write'

export const DESK_JOB='outside-desk'
const minute=60000,often=5*minute,day=86400000
/** The time of a look that every minute tick finds due, however late the one before began. */
const soon=30000
/** A look lists what changed since the last one and ten minutes before it, so that a desk that lists a change late loses nothing. The
 * open-ticket search runs four times an hour: for their number, and for those that vanished from the list. */
const overlap=10*minute,quarter=(at:number)=>Math.floor(at/(15*minute))
/** A look that could not read everything counts as one of the quarter before, so the next one runs the open-ticket search again. */
const unfinished=(now:number)=>quarter(now)*15*minute-1
/** One look keeps to what one run may do on Cloudflare's free plan: 50 requests to other services. One renews the key, up to
 * `readUntil` ask for lost writes, the lists and the threads, one asks for the waiting times and eight go to the Business. A lost
 * write is only asked for while `lostUntil` allows it, so that there is always room for a thread. The rest waits a minute. */
const lostEach=2,lostUntil=14,readUntil=40,readEach=20,toldEach=8
/** Zendesk says that its stamp moves with every ticket event, Freshdesk says only that it is when the ticket was updated. So an open
 * search also reads this many tickets again whose stamp is the same as before and whose customer had an answer, the one not read for
 * longest first, and only with room to spare. A message that moved no stamp is found late, and not never. */
const againEach=4
/** The company's other apps live on the same allowance of its desk. A look reads tickets while more than half of it is left, and one at
 * a time below that. With less than `scarce` it reads none, and the next look comes after five minutes. */
const half=.5,scarce=.25
/** The desk's own message starts a look at the tickets it names. It waits a few seconds, so that a burst of messages is one look and
 * the desk's whole seconds are over. While names are left and the desk has room, the next one follows after the same few seconds. */
const hookSeconds=6,namedEach=5
export const lookAtNamed=(env:Env,projectId:string)=>env.JOBS.send({type:DESK_JOB,id:projectId,projectId,named:true} as Job,{delaySeconds:hookSeconds})
/** Whether the desk's message may start a look: not while the desk asks to wait, was slowed down or did not answer. The minute looks then
 * find the ticket. */
export const mayLookAtNamed=(row:Pick<DeskRow,'state'|'look_error'|'next_look_at'>,now:number)=>row.state==='connected'&&!row.look_error&&row.next_look_at<=now+minute

/** The minute tick: one statement, and one queued job for a desk whose time has come. The job runs with its own allowance. The time set
 * here is only for a look that never ends: each sets the next one itself. */
export async function wakeDesks(env:Env,now:number){
 const {results}=await env.DB.prepare('UPDATE outside_desks SET next_look_at=? WHERE next_look_at<=? RETURNING project_id').bind(now+often,now).all<{project_id:string}>()
 for(const {project_id} of results)await env.JOBS.send({type:DESK_JOB,id:project_id,projectId:project_id})
}

/** One look for who waits. It asks what changed since the last look, reads only that, and never a closed ticket, except to see what
 * became of one somebody waited on here. `named`: only the tickets that the desk's own messages name. */
export async function lookAtDesk(env:Env,projectId:string,named=false){
 const now=Date.now(),row=await env.DB.prepare(`SELECT d.*,(${activeSql('d.project_id')}) active FROM outside_desks d WHERE d.project_id=?`).bind(projectId).first<DeskRow&{active:number}>()
 if(!row||named&&(row.look_error||row.named_json==='[]'))return
 const same=sameDesk(row),after=(at:number)=>env.DB.prepare(`UPDATE outside_desks SET next_look_at=? WHERE ${same.sql}`).bind(at,...same.params).run()
 // Forgetting costs as many database calls as a look, so a run does one of the two.
 if(!named&&await forgetQuiet(env,row,now)){await after(now);return}
 if(row.state!=='connected')return
 // Whoever ends a pause is not kept waiting for the next look.
 if(!row.active){await after(now+soon);return}
 let next=soon,error:string|null=null,done:string[]=[],slow=false,room=false,looked=now
 const tell=toldEach-(named?0:await tellConnected(env,row))
 try{const desk=await openDesk(env,row);const found=await look(env,row,desk,now,tell,named);done=found.done;if(found.more)looked=unfinished(now);slow=desk.left()<scarce;room=desk.left()>half;if(slow)next=often}
 catch(cause){
  if(!(cause instanceof DeskError))throw cause
  error=cause.code
  // Once can be chance. A desk that fails twice is left alone for longer.
  next=cause.retryAfter?Math.max(soon,Date.now()-now+cause.retryAfter*1000):row.look_error?often:soon
 }
 // A look at named tickets leaves the others' time as it is, unless the desk wants to be left alone. What announced itself during a
 // look, also on a ticket named before, stays named.
 const left=await env.DB.prepare(`UPDATE outside_desks SET next_look_at=CASE WHEN ?6=0 THEN ?2 WHEN ?7=1 THEN max(next_look_at,?2) ELSE next_look_at END,
  named_json=CASE WHEN hook_seen_at IS ?1 THEN (SELECT json_group_array(value) FROM json_each(named_json) WHERE value NOT IN (SELECT value FROM json_each(?4))) ELSE named_json END,
  looked_at=CASE WHEN ?5 IS NULL AND ?6=0 THEN ?3 ELSE looked_at END,
  before_json=CASE WHEN ?5 IS NULL AND ?6=0 THEN json_set(before_json,'$.checked_at',?8) ELSE before_json END,look_error=?5 WHERE ${same.sql} RETURNING named_json`)
  .bind(row.hook_seen_at,now+next,looked,JSON.stringify(done),error,Number(named),Number(slow||error!==null),now,...same.params).first<Pick<DeskRow,'named_json'>>()
 if(room&&left&&left.named_json!=='[]')await lookAtNamed(env,projectId)
}

/** `held`: an answer to it waits for the owner. A short note can have answered the customer already, and what becomes of the ticket still counts. */
type Known=TicketRow&{drafted:number;held:number}
/** Returns the named tickets that were dealt with, and whether something is left for the next minute. */
async function look(env:Env,row:DeskRow,desk:OutsideDesk,now:number,tell:number,only:boolean){
 let listed:DeskTicket[]=[],recent:DeskTicket[]=[],whole=false
 if(!only){
  // A missing note with a notification gets one background recheck. Leave room for other tickets.
  const {results:lost}=await env.DB.prepare(`SELECT * FROM outside_writes WHERE project_id=? AND state IN ('sending','unconfirmed')
   AND json_extract(rests_on,'$.reviewer_request') IS NOT 'checked' AND created_at<? AND coalesce(json_extract(rests_on,'$.checked_at'),0)<? ORDER BY coalesce(json_extract(rests_on,'$.checked_at'),0),created_at LIMIT ?`).bind(row.project_id,now-minute,now-minute,lostEach).all<WriteRow>()
  for(const write of lost)if(!desk.spent()||desk.spent()+desk.dear<=lostUntil)await readable(()=>resolve(env,desk,write))
  const last=row.looked_at??now,changes=await desk.changed(last-overlap)
  recent=changes.tickets;whole=row.looked_at===null||quarter(now)!==quarter(last)||changes.since>last
 }
 const all=whole?await desk.waiting(readUntil-desk.dear):null,named=(JSON.parse(row.named_json) as string[]).slice(0,only?namedEach:desk.many)
 if(all)listed=all.tickets
 const {results}=await env.DB.prepare(`SELECT t.*,EXISTS(SELECT 1 FROM outside_writes w WHERE w.project_id=t.project_id AND w.ticket_id=t.id AND w.kind='note' AND w.state='done' AND w.outcome_at IS NULL AND w.content IS NOT NULL AND coalesce(json_extract(w.rests_on,'$.question'),'stands')='stands') drafted,
   t.id IN (SELECT json_extract(saved,'$.args.id') FROM agent_door_approvals WHERE state='pending' AND json_extract(saved,'$.tool')='${ANSWER_TOOL}') held
  FROM outside_tickets t WHERE t.project_id=?${whole?'':` AND (t.number IN (SELECT value FROM json_each(?))${only?'':" OR t.stamp='' AND t.state<>'erased'"})`}`).bind(row.project_id,...whole?[]:[JSON.stringify([...recent.map(({number})=>number),...named])]).all<Known>()
 const known=new Map(results.map(ticket=>[ticket.number,ticket])),followed=(ticket?:Known)=>ticket!==undefined&&ticket.state!=='erased'&&(ticket.state==='waiting'||ticket.drafted>0||ticket.held>0||ticket.stamp==='')
 // Those somebody waited on here, or a draft or an answer waits on them, and no list shows them any more: those not asked for longest come first.
 // One without a stamp has to be read again, listed or not: a note of ours could not be taken away there yet.
 const seen=new Set([...listed,...recent].map(({number})=>number)),gone=results.filter(ticket=>(whole?followed(ticket):!only&&ticket.stamp==='')&&!seen.has(ticket.number)).sort((a,b)=>a.seen_at-b.seen_at)
 const left=[...new Set([...named,...gone.map(ticket=>ticket.number)])].slice(0,desk.many),{tickets:became,hidden}=await desk.now(left)
 // The search can still show a ticket as it was before it was last read here.
 const fresh=new Map([...recent.map(ticket=>[ticket.number,ticket] as const),...became]),every=new Map([...listed.filter(({number,stamp})=>(known.get(number)?.stamp??'')<=stamp).map(ticket=>[ticket.number,ticket] as const),...fresh])
 // Revisit changed tickets we follow and named tickets first. For new candidates the earliest possible wait is opening.
 const revisit=({number,stamp}:DeskTicket)=>fresh.has(number)&&(known.has(number)||became.has(number)||Date.parse(stamp)>=row.connected_at)
 // A desk that names a ticket says that something happened there, whatever its stamp says.
 const changed=[...every.values()].filter(({number,stamp,status})=>{const before=known.get(number);return (before?.stamp!==stamp||named.includes(number))&&before?.state!=='erased'&&(status==='open'||followed(before))})
  .sort((a,b)=>Number(revisit(b))-Number(revisit(a))||a.opened_at-b.opened_at)
 const first=new Set(changed.map(({number})=>number)),unmoved=desk.left()>half?listed.filter(({number,stamp})=>{const before=known.get(number);return before?.state==='answered'&&before.stamp===stamp&&!first.has(number)})
  .sort((a,b)=>known.get(a.number)!.seen_at-known.get(b.number)!.seen_at).slice(0,againEach):[],wanted=[...changed,...unmoved]
 const read:{ticket:DeskTicket;thread:DeskThread|null|undefined}[]=[]
 while(read.length<Math.min(wanted.length,readEach)){
  const most=desk.left()>half?readEach-read.length:desk.left()>=scarce&&!read.length?1:0,room=Math.min(most,Math.floor((readUntil-desk.spent())/desk.dear))
  if(room<1)break
  read.push(...await Promise.all(wanted.slice(read.length,read.length+room).map(async ticket=>({ticket,thread:await readable(()=>desk.read(ticket.number))}))))
 }
 const statements:D1PreparedStatement[]=[],same=sameDesk(row)
 if(read.length||left.length){
  const [{results:drafts},{results:sent}]=await env.DB.batch<any>([
   env.DB.prepare(`SELECT * FROM outside_writes WHERE project_id=? AND kind='note' AND state='done' AND content IS NOT NULL AND (outcome_at IS NULL AND coalesce(json_extract(rests_on,'$.question'),'stands')='stands' OR ${askedState()}='stands')`).bind(row.project_id),
   env.DB.prepare(`SELECT remote_id FROM outside_writes WHERE project_id=? AND kind='answer' AND state='done' AND content IS NOT NULL`).bind(row.project_id),
  ]) as unknown as [{results:WriteRow[]},{results:Pick<WriteRow,'remote_id'>[]}],own=new Set(sent.map(answer=>answer.remote_id))
  const again=await tidyNotes(env,desk,row.project_id,read.flatMap(({ticket,thread})=>thread&&known.has(ticket.number)?[{id:known.get(ticket.number)!.id,thread}]:[]),()=>desk.spent()<readUntil&&desk.left()>=scarce)
  for(const {ticket,thread} of read)if(thread!==undefined)statements.push(...await ticketStatements(env,row,ticket,thread,known.get(ticket.number),drafts,own,now,again))
  for(const number of left)if(known.has(number)&&!became.has(number))statements.push(...hidden.has(number)?[outOfSight(env,known.get(number)!,now)]:await ticketStatements(env,row,null,null,known.get(number),drafts,own,now))
 }
 const asked=[...left,...read.slice(changed.length).map(({ticket})=>ticket.number)]
 if(asked.length)statements.push(env.DB.prepare(`UPDATE outside_tickets SET seen_at=? WHERE project_id=? AND number IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM outside_desks WHERE ${same.sql})`).bind(now,row.project_id,JSON.stringify(asked),...same.params))
 if(!only)statements.push(...await measured(env,row,desk,now))
 if(all){
  // Keep aggregate coverage beside the first measurement, never the search results. Both are saved with the ticket changes.
  const search={at:now,listed:listed.length,pending:Math.max(0,changed.length-read.length),unreadable:hidden.size+read.filter(({thread})=>!thread||thread.cut).length}
  statements.push(env.DB.prepare(`UPDATE outside_desks SET open_total=?,before_json=json_set(before_json,'$.search',json(?)) WHERE ${same.sql}`)
   .bind(all.total,JSON.stringify(search),...same.params))
 }
 if(statements.length)await env.DB.batch(statements)
 await tellBusiness(env,row,tell)
 const waits=new Set(changed.slice(read.length).map(ticket=>ticket.number))
 return {done:left.filter(number=>!waits.has(number)),more:waits.size>0}
}

/** A ticket that somebody named by its number, before a look has listed it: noted from this reading as a look would note it, so that
 * nobody waits for one. Null when the desk was disconnected or exchanged meanwhile, or the person was erased. */
export async function noteNamed(env:Env,desk:DeskRow,thread:DeskThread){
 const same=sameDesk(desk),statements=await ticketStatements(env,desk,thread.ticket,thread,undefined,[],new Set(),Date.now())
 const done=await env.DB.batch<TicketRow>([...statements,env.DB.prepare(`SELECT * FROM outside_tickets WHERE project_id=? AND number=? AND state<>'erased' AND EXISTS(SELECT 1 FROM outside_desks WHERE ${same.sql})`)
  .bind(desk.project_id,thread.ticket.number,...same.params)])
 return done.at(-1)!.results[0]??null
}

/** Nobody waits here for a ticket that this account does not see. Where the desk only hides it, that is all that is known: what became of a
 * draft or a question there stays open. If the ticket comes back, its own stamp has it read again. */
const outOfSight=(env:Env,known:TicketRow,now:number)=>env.DB.prepare("UPDATE outside_tickets SET state='finished',stamp='gone',excerpt='',waiting_since=NULL,quiet_at=coalesce(quiet_at,?),seen_at=? WHERE id=? AND state<>'erased'").bind(now,now,known.id)

async function ticketStatements(env:Env,desk:DeskRow,ticket:DeskTicket|null,thread:DeskThread|null,known:TicketRow|undefined,drafts:readonly WriteRow[],own:ReadonlySet<string|null>,now:number,again:ReadonlySet<string>=new Set()){
 const statements:D1PreparedStatement[]=[],id=known?.id??crypto.randomUUID(),same=sameDesk(desk)
 for(const draft of drafts)if(draft.ticket_id===known?.id){
  // What became of a question on a ticket that can be read is noted by `tidyNotes`. This one is gone.
  if(!thread&&askedIn(draft))statements.push(settleQuestion(env,draft,'ended'))
  if(isQuestion(draft)||draft.outcome_at!==null)continue
  const found=draftOutcome(thread,draft,own)
  if(found)statements.push(env.DB.prepare(`UPDATE outside_writes SET outcome=?,sent_text=?,outcome_at=?,rests_on=json_set(rests_on,'$.comparison',?)
   WHERE id=? AND outcome_at IS NULL AND content IS NOT NULL`).bind(found.outcome,found.sent,now,found.comparison,draft.id))
 }
 if(!thread||!ticket){
  if(known)statements.push(outOfSight(env,known,now))
  return statements
 }
 const state=threadState(thread),last=lastPublic(thread),waits=state==='waiting'
 // A ticket with a note that could not be taken away yet is read again, too.
 // Zendesk's stamp counts whole seconds. One that is only just made could hide another message of the same second, so it is read again.
 const stamp=again.has(id)||now-Date.parse(thread.ticket.stamp)<5000?'':thread.ticket.stamp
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
