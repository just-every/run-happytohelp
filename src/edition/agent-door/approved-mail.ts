import type {Env} from '../../platform/env'
import {REPLY_TOOL,START_TOOL} from '../../platform/agent-message-tools'
import {ticketUrl} from '../../modules/api-integrations/ticket-link'
import {messagesData} from '../../modules/management/dashboard-messages'
import {mailStatusLine} from '../../modules/integrations/mail-status-words'
import type {CallResult} from '../../vendor/agent-base/modules/agent-door/types'
import {escape,time} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {isPage} from './kind-pages'
import {whyNotSent} from './scheduled-read'

interface Sent {message?:{id:string};scheduled?:{id:string};started?:{person:string;message_id:string}[];skipped?:{person:string;reason:string;detail:string}[]}
interface Schedule {state:string;reason:string|null;due_at:number;message_id:string|null;conversation_id:string}
/** What became of one mail that a yes let go. `at` stands with a reply that waits for its time. */
interface MailNow {state:string;words:string;to?:string;at?:string;ticket_url?:string}
const unknown={state:'uncertain',words:mailStatusLine({state:'uncertain'})}

async function ofMessages(env:Env,request:Request,messages:readonly {id:string;to?:string}[]):Promise<MailNow[]>{
 const rows=(await env.DB.prepare(`SELECT m.*,c.channel ticket_channel,EXISTS(SELECT 1 FROM conversation_outbox o WHERE o.message_id=m.id AND o.delivered_at IS NULL) queued
  FROM messages m JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id JOIN h2h_business_project link ON link.project_id=m.project_id
  WHERE m.id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(messages.map(message=>message.id))).all<any>()).results
 // The inbox's own reading of these messages, so that this page and the ticket never say two things.
 const shown=new Map((await messagesData(env,rows)).map((message:any)=>[String(message.id),message]))
 return messages.flatMap(({id,to})=>{
  const message=shown.get(id)
  if(!message?.email_status)return []
  const status=message.queued&&message.email_status.state==='not_recorded'?{state:'sending'}:message.email_status
  return [{state:status.state,words:(message.ticket_channel==='widget'?'Shown in the customer’s chat. ':'')+mailStatusLine(status),...(to?{to}:{}),ticket_url:ticketUrl(env,request.url,message.project_id,message.conversation_id)}]
 })
}
async function ofSchedule(env:Env,request:Request,id:string):Promise<MailNow[]>{
 const row=await env.DB.prepare(`SELECT s.project_id,s.state,s.reason,s.due_at,s.message_id,s.conversation_id FROM workflow_schedules s JOIN h2h_business_project link ON link.project_id=s.project_id WHERE s.id=?`).bind(id).first<Schedule&{project_id:string}>()
 if(!row)return []
 if(row.message_id)return ofMessages(env,request,[{id:row.message_id}])
 const ticket_url=ticketUrl(env,request.url,row.project_id,row.conversation_id)
 return [{...row.state==='pending'?{state:'scheduled',words:'It waits for its time and goes out by itself',at:new Date(row.due_at).toISOString()}:row.state==='sending'?{state:'sending',words:mailStatusLine({state:'sending'})}
  :row.state==='uncertain'?unknown:{state:'not_sent',words:`Email not sent · ${whyNotSent(row.reason)}`},ticket_url}]
}
/** A request the owner approved is over once its message is stored, and that says nothing about the email. Where a yes let a mail go, its
 * page and JSON say how that mail stands now, in the words of the inbox, and link its ticket. */
export async function withMailState(env:Env,request:Request,id:string,response:Response){
 if(request.method!=='GET'||!response.ok)return response
 const row=await env.DB.prepare("SELECT result FROM agent_door_approvals WHERE id=? AND state='executed' AND json_extract(saved,'$.tool') IN (?,?) AND json_extract(saved,'$.tombstone') IS NULL")
  .bind(id,REPLY_TOOL,START_TOOL).first<{result:string|null}>()
 const sent=row?.result?(JSON.parse(row.result) as CallResult).result as Sent|undefined:undefined
 if(!sent)return response
 const mails=[...sent.scheduled?await ofSchedule(env,request,sent.scheduled.id):await ofMessages(env,request,sent.message?[{id:sent.message.id}]:(sent.started??[]).map(person=>({id:person.message_id,to:person.person}))),
  // Everybody left out before the yes stands on the request itself. These were left out while it was carried out.
  ...(sent.skipped??[]).flatMap(({person,reason,detail}):MailNow[]=>reason==='unconfirmed'||reason==='not_sent'?[{state:reason==='unconfirmed'?'uncertain':'not_sent',words:detail,to:person}]:[])]
 if(!mails.length)return response
 if(!isPage(response)){
  const body=await response.json() as {approval?:object}
  if(body.approval)Object.assign(body.approval,{mails})
  return Response.json(body,response)
 }
 const item=({state,words,to,at,ticket_url}:MailNow)=>`<li data-mail-state="${escape(state)}">${to&&mails.length>1?escape(to)+'<br>':''}<strong>${escape(words)}</strong>${at?`: ${time(at)}`:''}${ticket_url?`<br><a href="${escape(ticket_url)}">Open the ticket</a>`:''}</li>`
 return new Response((await response.text()).replace('<strong>Approved and done</strong>','<strong>Approved</strong>')
  .replace('<div data-approval-summary',found=>`<div class="field" data-approved-mail><h2>What became of the email</h2><ul class="items">${mails.map(item).join('')}</ul><p class="meta">As HappyToHelp knows it now. Reload to look again.</p></div>${found}`),response)
}
