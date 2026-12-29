import type {Env} from '../../platform/env'
import {REPLY_TOOL,START_TOOL} from '../../platform/agent-message-tools'
import {amounts} from '../../modules/conversations/money/amounts'
import {plain} from '../../modules/conversations/money/text'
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
interface Row {id:string;to:string[];subject:string;text:string;lines:string[];evidence:{revision:unknown;summary_sha256:string;yes:unknown;seen?:string};expires:string}

/** The mails this person can answer here: his yes is to these words alone, and nothing has happened since that he has to read first. */
async function waitingMails(env:Env,rt:Runtime,request:Request,person:Person){
 const listed=await approvalDoor(rt,new Request(rt.options.origin+'/agents/api/approvals',{headers:request.headers}),person)
 if(!listed.ok)return null
 const waiting=(await listed.json() as {approvals:Asked[]}).approvals.filter(item=>item.state==='pending'&&[REPLY_TOOL,START_TOOL].includes(item.tool)).reverse()
 const rows:Row[]=[],single:string[]=[]
 for(const item of waiting){
  const saved=await env.DB.prepare("SELECT saved FROM agent_door_approvals WHERE id=? AND state='pending' AND json_extract(saved,'$.tombstone') IS NULL").bind(item.id).first<{saved:string}>().then(row=>row&&JSON.parse(row.saved) as SavedApproval)
  if(!saved||!(await matchingRefs(rt,person,saved.principal.person.id,saved.approvers)).length)continue
  const words=wordsOf(saved),alone=item.yes==='once'&&!saved.standing&&!saved.returned&&saved.approvers.length===1&&!item.approvals.length
  const ticket=alone&&saved.tool===REPLY_TOOL?await reviewedTicket(env,rt.options.origin,saved):null
  if(!alone||hasRunOut(saved.args,Date.now())||!words.text||!words.to?.length||saved.tool===REPLY_TOOL&&(!ticket||ticket.notices.length)){single.push(item.id);continue}
  if(rows.length===most)return {rows,single,more:true}
  rows.push({id:item.id,to:words.to,subject:words.subject??'',text:words.text,lines:words.lines??[],expires:item.expires_at,
   evidence:{revision:item.revision,summary_sha256:item.summary_sha256,yes:item.yes,...(ticket?{seen:`${ticket.ticket.revision}.${ticket.ticket.last_message_id??''}`}:{})}})
 }
 return {rows,single,more:false}
}
/** Whether to offer the page at all. */
export const mailsWait=async(env:Env)=>Number(await env.DB.prepare(`SELECT count(*) n FROM agent_door_approvals WHERE state='pending' AND json_extract(saved,'$.tool') IN (?,?)
 AND json_extract(saved,'$.expires_at')>? AND json_extract(saved,'$.tombstone') IS NULL`).bind(REPLY_TOOL,START_TOOL,new Date().toISOString()).first<number>('n'))

/** The whole mail, with each line that names a sum in bold. */
const mailText=(text:string)=>text.split('\n').map(line=>amounts(plain(line)).length?`<strong data-sum>${escape(line)}</strong>`:escape(line)).join('\n')
const item=(line:string)=>fileLinks(`<li>${escape(line)}</li>`)
const about=(row:Row)=>`${row.to.join(', ')}: ${row.subject}`

const script=`
const form = document.querySelector('[data-together]');
if (form) {
  const boxes = [...form.querySelectorAll('[data-mail]')], send = form.querySelector('[data-send]'), every = form.querySelector('[data-every]');
  const open = () => boxes.filter(box => !box.disabled), ticked = () => open().filter(box => box.checked);
  const count = () => {
    const many = ticked().length;
    send.textContent = many === 1 ? 'Send the 1 ticked mail' : 'Send the ' + many + ' ticked mails';
    send.disabled = !many;
    every.textContent = many && many === open().length ? 'Untick all' : 'Tick all ' + open().length;
    every.hidden = !open().length;
  };
  form.addEventListener('change', count);
  every.addEventListener('click', () => { const to = ticked().length !== open().length; for (const box of open()) box.checked = to; count(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const chosen = ticked();
    for (const box of boxes) box.disabled = true;
    send.disabled = every.disabled = true;
    let approved = 0, unknown = 0;
    for (const [at, box] of chosen.entries()) {
      status.textContent = 'Sending ' + (at + 1) + ' of ' + chosen.length + '. Keep this page open.';
      const said = document.getElementById('said-' + box.value);
      let done = false, lost = false, why = '';
      try {
        const {seen, ...body} = JSON.parse(box.dataset.mail);
        const response = await fetch('/agents/api/approvals/' + encodeURIComponent(box.value) + '/approve' + (seen === undefined ? '' : '?seen=' + encodeURIComponent(seen)), {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
        const answer = await response.json();
        done = response.ok && answer.approval && answer.approval.state === 'executed';
        lost = !!answer.approval && answer.approval.state === 'refused' && answer.approval.code === 'execution_failed';
        why = done ? '' : messages[answer.code || answer.approval && answer.approval.code] || (answer.approval && answer.approval.state === 'refused' ? 'Something about this mail or its customer changed after your manager asked. Your manager can ask you again.' : '');
      } catch { lost = true; }
      if (done) { approved++; said.textContent = 'Approved. Open its request to see what became of the email.'; box.closest('li').querySelector('details').open = false; }
      else if (lost) { unknown++; said.textContent = 'Nobody can say from here whether it was sent. Open its request before you do anything else.'; }
      else said.textContent = 'Not sent. ' + (why || 'Open it to see why.');
    }
    status.textContent = 'You approved ' + (approved === chosen.length ? (approved === 1 ? 'the ticked mail.' : 'all ' + approved + ' ticked mails.') : approved + ' of ' + chosen.length + '. The others say why not.') + (unknown ? ' Look at those first where nobody can say whether it was sent.' : '');
    status.focus();
    const left = boxes.length - chosen.length;
    form.querySelector('[data-after]').hidden = false;
    form.querySelector('[data-after]').firstElementChild.textContent = left ? 'You left ' + left + ' unticked. They still wait.' : '';
  });
  count();
}
`

export async function togetherPage(env:Env,rt:Runtime,request:Request,person:Person):Promise<Response>{
 const title='Mails that wait for your yes',found=await waitingMails(env,rt,request,person),pause=await pauseOf(rt)
 const page=async(content:string,status=200)=>{
  const shown=shell(rt,title,`<h1>${title}</h1>${pause?pauseNotice(pause):''}${content}<p><a href="/agents">Open Agents</a></p>${zone}`,status,true,script)
  return new Response(sayPaused(await shown.text()),shown)
 }
 if(!found)return page('<p>They could not load. Reload to try again.</p>',503)
 const {rows,single,more}=found
 const alone=single.length?`<section aria-labelledby="alone-title"><h2 id="alone-title">Answer these on their own page</h2><p>Something is new on the ticket, the time for it has passed, or your yes would do more than send one mail. Read that first.</p><ul class="stack">${single.map((id,index)=>`<li><a href="/agents/approvals/${encodeURIComponent(id)}">Open request ${index+1}</a></li>`).join('')}</ul></section>`:''
 if(!rows.length)return page(`<p>${single.length?'No mail can be answered here.':'No mail is waiting for you.'}</p>${alone}`)
 // What is the same for all of them stands once, so that what differs is seen.
 const same=rows.length>1?rows[0]!.lines.filter(line=>rows.every(row=>row.lines.includes(line))):[],proven=await personProven(rt,request),open=proven&&!pause
 const list=rows.map(row=>{
  const own=row.lines.filter(line=>!same.includes(line)),id=escape(row.id)
  return `<li><label class="choice"><input type="checkbox" value="${id}" data-mail="${escape(JSON.stringify(row.evidence))}"${open?'':' disabled'}><span><strong>${escape(row.to.join(', '))}</strong><br>${escape(row.subject)}</span></label>
   ${own.length?`<ul class="items">${own.map(item).join('')}</ul>`:''}<details open><summary aria-label="${escape('The whole email to '+about(row))}">The whole email</summary><div class="words">${mailText(row.text)}</div></details>
   <p class="meta"><a href="/agents/approvals/${encodeURIComponent(row.id)}" aria-label="${escape('Open the request for '+about(row))}">Open this request</a> · expires ${time(row.expires)}</p><p id="said-${id}" role="status"></p></li>`
 }).join('')
 return page(`<p>Each mail stands here as it leaves.${open?' Tick those you want to send, and press once. The others keep waiting.':''}</p>
  ${same.length?`<section aria-labelledby="same-title"><h2 id="same-title">The same for all ${rows.length}</h2><ul class="items">${same.map(item).join('')}</ul></section>`:''}
  <form data-together><section aria-label="Mails"><ul class="stack">${list}</ul></section>
  ${open?`<section aria-label="Your answer"><p>Your yes sends the ticked mails exactly as they stand above, each to the address beside its tick, and no other mail.</p><div class="actions"><button type="button" class="secondary" data-every>Tick all ${rows.length}</button><button type="submit" data-send disabled>Send the ticked mails</button></div>
  <div data-after hidden><p></p><a href="${TOGETHER_PAGE}">See what still waits</a></div>${more?`<p class="meta">These are the first ${most}. The next ones show once these are answered.</p>`:''}</section>`:''}</form>${proven?'':await askForProof(rt)}${alone}`)
}
