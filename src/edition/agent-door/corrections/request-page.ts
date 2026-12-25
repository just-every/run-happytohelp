import type {Env} from '../../../platform/env'
import {REPLY_TOOL,START_TOOL} from '../../../platform/agent-message-tools'
import type {SavedApproval} from '../../../vendor/agent-base/modules/agent-door/approvals'
import {escape} from '../../../vendor/agent-base/modules/agent-door/page-frame'
import {lineOf} from '../../../modules/outside-desk/words'
import {ANSWER_TOOL} from '../outside-desk-names'
import {linkedProject} from '../people'
import {peopleOf} from './people'
import {corrections,correctedIn,countsFor,type Correction} from './known'
import {CORRECTIONS_PAGE} from './names'
import {waitingRequests} from './shown'
import {day,sentenceWith,stands} from './words'

const writes=new Set([REPLY_TOOL,START_TOOL,ANSWER_TOOL])
const said=(item:Correction,words:string)=>`These words were corrected on ${day(item.at)}: “${lineOf(words,300)}”${item.says?` Your agent kept from it: “${item.says}”`:item.note?` The reason given: “${item.note}”`:item.sent?` Sent instead: “${lineOf(item.sent,300)}”`:''}`
/** What a person has to know before they say yes to words that were corrected before. Empty for every other request. */
export async function correctedNotices(env:Env,origin:string,saved:SavedApproval):Promise<string[]>{
 if(!writes.has(saved.tool)||typeof saved.args.content!=='string')return []
 const project=(await linkedProject(env))?.project_id
 if(!project)return []
 const text=saved.args.content,found=await correctedIn(env,project,await corrections(env,project,origin),text,await peopleOf(env,project,saved))
 return found?[said(found.item,sentenceWith(text,found.words))]:[]
}
/** After a no: the others that wait with the same words, for whoever said it. */
async function sameElsewhere(env:Env,origin:string,id:string){
 const project=(await linkedProject(env))?.project_id
 if(!project)return []
 const all=await corrections(env,project,origin),item=all.find(item=>item.id===id)
 if(!item?.wrong.length)return []
 const holding=(await waitingRequests(env)).filter(({id:other,saved})=>other!==id&&writes.has(saved.tool)&&item.wrong.some(words=>stands(String(saved.args.content),words)))
 const people=item.only?await Promise.all(holding.map(({saved})=>peopleOf(env,project,saved))):[]
 return holding.filter((_,index)=>!item.only||countsFor(item,people[index]!)).map(({id,saved})=>({id,name:('target' in saved.summary?saved.summary.target?.name:undefined)??'A request'}))
}

const script=`
document.addEventListener('submit', async event => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.hasAttribute('data-decline')) return;
  event.preventDefault(); event.stopImmediatePropagation();
  const field = name => form.elements.namedItem(name), button = form.querySelector('button');
  button.disabled = true; status.textContent = 'Saving…';
  try {
    const reason = field('reason').value.trim();
    const response = await fetch(form.action, {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json', 'Accept': 'application/json'},
      body: JSON.stringify({revision: JSON.parse(field('revision').value), summary_sha256: field('summary_sha256').value, ...(reason ? {reason} : {}), ...(field('only_this_customer').checked ? {only_this_customer: true} : {})})});
    if (response.ok) { location.reload(); return; }
    const {code} = await response.json();
    status.textContent = messages[code] || 'Could not save (' + (code || response.status) + ').';
  } catch { status.textContent = 'Could not save. Reload to check the current state.'; }
  status.focus(); button.disabled = false;
}, true);
`
const declineForm=/<form action="([^"]*\/reject)" method="post" data-json-action>([\s\S]*?)<button type="submit" [^>]*>Decline<\/button><\/form>/
/** A no can say why, and for whom. The agent reads it; nobody else does. */
const reasonFields=`<div class="field"><label for="decline-reason">If no: what should it say instead, or why not?</label><textarea id="decline-reason" name="reason" maxlength="1000" rows="3" aria-describedby="decline-reads"></textarea><p class="meta" id="decline-reads">Your manager reads this and stops using the old words. The customer does not see it. You can leave it empty.</p>
 <label class="choice"><input type="checkbox" name="only_this_customer"> Only for this customer</label></div>`
function withReason(page:string){
 if(!declineForm.test(page))return page
 let form=''
 const rest=page.replace(declineForm,(_,action,fields)=>{form=`<form action="${action}" method="post" data-json-action data-decline>${fields}${reasonFields}<button type="submit" class="secondary" data-approval-action="reject">Decline</button></form>`;return '<!--decline-->'})
 return rest.replace('<!--decline--></div>',()=>`</div>${form}`).replace(/<\/script><\/body>/,()=>script+'</script></body>')
}
/** The page and the JSON of one request: what was corrected before, before a yes, and after a no where the same words still wait. */
export async function withCorrected(env:Env,origin:string,id:string,response:Response){
 if(!response.ok)return response
 const row=await env.DB.prepare("SELECT state,saved,json_extract(result,'$.fields.owner_note') note,json_extract(result,'$.fields.only_this_customer') only FROM agent_door_approvals WHERE id=? AND state IN ('pending','rejected') AND json_extract(saved,'$.tombstone') IS NULL").bind(id).first<{state:string;saved:string;note:string|null;only:number|null}>()
 const saved=row&&JSON.parse(row.saved) as SavedApproval
 if(!saved||!writes.has(saved.tool))return response
 const pending=row.state==='pending',notices=pending?await correctedNotices(env,origin,saved):[],same=pending?[]:await sameElsewhere(env,origin,id)
 if(!response.headers.get('content-type')?.startsWith('text/html')){
  const body=await response.json() as {approval?:object}
  if(body.approval)Object.assign(body.approval,notices.length?{corrected_before:notices}:{},row.note?{your_reason:row.note,...(row.only?{only_this_customer:true}:{})}:{},same.length?{same_words_wait:same.map(({id,name})=>({id,name,url:`${origin}/agents/approvals/${id}`}))}:{})
  return Response.json(body,response)
 }
 const page=await response.text()
 if(pending)return new Response(withReason(page).replace('<div data-approval-summary',found=>notices.map(words=>`<p class="notice" data-corrected-before><strong>${escape(words)}</strong></p>`).join('')+found),response)
 const after=`${row.note?`<p data-decline-reason>Your reason${row.only?', only for this customer':''}: “${escape(row.note)}”</p>`:''}${same.length?`<div class="notice" data-same-words><p><strong>${same.length===1?'Another answer that waits has':`${same.length} other answers that wait have`} the same words.</strong></p><ul class="items">${same.map(({id,name})=>`<li><a href="/agents/approvals/${encodeURIComponent(id)}">${escape(name)}</a></li>`).join('')}</ul></div>`:''}${row.note?`<p><a href="${CORRECTIONS_PAGE}">What your agent keeps from your corrections</a></p>`:''}`
 return new Response(after?page.replace('<details><summary>Details',found=>after+found):page,response)
}
