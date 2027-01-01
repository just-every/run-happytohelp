import type {Vendor} from '../../modules/outside-desk/contract'
import {statusWord,type Plan} from '../../modules/outside-desk/answer-status'
import {planLines,recheck,type Reminder} from './reply-plan'
import {escape,time} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {amounts} from '../../modules/conversations/money/amounts'
import {plain} from '../../modules/conversations/money/text'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {askOwnerItems} from './ask-owner'
import {kindItems} from './answer-kind-names'
import {wordsOf} from './owner-today'

export const mailText=(text:string)=>text.split('\n').map(line=>amounts(plain(line)).length?`<strong data-sum>${escape(line)}</strong>`:escape(line)).join('\n')
type Customer={name:string|null;question:string;number:string;desk:string;vendor:Vendor;earlier:string[]}

/** Keep the warning, evidence, sender, any deadline and money checks in view.
 * The common one-reply limit stands once above the form. */
function privateNotes(saved:SavedApproval,lines:string[]){
 const {args,tool}=saved,[why,limit]=askOwnerItems(tool,args),[kind]=kindItems(args)
 return lines.flatMap(line=>{
  if(line===limit)return []
  if(line===kind)return [`Kind · ${args.kind}`]
  if(line===why&&args.owner_revision)return args.original_note?['Original note · '+args.original_note]:[]
  if(line===why&&typeof args.ask_owner==='string')return [args.ask_owner]
  return [line.replace(/^Public answer in (?:Freshdesk|Zendesk) on ticket #\d+, in the name of /,'Reply as ').replace(/\. The customer does not see this line\.$/,'.')]
 }).map(line=>`<li>${escape(line)}</li>`).join('')
}

export function freshCard(id:string,saved:SavedApproval,customer:Customer,open:boolean,asked:string|null){
 const {to,subject,text,lines}=wordsOf(saved),{revision,summary_sha256}=saved
 const who=escape(customer.name??to![0]!),ticket=escape(customer.number)
 const evidence=escape(JSON.stringify({revision,summary_sha256,yes:'once'}))
 const {args}=saved,then=(args.then??'unchanged') as Plan,owed=args.owed as Reminder|null
 const plan=args.then?planLines(args,customer.vendor):['No status change requested.','Earlier request · check these words for promises.']
 const choices:Plan[]=then==='unchanged'?['unchanged','open','pending','solved']:['open','pending','solved']
 const status=args.finished?'<strong>Finished in Freshdesk · no status change</strong>':
  `<label>Request this status<select data-then>${choices.map(value=>`<option value="${value}"${then===value?' selected':''}>${statusWord(customer.vendor,value)}</option>`).join('')}</select></label>`
 const notes=args.then?lines!.slice(0,-plan.length-customer.earlier.length):lines!
 const notice=recheck(asked,owed?.by??null,Date.now())
 const selection=!open?' disabled':args.owner_revision||args.finished||notice?'':` data-fresh-original="${escape(asked?.slice(0,10))}"`
 const title=escape(subject!),address=escape(to![0]!),link='/agents/approvals/'+encodeURIComponent(id)
 return `<li data-fresh="${ticket}" data-approval-summary>
  <div class="heading"><h2>${title}</h2><span class="meta">${customer.desk}${asked?' · <span data-proposed>Proposed '+time(asked)+'</span>':''} · expires ${time(saved.expires_at)}</span></div>
  <p class="row-title" data-to>${who}${customer.name?' · '+address:''}</p>
  ${args.finished?'<p class="notice"><strong>Finished ticket</strong> · Check the last public messages before approving one follow-up.</p>':''}
  ${notice?`<p class="notice" data-recheck><strong>${escape(notice)}</strong> Choose this reply individually, edit or decline it.</p>`:''}
  <p class="words" data-question>${escape(customer.question)}</p>
  <div class="meta" data-private><strong>Private</strong><ul class="items">${privateNotes(saved,notes)}</ul></div>
  <div class="field" data-preview><h3>${saved.args.owner_revision?'Revised public reply':'Public reply'}</h3><div class="words" data-reply>${mailText(text!)}</div></div>
  <div class="field" data-plan><strong>${escape(plan[0]!)}</strong><p>${escape(plan[1]!)}</p>${customer.earlier.map(line=>`<p>${escape(line)}</p>`).join('')}</div>
  <div class="field" data-editor hidden><label>Edit public reply<textarea data-content rows="5"></textarea></label>
   ${status}
   <label>New private reminder<textarea rows="3" data-what>${escape(owed?.what??'')}</textarea></label>
   <label>Due date, if agreed<input data-by type="date" value="${escape(owed?.by??'')}"></label>
   <p>Check the reminder against your new words. Clear both fields for no new promise. Earlier reminders stay separate.</p>
   <p>Saving replaces this request. Review your changes before sending.</p>
   <div class="actions"><button type="button" data-save>Save for review</button><button type="button" class="secondary" data-cancel>Cancel</button></div></div>
  <div data-choices><div class="heading"><label class="choice"><input type="checkbox" autocomplete="off" value="${escape(id)}" data-mail="${evidence}"${selection}><span>${args.finished?'Send one follow-up to':'Send to'} ${who}</span></label>
   ${open?`<div class="actions"><button type="button" data-edit class="secondary">Edit</button><button type="button" data-decline class="secondary">Decline</button></div>`:''}</div></div>
  <p role="status" tabindex="-1" id="said-${escape(id)}"></p><a href="${link}" aria-label="Open request for ${title}">Open this request</a></li>`
}
