import type {Env} from '../../platform/env'
import {activeSql,deskRow,vendorName,type DeskRow} from '../../modules/outside-desk/store'
import {boundedText} from '../../vendor/agent-base/modules/agent-door/body'
import {error,json} from '../../vendor/agent-base/modules/agent-door/errors'
import {askForProof,escape,shell,time,zone} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {personProven} from '../../vendor/agent-base/modules/agent-door/person-proof'
import {registry} from '../../vendor/agent-base/modules/agent-door/registry'
import type {AgentDoorOptions,Person,Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {attention,dueOrder,dueRows,retainedReplies,type FollowThrough} from './desk-promises'
import {TOGETHER_PATH} from './files-add'
import {ANSWER_TOOL} from './outside-desk-names'
import {pauseNotice,pauseOf} from './paused-answer'
import {linkedProject} from './people'
import {validReminder} from './reply-plan'

export const reminderPage=TOGETHER_PATH+'?reminders=1'
export const remindersRequested=(request:Request)=>new URL(request.url).searchParams.get('reminders')==='1'
const size=20
function entry(row:FollowThrough,desk:DeskRow,open:boolean){
 const check=attention(row,desk),confirmed=row.state==='done'
 return `<li data-approval-summary data-reminder="${escape(row.number)}">
  <div class="heading"><h3>#${escape(row.number)}${row.customer_name?' · '+escape(row.customer_name):''}</h3>
   <span class="meta">${confirmed?'Recorded':'Attempted'} ${time(row.answered_at)}</span></div>
  ${check?`<p class="notice">${escape(check)}</p>`:''}
  ${row.what?`<p data-commitment><strong>${escape(row.what)}</strong>${row.by?' · due '+escape(row.by):''}</p>`:''}
  <details><summary>${confirmed?'Read the public reply':'Check the proposed words'}</summary><div class="words">${escape(row.content)}</div></details>
  ${row.what&&open?`<details data-correct><summary>Correct or remove this reminder</summary>
   <form data-change-reminder="${escape(row.id)}" data-version="${row.version}" autocomplete="off">
    <label>Work still owed<textarea name="what" rows="3" minlength="3" required>${escape(row.what)}</textarea></label>
    <label>Agreed due date, if any<input type="date" name="by" value="${escape(row.by??'')}"></label>
    <p>Check the work in your records first. Removing the reminder leaves the public reply and ticket alone.</p>
    <div class="actions"><button type="submit">Save correction</button>
     <button type="submit" name="remove" formnovalidate class="secondary">Remove reminder</button></div>
   </form></details><p role="status" tabindex="-1"></p>`:''}</li>`
}

const script=`
for (const form of document.querySelectorAll('[data-change-reminder]')) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const entry = form.closest('[data-reminder]'), message = entry.querySelector('[role=status]');
    const buttons = form.querySelectorAll('button'), remove = event.submitter?.name === 'remove';
    const owed = remove ? null : {what: form.elements.what.value.trim(), by: form.elements.by.value || null};
    if (owed && (owed.what.length < 3 || owed.what.length > 300 || owed.what.includes('\\n'))) {
      message.textContent = 'Use one line of 3 to 300 characters.'; form.elements.what.focus(); return;
    }
    for (const b of buttons) b.disabled = true;
    try {
      const response = await fetch(location.href, {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({id: form.dataset.changeReminder, version: Number(form.dataset.version), owed})});
      if (!response.ok || !(await response.json()).saved) throw new Error();
      const line = entry.querySelector('[data-commitment]');
      if (remove) {
        line.remove();
        entry.querySelector('[data-correct]').remove();
      } else {
        line.textContent = owed.what + (owed.by ? ' · due ' + owed.by : '');
        form.dataset.version = Number(form.dataset.version) + 1;
        entry.querySelector('[data-correct]').open = false;
      }
      message.textContent = remove ? 'Reminder removed. No ticket or payment changed.' : 'Private reminder corrected.';
    } catch { message.textContent = 'Could not confirm your change. Reload and check the current reminder.'; }
    finally { for (const b of buttons) b.disabled = false; message.focus(); }
  });
}
`

export async function showReminders(env:Env,rt:Runtime,request:Request,person:Person){
 if(!person.active||person.role!=='owner')return error('forbidden',403)
 if(!await personProven(rt,request))return shell(rt,'Private reminders',await askForProof(rt,'check reminders'),403)
 const project=await linkedProject(env),pause=await pauseOf(rt)
 const desk=project&&await deskRow(env,project.project_id)
 if(!desk)return error('not_found',404)
 // The last reply remains a usable boundary even after a reminder on this page is removed.
 const params=new URL(request.url).searchParams,after=params.get('after'),at=Number(params.get('at'))
 if(after!==null&&(!after||!Number.isSafeInteger(at)||at<=0))return error('invalid_arguments')
 const cursor=after?' AND (coalesce(w.settled_at,w.created_at),w.id)>(?,?)':''
 const {results}=await env.DB.prepare(`${dueRows},w.content ${retainedReplies}${cursor}${dueOrder}`)
  .bind(desk.project_id,ANSWER_TOOL,...after?[at,after]:[],size+1).all<FollowThrough>()
 const rows=results.slice(0,size),last=rows.at(-1)
 const next=results.length>size&&last?`${reminderPage}&at=${last.answered_at}&after=${encodeURIComponent(last.id)}`:null
 return shell(rt,'Replies to check',`<h1>Replies to check</h1>
  <p>Private reminders and uncertain outcomes from replies through HappyToHelp in ${vendorName[desk.vendor]}. Check what you still owe even on finished tickets.</p>
  ${pause?pauseNotice(pause):''}
  <section aria-label="Replies">${rows.length?`<ul class="stack">${rows.map(row=>entry(row,desk,!pause)).join('')}</ul>`:'<p>No more saved reminders or reply checks here.</p>'}
  <div class="actions">${after?`<a href="${reminderPage}">Start again</a>`:''}${next?`<a href="${escape(next)}">Next replies</a>`:''}</div></section>
  <p>Check earlier replies and answers typed directly in the desk too. Keep longer commitments in your own records. These reminders go with the ticket after seven quiet days, seven days without a successful look, erasure or disconnection.</p>
  <a href="${TOGETHER_PATH}">Review waiting replies</a>${zone}`,200,true,script)
}

export async function changeReminder(env:Env,options:AgentDoorOptions,request:Request){
 if(request.headers.has('authorization')||request.headers.get('origin')!==options.origin)return error('forbidden',403)
 const person=await options.people.session(request)
 if(!person?.active||person.role!=='owner'||!await personProven({options,tools:registry(options),now:Date.now},request))return error('forbidden',403)
 let body:{id?:unknown;version?:unknown;owed?:unknown}
 try{body=JSON.parse(await boundedText(request,4096))}catch{return error('invalid_arguments')}
 if(typeof body?.id!=='string'||!Number.isSafeInteger(body.version)||!validReminder(body.owed))return error('invalid_arguments')
 const result=await env.DB.prepare(`UPDATE outside_writes SET rests_on=json_set(rests_on,'$.owed',json(?),'$.owed_version',?+1)
  WHERE id=? AND kind='answer' AND state='done' AND remote_id IS NOT NULL AND content IS NOT NULL
  AND json_extract(rests_on,'$.owed.what') IS NOT NULL AND coalesce(json_extract(rests_on,'$.owed_version'),0)=?
  AND EXISTS(SELECT 1 FROM outside_tickets t JOIN h2h_business_project p ON p.project_id=t.project_id
   JOIN memberships m ON m.project_id=t.project_id AND m.role='owner' AND m.user_id=?
   WHERE t.id=outside_writes.ticket_id AND t.project_id=outside_writes.project_id AND t.state<>'erased')
  AND ${activeSql('outside_writes.project_id')}`).bind(JSON.stringify(body.owed),body.version,body.id,body.version,person.id).run()
 return result.meta.changes===1?json({saved:true}):error('revision_conflict',409)
}
