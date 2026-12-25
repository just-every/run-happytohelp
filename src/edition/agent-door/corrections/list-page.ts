import type {Env} from '../../../platform/env'
import {ticketUrl} from '../../../modules/api-integrations/ticket-link'
import {error} from '../../../vendor/agent-base/modules/agent-door/errors'
import {askForProof,escape,shell,time} from '../../../vendor/agent-base/modules/agent-door/page-frame'
import {personProven,unproven} from '../../../vendor/agent-base/modules/agent-door/person-proof'
import type {Person,Runtime} from '../../../vendor/agent-base/modules/agent-door/types'
import {linkedProject} from '../people'
import {corrections,type Correction} from './known'
import {writtenIn} from './elsewhere'
import {removePath} from './names'

const script=`
for (const form of document.querySelectorAll('[data-remove-correction]')) form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button'); button.disabled = true;
  try {
    const response = await fetch(form.action, {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: '{}'});
    if (response.ok) { location.reload(); return; }
    status.textContent = messages[(await response.json()).code] || 'It could not be removed. Reload and try again.';
  } catch { status.textContent = 'It could not be removed. Reload and try again.'; }
  status.focus(); button.disabled = false;
});
`
const quoteList=(words:readonly string[])=>words.map(text=>`<li>“${escape(text)}”</li>`).join('')
const about=(env:Env,origin:string,project:string,item:Correction)=>item.place==='desk'?item.number?`ticket #${escape(item.number)} in your other desk`:'your other desk':item.ticket?`<a href="${escape(ticketUrl(env,origin,project,item.ticket))}">a ticket</a>`:'a message to a customer'
const from=(env:Env,origin:string,project:string,item:Correction)=>`${item.by==='owner'?'a correction of the owner':'a correction of a teammate'} on ${about(env,origin,project,item)}, ${time(item.at)}`

/** What agents keep from corrections, for the owner: their lines and not his rules, where the old words still stand, and what is not settled. */
export async function correctionsPage(env:Env,rt:Runtime,request:Request,person:Person){
 const title='Corrections',page=(content:string)=>shell(rt,title,`<h1>${title}</h1>${content}<p><a href="/agents">Open Agents</a></p>`,200,true,script)
 if(person.role!=='owner')return page('<p>Only an owner sees what agents keep from corrections.</p>')
 const project=(await linkedProject(env))?.project_id
 if(!project)return page('<p>No workspace is linked.</p>')
 const {origin}=rt.options,all=await corrections(env,project,origin),kept=all.filter(item=>item.how==='learned'),open=all.filter(item=>item.how!=='learned').slice(0,20),proven=await personProven(rt,request)
 const places=await Promise.all(kept.map(item=>writtenIn(env,project,item.wrong)))
 const lines=kept.map((item,index)=>{
  const {articles,saved_replies}=places[index]!
  return `<li data-correction="${escape(item.id)}"><p><strong>${escape(item.says)}</strong></p><p class="meta">Your agent wrote this line from ${from(env,origin,project,item)}. ${item.only?'It holds for that customer only.':'It holds for every customer.'}</p>
   ${item.wrong.length?`<p>These words no longer go out without a yes:</p><ul class="items">${quoteList(item.wrong)}</ul>`:''}
   ${articles.length||saved_replies.length?`<div class="notice" data-still-written><p><strong>The old words still stand here. HappyToHelp does not change them for you:</strong></p><ul class="items">${articles.map(({title})=>`<li>Help article: <a href="/projects/${encodeURIComponent(project)}/articles">${escape(title)}</a></li>`).join('')}${saved_replies.map(({title})=>`<li>Saved reply: <a href="/projects/${encodeURIComponent(project)}/macros">${escape(title)}</a></li>`).join('')}</ul></div>`:''}
   ${proven?`<div class="actions"><form action="/agents/api/corrections/${encodeURIComponent(item.id)}/remove" method="post" data-remove-correction><button type="submit" class="secondary" aria-label="${escape('Remove: '+item.says)}">Remove</button></form></div>`:''}</li>`
 }).join('')
 const unsettled=open.map(item=>`<li><p>${item.note?`“${escape(item.note)}”`:'Somebody answered in other words than your agent wrote.'}</p><p class="meta">From ${from(env,origin,project,item)}.${item.only?' Only for that customer.':''}</p></li>`).join('')
 return page(`<p>When you say no to an answer and say why, or write it in your own words, your agent reads that before it writes to anybody else. It keeps what holds for others as one line here. These lines are your agent’s words, not rules you wrote.</p>
  <section aria-labelledby="kept-title"><h2 id="kept-title">What your agent keeps</h2>${kept.length?`<ul class="stack">${lines}</ul>`:'<p>Nothing yet.</p>'}${kept.length&&!proven?await askForProof(rt,'remove a line'):''}</section>
  ${open.length?`<section aria-labelledby="open-title"><h2 id="open-title">Corrections your agent has not kept yet</h2><p>It sees these with each ticket already.</p><ul class="stack">${unsettled}</ul></section>`:''}`)
}
/** The owner takes a line away. The words go, and the correction it came from is not offered again. */
export async function removeCorrection(env:Env,rt:Runtime,request:Request):Promise<Response>{
 if(request.method!=='POST')return error('method_not_allowed',405)
 if(request.headers.get('authorization')||request.headers.get('origin')!==rt.options.origin)return error('forbidden',403)
 const person=await rt.options.people.session(request)
 if(!person)return error('unauthenticated',401)
 if(person.role!=='owner')return error('forbidden',403)
 const unshown=await unproven(rt,request)
 if(unshown)return unshown
 const project=(await linkedProject(env))?.project_id,id=decodeURIComponent(removePath.exec(new URL(request.url).pathname)![1]!)
 const [changed]=await env.DB.batch([
  env.DB.prepare("UPDATE owner_corrections SET ended='removed',says='',instead_json='[]',older_json='[]' WHERE id=? AND project_id=? AND ended IS NULL").bind(id,project??''),
  // In the kept desk it is a rule as well, and goes from there with it.
  env.DB.prepare("DELETE FROM outside_rules WHERE id=? AND project_id=? AND source='correction'").bind(id,project??''),
 ])
 return changed!.meta.changes?Response.json({removed:{id}},{headers:{'cache-control':'no-store'}}):error('not_found',404)
}
