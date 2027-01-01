import {redactRepositoryContent} from '../integrations/repository'
import {DeskError,readable,searchUntil} from './contract'
import {time} from './desk-fetch'
import {lineOf} from './words'

type Reply={at:number|null;text:string;cut:boolean}
type Answered={number:string;url:string;subject:string;replies:Reply[];more_replies:boolean}
export type CustomerHistory=(customer:string,excluded:(numbers:string[])=>Promise<Set<string>>)=>Promise<{
 match:'one'|'ambiguous'|'none_seen'|'need_email';since:number;limited:boolean;tickets:Answered[];coverage:string
}>
interface Client {
 origin:string
 read:(path:string)=>Promise<any>
 conversations:(number:string)=>Promise<any[]>
 spent:()=>number
 left:()=>number
}

const tidy=(s:unknown)=>typeof s==='string'?s.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase():''
const valid=(id:unknown)=>Number.isSafeInteger(id)&&Number(id)>0

/** Only outbound public replies, never notes (including public notes), forwards or
 * unidentified messages. Keep the newest replies in the order they were written. */
function publicReplies(items:any[],row:any){
 const replies=items.filter(item=>item.ticket_id===row.id&&item.source===0&&item.incoming===false&&item.private===false&&
  valid(item.user_id)&&item.user_id!==row.requester_id&&typeof item.body_text==='string'&&item.body_text.trim())
 const shown=replies.slice(-10)
 const size=Math.min(4000,Math.floor(10000/Math.max(1,shown.length)))
 return {more_replies:shown.length<replies.length,replies:shown.map(item=>{
  const text=redactRepositoryContent(item.body_text)
  return {at:time(item.created_at)||null,text:text.slice(0,size),cut:text.length>size}
 })}
}

/** Match the requester on tickets this account can list. No contact directory,
 * saved queue, anonymous examples or new permission. Recheck on each ticket. */
export function freshdeskHistory({origin,read,conversations,spent,left}:Client):CustomerHistory{
 return async(customer,excluded)=>{
  const value=tidy(customer),email=value.includes('@'),since=Date.now()-90*86400000
  const matches=(row:any)=>row&&!row.deleted&&!row.spam&&valid(row.id)&&valid(row.requester_id)&&
   row.requester?.id===row.requester_id&&tidy(email?row.requester.email:row.requester.name)===value
  const query=new URLSearchParams({updated_since:new Date(since).toISOString().replace(/\.\d+/,''),order_by:'updated_at',order_type:'desc',per_page:'100',include:'requester'})
  if(email)query.set('email',value)
  const found=new Map<string,number>()
  let limited=false
  for(let page=1;page<=(email?1:5);page++){
   const rows=await read('tickets?'+query+'&page='+page)
   if(!Array.isArray(rows)||rows.length>100)throw new DeskError('desk_unreachable')
   for(const row of rows)if(matches(row))found.set(String(row.id),row.requester_id)
   limited=rows.length===100
   if(!limited||left()<=.5)break
  }
  const numbers=[...found.keys()],skip=await excluded(numbers)
  const visible=numbers.filter(n=>!skip.has(n)),people=new Set(visible.map(n=>found.get(n)))
  const coverage='Only visible Freshdesk tickets updated in the past 90 days. An empty result does not rule out earlier replies. Names and shared addresses do not prove identity. A public reply does not prove delivery or resolution.'
  const tickets:Answered[]=[]
  if(people.size>1)return {match:'ambiguous',since,limited,tickets,coverage:coverage+' Different requesters match. Confirm the address or check Freshdesk before attributing any reply.'}
  if(!email&&limited)return {match:'need_email',since,limited,tickets,coverage:coverage+' The name search was incomplete. Ask for the exact email address.'}
  for(const number of visible.slice(0,8)){
   // Reserve the ticket and all ten possible pages of conversations.
   if(spent()+11>searchUntil||left()<=.5)break
   const result=await readable(async()=>{
    const row=await read('tickets/'+number+'?include=requester')
    if(!matches(row)||String(row.id)!==number||row.requester_id!==found.get(number))return
    const items=await conversations(number)
    return {number,url:origin+'/a/tickets/'+number,subject:lineOf(redactRepositoryContent(String(row.subject??'')),300),...publicReplies(items,row)}
   })
   if(result)tickets.push(result)
  }
  const erased=await excluded(numbers)
  const shown=tickets.filter(t=>!erased.has(t.number))
  limited ||= shown.length<visible.length
  return {match:shown.length?'one':'none_seen',since,limited,tickets:shown,coverage:coverage+' Up to eight recent tickets with the latest ten identifiable public replies on each. Check Freshdesk for missing history.'}
 }
}
