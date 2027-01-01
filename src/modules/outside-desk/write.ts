import type {Env} from '../../platform/env'
import {DeskError,type DeskThread,type OutsideDesk} from './contract'
import type {TicketRow,WriteRow,WriteState} from './store'
import {lastPublic,threadState} from './thread'
import {checkStatus,planOf,type StatusCheck} from './answer-status'
import {sameWords} from './words'

/** Nothing is written in the other desk twice. The row is stored before the desk is asked, and only one row of a ticket can be
 * without an answer. When the desk's answer is lost the desk is asked whether the words are there before anything is tried again. */
export interface NewWrite {id:string;ticket:TicketRow;kind:'note'|'answer';base:string;content:string;body:string;restsOn:string;
 /** In memory only, for the first private write. Never part of recovery. */
 notice?:Guard&{email:string}
 /** Notes on the same message that the caller knows of. */
 known:readonly string[]}
/** A condition, not a query: nesting it in another one would make the statement deeper. */
interface Guard {sql:string;params:(string|number|null)[];assertions?:()=>D1PreparedStatement[]}
/** What landed on the same message meanwhile, by another call. Then these words are not stored, so never sent. */
export const landedElsewhere=(write:NewWrite)=>({sql:`SELECT 1 FROM outside_writes WHERE project_id=? AND ticket_id=? AND base_id=? AND kind=? AND state='done' AND id NOT IN (SELECT value FROM json_each(?))`,
 params:[write.ticket.project_id,write.ticket.id,write.base,write.kind,JSON.stringify(write.known)]})
export const unsettledSql=`SELECT * FROM outside_writes WHERE project_id=? AND ticket_id=? AND state IN ('sending','unconfirmed')`
export function insertWrite(db:D1Database,write:NewWrite,guard:Guard){
 const other=landedElsewhere(write)
 return db.prepare(`INSERT INTO outside_writes(id,project_id,ticket_id,number,kind,base_id,content,body,rests_on,state,created_at)
 SELECT ?,?,?,?,?,?,?,?,?,'sending',? WHERE ${guard.sql} AND NOT EXISTS(${other.sql}) AND NOT EXISTS(${unsettledSql})
  AND EXISTS(SELECT 1 FROM outside_tickets WHERE id=? AND state<>'erased')`)
  .bind(write.id,write.ticket.project_id,write.ticket.id,write.ticket.number,write.kind,write.base,write.content,write.body,write.restsOn,Date.now(),...guard.params,...other.params,write.ticket.project_id,write.ticket.id,write.ticket.id)
}

async function settle(env:Env,row:WriteRow,state:WriteState,remote:string|null=null,rechecked=false,status?:StatusCheck):Promise<WriteRow>{
 const now=Date.now(),at=state==='unconfirmed'?null:now
 const checked=status?",rests_on=json_set(rests_on,'$.status',json(?))":rechecked?",rests_on=json_set(rests_on,'$.reviewer_request','checked')":""
 await env.DB.batch([
  // Words that are there are there, whatever was believed of them before.
  env.DB.prepare(`UPDATE outside_writes SET state=?,remote_id=?,settled_at=?${checked} WHERE id=? AND content IS NOT NULL AND state IN ('sending','unconfirmed'${state==='done'?",'failed'":''})`).bind(state,remote,at,...status?[JSON.stringify(status)]:[],row.id),
  // A note there can make an older one past. The next look reads the ticket afresh and sees to what could not be done at once.
  ...(state==='done'&&row.kind==='note'?[env.DB.prepare("UPDATE outside_tickets SET stamp='' WHERE id=? AND state<>'erased'").bind(row.ticket_id)]:[]),
  // The receipt of the call says what became of it, and never what was written.
  env.DB.prepare(`UPDATE h2h_agent_operations SET result_json=json_set(result_json,'$.state',?) WHERE id=? AND project_id=? AND target_id=?`).bind(state,row.id,row.project_id,row.ticket_id),
  ...(state==='done'&&row.kind==='answer'?[env.DB.prepare("UPDATE outside_tickets SET state='answered',stamp='',excerpt='',waiting_since=NULL,quiet_at=? WHERE id=? AND last_public_id=? AND state<>'erased'").bind(now,row.ticket_id,row.base_id)]:[]),
 ])
 return {...row,state,remote_id:remote,settled_at:at,...status?{rests_on:JSON.stringify({...JSON.parse(row.rests_on),status})}:{}}
}
/** Whether a ticket still stands as it did when these words were written to it. */
export const stillFits=(thread:DeskThread,base:string,finished=false)=>lastPublic(thread)?.id===base&&(threadState(thread)==='finished')===finished
const asked=(row:WriteRow)=>({text:row.body??'',public:row.kind==='answer',marker:row.id})

/** Asks the desk to take the stored write, and stores what became of it. `thread`: the ticket as it was read a moment ago.
 * `guard`: what the write was stored under. `unchanged`: whether a later reading still says what the words were written to. */
export async function perform(env:Env,desk:OutsideDesk,row:WriteRow,thread:DeskThread,author:string|null,guard:Guard,unchanged:(thread:DeskThread)=>Promise<boolean>,notify?:string):Promise<WriteRow>{
 const plan=planOf(row)
 let {stamp}=thread.ticket
 const attempt=()=>desk.write(row.number,{...asked(row),author,stamp,then:plan==='unchanged'?undefined:plan,notify:row.kind==='note'?notify:undefined})
 // Before the desk is asked a second time: agents still run, the yes still stands, and no look has given these words up meanwhile.
 const mayRepeat=async()=>{
  const claim=env.DB.prepare(`UPDATE outside_writes SET created_at=? WHERE id=? AND state='sending' AND ${guard.sql}`).bind(Date.now(),row.id,...guard.params)
  try{return (await env.DB.batch([...(guard.assertions?.()??[]),claim])).at(-1)!.meta.changes>0}
  catch(error){if(String(error).includes('IMPORT_ATOMIC_GUARD'))return false;throw error}
 }
 try{
  let written=await attempt()
  // Something else about the ticket changed, such as a tag. The words still fit when nobody wrote in between, not even a private note.
  if(written.state==='changed'){
   const now=await desk.read(row.number)
   if(!now||!stillFits(now,row.base_id)||row.kind==='note'&&threadState(now)!=='waiting'||!await unchanged(now))return await settle(env,row,'changed')
   if(!await mayRepeat())return await settle(env,row,'failed')
   stamp=now.ticket.stamp
   written=await attempt()
  }
  if(written.state==='done'){
   if(row.kind==='note')return settle(env,row,'done',written.id)
   // Persist the desk's acknowledgement before doing the separate status work.
   // The sending row still excludes another writer on this ticket.
   await env.DB.prepare("UPDATE outside_writes SET remote_id=? WHERE id=? AND state='sending' AND content IS NOT NULL").bind(written.id,row.id).run()
   return finishAnswer(env,desk,row,written.id,{before:thread,allowed:mayRepeat})
  }
  if(written.state!=='lost')return await settle(env,row,written.state)
 }catch(error){
  // The desk said no before it did anything: the key is refused, or its limit is used up.
  if(error instanceof DeskError)await settle(env,row,'failed')
  throw error
 }
 try{
  const found=await landed(desk,row)
  if(found)return row.kind==='answer'?finishAnswer(env,desk,row,found):settle(env,row,'done',found)
  if(row.kind==='answer')return settle(env,row,'unconfirmed')
  // The same words under the same stamp: if the first try lands after all, the desk refuses this one.
  if(!desk.conditional||!await mayRepeat())return await settle(env,row,'unconfirmed')
  const second=await attempt()
  if(second.state==='done')return await settle(env,row,'done',second.id)
  if(second.state==='refused')return await settle(env,row,'refused')
  const last=await landed(desk,row)
  return await settle(env,row,last?'done':second.state==='changed'?'changed':'unconfirmed',last)
 }catch(error){
  if(error instanceof DeskError)return settle(env,row,'unconfirmed')
  throw error
 }
}
/** Where the desk keeps our mark it finds the write by that, otherwise by its words after the message it was written to. */
async function landed(desk:OutsideDesk,row:WriteRow){
 const write=asked(row),marked=await desk.find(row.number,{...write,author:JSON.parse(row.rests_on).author??null},row.base_id)
 if(marked||!desk.conditional||row.kind==='answer')return marked
 const messages=(await desk.read(row.number))?.messages??[],from=messages.findIndex(message=>message.id===row.base_id)
 return messages.slice(from+1).find(message=>message.from==='company'&&message.public===write.public&&sameWords(message.text,write.text))?.id??null
}
/** Absence after a minute cannot rule out an email with the private note. Hold that
 * ticket until the note is found. A later write checks again, never replays it. */
export const reviewerAttempt=(row:WriteRow)=>row.kind==='note'&&!!JSON.parse(row.rests_on).reviewer_request
export async function resolve(env:Env,desk:OutsideDesk,row:WriteRow){
 const found=row.remote_id??await landed(desk,row)
 if(found)return row.kind==='answer'?finishAnswer(env,desk,row,found):settle(env,row,'done',found)
 if(row.created_at>Date.now()-60000)return row
 // Absence cannot prove a public reply failed. Leave it in doubt until
 // reconciliation, and let other tickets get their background checks.
 if(row.kind==='answer'){
  await env.DB.prepare("UPDATE outside_writes SET state='unconfirmed',rests_on=json_set(rests_on,'$.checked_at',?) WHERE id=? AND state IN ('sending','unconfirmed')").bind(Date.now(),row.id).run()
  return {...row,state:'unconfirmed' as const}
 }
 return reviewerAttempt(row)?settle(env,row,'unconfirmed',null,true):settle(env,row,'failed')
}

async function finishAnswer(env:Env,desk:OutsideDesk,row:WriteRow,reply:string,live?:Parameters<typeof checkStatus>[3]){
 const status=await checkStatus(desk,row,reply,live)
 return settle(env,row,'done',reply,false,status)
}
