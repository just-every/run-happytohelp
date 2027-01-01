import type {Env} from '../../platform/env'
import {redactRepositoryContent} from '../integrations/repository'
import {DeskError,searchSize,type DeskTicket,type OutsideDesk,type StatusSearch,type Vendor} from './contract'
import {threadView} from './public-thread'
import {activeSql,openDesk,sameDesk,vendorName,type DeskRow} from './store'
import {lineOf} from './words'

export type FollowUp='recent'|'promises'|StatusSearch
const recentLimit={freshdesk:100,zendesk:150},batch=10,readUntil=40
const limit=(vendor:Vendor,scope:FollowUp)=>scope==='recent'||scope==='promises'?recentLimit[vendor]:10*searchSize[vendor]
export function validReview(vendor:Vendor,scope:string,offset:number,history=false):scope is FollowUp{
 return (scope==='recent'||scope==='open'||scope==='pending'||scope==='hold'&&vendor==='zendesk'||scope==='promises'&&history)
  &&Number.isSafeInteger(offset)&&offset>=0&&offset<limit(vendor,scope)
}

/** A recent change can precede indexing. Status searches also find older tickets.
 * Offsets count source positions, including any we must skip. Pages can move. */
async function candidates(desk:OutsideDesk,vendor:Vendor,scope:FollowUp,offset:number,now:number){
 const cap=limit(vendor,scope)
 if(scope==='recent'||scope==='promises'){
  const from=now-7*86400000,{tickets,since}=await desk.changed(from)
  const history=scope==='promises',found=history?tickets:tickets.filter(t=>t.status!=='finished')
  return {rows:found.slice(offset),end:found.length,search_total:null,since,limited:since>from||tickets.length>=cap,
   source:history?`Public messages including finished tickets among the latest ${cap} changes in seven days. Check older replies in the desk. This is not a list of confirmed commitments.`:
    `Unfinished tickets among the latest ${cap} changes in seven days, newest first. Search by status for older tickets.`}
 }
 const size=searchSize[vendor],page=Math.floor(offset/size)+1
 const {tickets,total}=await desk.search(scope,page),short=tickets.length<size&&(page-1)*size+tickets.length<total
 const name=scope==='open'&&vendor==='zendesk'?'New and Open':{open:'Open',pending:'Pending',hold:'On hold'}[scope]
 return {rows:tickets.slice(offset%size),end:Math.min(cap,short?(page-1)*size+tickets.length:Math.max(total,(page-1)*size+tickets.length)),
  search_total:total,since:null,limited:total>cap||short,
  source:`${name} search, up to ${cap} results${vendor==='zendesk'?', oldest opening first':', in no guaranteed order'}. The index can lag behind the tickets.`}
}

/** Only the current active connection, before and after asking the provider. Never
 * open a suppressed number or return a new observation after its erasure. */
export async function excluded(env:Env,row:DeskRow,numbers:string[],generation:number){
 const same=sameDesk(row)
 const found=await env.DB.prepare(`SELECT (SELECT json_group_array(t.number) FROM outside_tickets t
  WHERE t.project_id=d.project_id AND t.state='erased' AND t.number IN (SELECT value FROM json_each(?))) suppressed
  FROM outside_desks d WHERE ${same.sql} AND generation=? AND state='connected' AND ${activeSql('d.project_id')}`)
  .bind(JSON.stringify(numbers),...same.params,generation).first<{suppressed:string}>()
 if(!found)throw new DeskError('desk_refused')
 return new Set<string>(JSON.parse(found.suppressed))
}

async function inspect(desk:OutsideDesk,vendor:Vendor,{number}:DeskTicket,people:boolean,history:boolean){
 try{
  const thread=await desk.read(number)
  if(!thread||thread.ticket.number!==number||!history&&thread.ticket.status==='finished')return null
  return {number,url:thread.ticket.url,subject:lineOf(redactRepositoryContent(thread.ticket.subject),300),...threadView(vendor,thread,people,true)}
 }catch(error){
  if(error instanceof DeskError&&error.code==='desk_too_long')return {number,too_long:true}
  if(error instanceof DeskError&&error.code==='desk_refused')return null
  throw error
 }
}

/** Requested by a person or a read tool only. No saved ticket, note cleanup,
 * event, watch, draft comparison, approval or write is involved. */
export async function followUp(env:Env,row:DeskRow,scope:FollowUp,offset:number,people:boolean){
 const {vendor,account}=row
 if(row.state!=='connected')throw new DeskError('desk_reconnect')
 await excluded(env,row,[],row.generation)
 const desk=await openDesk(env,row),checked_at=Date.now()
 const {rows,end,source,limited,search_total,since}=await candidates(desk,vendor,scope,offset,checked_at)
 const page=rows.slice(0,batch),numbers=page.map(t=>t.number)
 if(numbers.some(n=>!Number.isSafeInteger(Number(n))||!/^([1-9]\d*)$/.test(n)))throw new DeskError('desk_unreachable')
 const skip=await excluded(env,row,numbers,desk.generation),seen=new Set<string>()
 const inspected:Awaited<ReturnType<typeof inspect>>[]=[]
 let consumed=0
 while(consumed<page.length){
  // Reserve a complete thread for each request in flight. Leave the desk's
  // remaining allowance to other users when it falls to half.
  const room=Math.min(3,Math.floor((readUntil-desk.spent())/desk.dear))
  if(room<1||desk.left()<=.5)break
  const group=page.slice(consumed,consumed+room)
  consumed+=group.length
  const allowed=group.filter(({number})=>{
   if(skip.has(number)||seen.has(number))return false
   seen.add(number);return true
  })
  inspected.push(...await Promise.all(allowed.map(ticket=>inspect(desk,vendor,ticket,people,scope==='promises'))))
 }
 if(!consumed&&page.length)throw new DeskError('desk_busy')
 const erased=await excluded(env,row,numbers,desk.generation)
 const visible=inspected.filter(t=>t&&!erased.has(t.number))
 const tickets=visible.flatMap(t=>t&&'messages' in t?[t]:[]),too_long=visible.flatMap(t=>t&&'too_long' in t?[t.number]:[])
 const omitted=consumed-tickets.length,stopped=consumed<page.length
 const next_offset=consumed&&offset+consumed<end?offset+consumed:null
 const coverage=[source,'Only tickets visible to this account. Pages may overlap or miss changes.',
  limited&&'The source may have more tickets than can be listed here.',
  stopped&&'Stopped for the request allowance. Continue later.',
  omitted&&`${omitted} skipped or unreadable. Check the desk for gaps.`,
  'A reply can address an earlier question. Check promises against later replies and sender records. Status history, delivery and resolution are unknown.'].filter(Boolean).join(' ')
 return {desk:vendorName[vendor],account,scope,checked_at,since,offset,next_offset,search_total,limited:limited||stopped,omitted,too_long,coverage,tickets}
}
