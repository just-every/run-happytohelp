import type {AfterAnswer,DeskThread,OutsideDesk,Vendor} from './contract'
import {DeskError} from './contract'
import {providerStatus} from './public-thread'
import type {WriteRow} from './store'

export type Plan=AfterAnswer|'unchanged'
export const statusWord=(vendor:Vendor,plan:Plan)=>plan==='unchanged'?'No status change':
 plan==='open'?'Open':plan==='pending'?'Pending':vendor==='freshdesk'?'Resolved':'Solved'
export interface StatusCheck {
 requested:Plan
 observed:string
 reason:'confirmed'|'unchanged'|'refused'|'changed'|'unconfirmed'|'new_message'
}
export const planOf=(row:Pick<WriteRow,'rests_on'>):Plan=>JSON.parse(row.rests_on).then??'unchanged'
export const checkOf=(row:Pick<WriteRow,'rests_on'>):StatusCheck|undefined=>JSON.parse(row.rests_on).status
const label=(value:string)=>value[0]!.toUpperCase()+value.slice(1)

export function statusReport(vendor:Vendor,check:StatusCheck){
 const {requested,observed,reason}=check,actual=observed==='unknown'?'Status unconfirmed.':'Last checked in the desk · '+label(observed)+'.'
 const advice=reason==='new_message'?'A new customer message arrived. Check it now, even if the ticket appears finished.':
  reason==='refused'?'The desk refused the status update. Check the latest messages and required fields before setting the status there.':
  reason==='changed'?'The ticket changed. Check the latest messages and status there.':
  reason==='unconfirmed'?'Check the status in the desk.':''
 return [requested==='unchanged'?'No status change requested.':'Requested '+statusWord(vendor,requested)+'.',actual,advice,
  advice?'Do not repeat the reply.':''].filter(Boolean).join(' ')
}

/** Only runs after the words have been positively identified. A missing response here
 * cannot turn this back into a failed send. Recovery reads, but never writes a status. */
export async function checkStatus(desk:OutsideDesk,row:WriteRow,reply:string,
 live?:{before:DeskThread;allowed:()=>Promise<boolean>}):Promise<StatusCheck>{
 const requested=planOf(row),vendor=desk.conditional?'zendesk':'freshdesk'
 const target=statusWord(vendor,requested).toLowerCase()
 let observed='unknown',inbound=false
 const result=(reason:StatusCheck['reason']):StatusCheck=>({requested,observed,reason:inbound?'new_message':reason})
 async function read(){
  const now=await desk.read(row.number)
  if(!now||now.ticket.number!==row.number)return null
  observed=providerStatus(vendor,now.ticket.status_code)
  const base=now.messages.findIndex(m=>m.id===row.base_id&&m.public)
  if(base<0)return null
  const tail=now.messages.slice(base+1)
  inbound||=tail.some(m=>m.public&&m.from==='customer')
  if(!tail.some(m=>m.id===reply&&m.public&&m.from==='company'&&!m.uncertain))return null
  return now
 }
 async function change(now:DeskThread,status:AfterAnswer){
  if(!live||!await live.allowed())return 'stopped'
  observed='unknown'
  try{return await desk.setStatus(now.ticket,status)}
  catch(error){
   if(!(error instanceof DeskError))throw error
   return error.code==='desk_unreachable'?'unknown':'refused'
  }
 }
 try{
  let now=await read()
  if(!now)return result('unconfirmed')
  if(requested==='unchanged'){
   const before=JSON.parse(row.rests_on).before
   return result(observed==='unknown'?'unconfirmed':before&&before!==now.ticket.status_code?'changed':'unchanged')
  }
  let changed:Awaited<ReturnType<typeof change>>|undefined
  if(!desk.conditional&&live&&!inbound&&target!==observed){
   // Freshdesk has no conditional update. Never cover a new note, answer or
   // change of status with a second request made on the old reading.
   const before=live.before,prior=now.messages.slice(0,-1)
   if(now.messages.at(-1)?.id!==reply||now.ticket.status_code!==before.ticket.status_code||
    now.customer.email!==before.customer.email||prior.length!==before.messages.length||
    prior.some((m,i)=>m.id!==before.messages[i]!.id||m.text!==before.messages[i]!.text||m.public!==before.messages[i]!.public))
    return result('changed')
   changed=await change(now,requested)
   if(changed==='stopped')return result('changed')
   now=await read()
   if(!now)return result('unconfirmed')
  }
  // A reply can race the update itself, even within a single desk timestamp.
  // Reopen only a status we could have set. Do not undo a colleague's work.
  if(inbound&&live&&requested!=='open'&&observed===target&&
   (desk.conditional||changed==='accepted'||changed==='unknown')&&
   now.customer.email===live.before.customer.email&&
   now.messages.slice(now.messages.findIndex(m=>m.id===reply)+1).every(m=>m.public&&m.from==='customer'&&!m.uncertain)){
   await change(now,'open')
   await read()
  }
  return result(observed===target?'confirmed':changed==='refused'?'refused':changed==='unknown'||observed==='unknown'?'unconfirmed':'changed')
 }catch(error){
  if(!(error instanceof DeskError))throw error
  return result('unconfirmed')
 }
}
