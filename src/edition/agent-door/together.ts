import {remindersRequested,showReminders,reminderPage} from './desk-reminders-page'
import type {Env} from '../../platform/env'
import {REPLY_TOOL,START_TOOL} from '../../platform/agent-message-tools'
import {ANSWER_TOOL} from './outside-desk-names'
import {freshReview,ownerCanAnswer} from './freshdesk-review'
import {freshCard,mailText} from './freshdesk-card'
import {togetherScript} from './together-script'
import {approvalDoor,type approvalNow,type SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {askForProof,escape,shell,time,zone} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {matchingRefs} from '../../vendor/agent-base/modules/agent-door/people'
import {personProven} from '../../vendor/agent-base/modules/agent-door/person-proof'
import type {Person,Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {TOGETHER_PATH} from './files-add'
import {fileLinks} from './request-lines'
import {reviewedTicket} from './owner-answers'
import {wordsOf} from './owner-today'
import {hasRunOut} from './runs-out'
import {pauseNotice,pauseOf,sayPaused} from './paused-answer'

/** Several mails that wait, whole, on one page. One press answers those the owner ticked, and each still goes by its own request with
 * its own evidence: the page posts the yes of each to the same door as its own page does. So nothing here decides or sends. */
export const TOGETHER_PAGE=TOGETHER_PATH
/** What one page reads and one press sends within a minute or so. The next ones show once these are answered. */
const most=40
type Asked=Extract<Awaited<ReturnType<typeof approvalNow>>,{yes?:unknown}>
interface Row {id:string;fresh?:{customer:NonNullable<Awaited<ReturnType<typeof freshReview>>>;saved:SavedApproval;asked:string|null};to:string[];subject:string;text:string;lines:string[];evidence:{revision:unknown;summary_sha256:string;yes:unknown;seen?:string};expires:string}

/** The mails this person can answer here: his yes is to these words alone, and nothing has happened since that he has to read first. */
async function waitingMails(env:Env,rt:Runtime,request:Request,person:Person,proven:boolean){
 const listed=await approvalDoor(rt,new Request(rt.options.origin+'/agents/api/approvals',{headers:request.headers}),person)
 if(!listed.ok)return null
 const waiting=(await listed.json() as {approvals:Asked[]}).approvals.filter(item=>item.state==='pending'&&([REPLY_TOOL,START_TOOL].includes(item.tool)||proven&&person.role==='owner'&&item.tool===ANSWER_TOOL)).reverse()
 const rows:Row[]=[],single:string[]=[]
 for(const item of waiting){
  const outside=item.tool===ANSWER_TOOL
  const record=outside?await freshTicket(env,item.id):await env.DB.prepare("SELECT saved FROM agent_door_approvals WHERE id=? AND state='pending' AND json_extract(saved,'$.tombstone') IS NULL").bind(item.id).first<{saved:string;asked_at?:string|null}>()
  const saved=record&&JSON.parse(record.saved) as SavedApproval
  if(!saved)continue
  const eligible=outside?await ownerCanAnswer(rt,person,saved):(await matchingRefs(rt,person,saved.principal.person.id,saved.approvers)).length>0
  if(!eligible)continue
  const words=wordsOf(saved),alone=item.yes==='once'&&!saved.standing&&!saved.returned&&(outside||saved.approvers.length===1)&&!item.approvals.length
  const ticket=alone&&saved.tool===REPLY_TOOL?await reviewedTicket(env,rt.options.origin,saved):null
  if(!alone||hasRunOut(saved.args,Date.now())||!words.text||!words.to?.length||saved.tool===REPLY_TOOL&&(!ticket||ticket.notices.length)){single.push(item.id);continue}
  if(rows.length===most)return {rows,single,more:true}
  const customer=outside?await freshReview(env,rt,saved):null
  if(outside&&!customer){single.push(item.id);continue}
  rows.push({id:item.id,...(customer?{fresh:{customer,saved,asked:record?.asked_at??null}}:{}),to:words.to,subject:words.subject??'',text:words.text,lines:words.lines??[],expires:item.expires_at,
   evidence:{revision:item.revision,summary_sha256:item.summary_sha256,yes:item.yes,...(ticket?{seen:`${ticket.ticket.revision}.${ticket.ticket.last_message_id??''}`}:{})}})
 }
 return {rows,single,more:false}
}
/** Whether to offer the page at all. */
const freshSql=`json_extract(saved,'$.tool')=? AND json_extract(saved,'$.principal.agent.id') GLOB 'own:*'
 AND json_extract(saved,'$.standing') IS NULL AND json_extract(saved,'$.returned') IS NULL
 AND EXISTS(SELECT 1 FROM outside_tickets t JOIN outside_desks d ON t.project_id=d.project_id WHERE t.id=json_extract(saved,'$.args.id'))`
export const freshTicket=(env:Env,id:string)=>env.DB.prepare(`SELECT saved,(SELECT at FROM agent_door_audit WHERE id=json_extract(saved,'$.decision_id')) asked_at FROM agent_door_approvals WHERE id=? AND state='pending'
 AND json_extract(saved,'$.tombstone') IS NULL AND ${freshSql}`).bind(id,ANSWER_TOOL).first<{saved:string;asked_at:string|null}>()

export async function mailsWait(env:Env,person:Person,proven:boolean){
 const count=await env.DB.prepare(`SELECT count(*) FILTER(WHERE json_extract(saved,'$.tool') IN (?,?)) local,
 count(*) FILTER(WHERE json_extract(saved,'$.principal.person.id')=? AND ${freshSql}) fresh
 FROM agent_door_approvals WHERE state='pending' AND json_extract(saved,'$.expires_at')>? AND json_extract(saved,'$.tombstone') IS NULL`)
  .bind(REPLY_TOOL,START_TOOL,person.role==='owner'?person.id:null,ANSWER_TOOL,new Date().toISOString()).first<{local:number;fresh:number}>()
 const desk=proven&&person.role==='owner'&&!!await env.DB.prepare('SELECT 1 FROM outside_desks d JOIN h2h_business_project p ON d.project_id=p.project_id').first()
 return {...count!,desk}
}

const item=(line:string)=>fileLinks(`<li>${escape(line)}</li>`)
const about=(row:Row)=>`${row.to.join(', ')}: ${row.subject}`

export async function togetherPage(env:Env,rt:Runtime,request:Request,person:Person):Promise<Response>{
 if(remindersRequested(request))return showReminders(env,rt,request,person)
 const proven=await personProven(rt,request),found=await waitingMails(env,rt,request,person,proven),pause=await pauseOf(rt)
 const fresh=found?.rows.some(row=>row.fresh),title=fresh?'Review replies':'Mails that wait for your yes'
 const reminders=proven&&person.role==='owner'&&await env.DB.prepare('SELECT 1 FROM outside_desks d JOIN h2h_business_project p ON d.project_id=p.project_id').first()?
  `<a href="${reminderPage}">Check promises and reply outcomes</a>`:''
 const page=async(content:string,status=200)=>{
  const shown=shell(rt,title,`<h1>${title}</h1>${pause?pauseNotice(pause):''}${content}${reminders}<p><a href="/agents">Open Agents</a></p>${zone}`,status,true,togetherScript)
  return new Response(sayPaused(await shown.text()),shown)
 }
 if(!found)return page('<p>They could not load. Reload to try again.</p>',503)
 const {rows,single,more}=found
 const alone=single.length?`<section aria-labelledby="alone-title"><h2 id="alone-title">Check separately</h2><p>These requests may have changed or need a separate decision. Read the latest ticket first. Decline any outdated reply.</p><ul class="stack">${single.map((id,index)=>`<li><a href="/agents/approvals/${encodeURIComponent(id)}">Open request ${index+1}</a></li>`).join('')}</ul></section>`:''
 if(!rows.length)return page(`<p>${single.length?'No mail can be answered here.':'No mail is waiting for you.'}</p>${alone}`)
 // What is the same for all of them stands once, so that what differs is seen.
 const same=rows.length>1&&!rows.some(row=>row.fresh)?rows[0]!.lines.filter(line=>rows.every(row=>row.lines.includes(line))):[],open=proven&&!pause
 const list=rows.map(row=>{
  if(row.fresh)return freshCard(row.id,row.fresh.saved,row.fresh.customer,open,row.fresh.asked)
  const own=row.lines.filter(line=>!same.includes(line)),id=escape(row.id)
  return `<li><label class="choice"><input type="checkbox" value="${id}" data-mail="${escape(JSON.stringify(row.evidence))}"${open?'':' disabled'}><span><strong>${escape(row.to.join(', '))}</strong><br>${escape(row.subject)}</span></label>
   ${own.length?`<ul class="items">${own.map(item).join('')}</ul>`:''}<details open><summary aria-label="${escape('The whole email to '+about(row))}">The whole email</summary><div class="words">${mailText(row.text)}</div></details>
   <p class="meta"><a href="/agents/approvals/${encodeURIComponent(row.id)}" aria-label="${escape('Open the request for '+about(row))}">Open this request</a> · expires ${time(row.expires)}</p><p id="said-${id}" role="status"></p></li>`
 }).join('')
 const intro=fresh?'Check the words, the requested status and what you will owe. Each selected reply goes once. Reminders stay private.':
  'Each mail stands here as it leaves.'+(open?' Tick those you want to send, and press once. The others keep waiting.':'')
 return page(`<p>${intro}</p>
  ${same.length?`<section aria-labelledby="same-title"><h2 id="same-title">The same for all ${rows.length}</h2><ul class="items">${same.map(item).join('')}</ul></section>`:''}
  <form data-together><section aria-label="Mails"><ul class="stack">${list}</ul></section>
  ${open?`<section aria-label="Your answer"><p>${fresh?'Select all covers today’s unedited replies on active tickets (UTC). Choose earlier replies, past dates, revisions and finished tickets individually. Unticked replies keep waiting.':'Your yes sends the ticked mails exactly as they stand above, each to the address beside its tick, and no other mail.'}</p>
  <div class="actions">
   ${fresh?'<button type="button" class="secondary" data-every-fresh hidden></button>':''}
   <button type="button" class="secondary" data-every hidden>Tick all ${rows.length}</button>
  </div>
  ${fresh?'<div data-selected aria-live="polite" hidden><h2 class="field">Ready to send</h2><ul class="stack"></ul></div>':''}
  <div class="actions field">
   <button type="submit" data-send disabled>Send the ticked mails</button>
  </div>
  <div data-after hidden><p></p><a href="${TOGETHER_PAGE}">See what still waits</a></div>${more?`<p class="meta">These are the first ${most}. The next ones show once these are answered.</p>`:''}</section>`:''}</form>${proven?'':await askForProof(rt)}${alone}`)
}
