import type {Env} from '../../platform/env'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {escape} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {readDetails} from '../../modules/draft-sources/details'
import {quoted} from '../../modules/outside-desk/words'
import {namedSources,shownSources} from './named-sources'
import {ANSWER_TOOL} from './outside-desk-names'

/** The dates, amounts and numbers of an answer for the kept desk for which the agent named nothing. On a ticket here, HappyToHelp looks in
 * the records itself, and that list stands below. */
function unnamed({tool,args}:SavedApproval){
 if(tool!==ANSWER_TOOL)return []
 const named=namedSources(args),texts=readDetails(String(args.content),null).details.map(({text})=>text)
 return [...new Set(texts)].filter(text=>!named.some(({words})=>quoted(words,text)!==null||quoted(text,words)!==null))
}
/** Beside the words on the page where the owner answers: what the agent says each price, date or promise rests on. */
export async function namedBlock(env:Env,origin:string,projectId:string,reader:string,saved:SavedApproval){
 const rows=await shownSources(env,origin,projectId,reader,saved),open=unnamed(saved)
 if(!rows.length&&!open.length)return ''
 const list=rows.map(row=>`<div data-named-source="${row.found?'there':'none'}"><dt>${escape(row.words)}</dt><dd>${row.found?row.link?.startsWith(origin+'/')?`<a href="${escape(row.link)}">${escape(row.says)}</a>`:escape(row.says):`<strong>${escape(row.says)}</strong>`}${
  row.link&&!row.link.startsWith(origin+'/')?`<br><span class="meta">${escape(row.link)}</span>`:''}${row.quote?`<br><span class="meta">“${escape(row.quote)}”</span>`:''}</dd></div>`)
 return `<div data-named-sources><h2>What your agent says this rests on</h2>${rows.length?`<p class="meta">HappyToHelp checked that each source is there, not that it says the same. The customer does not see this.</p><dl class="fields">${list.join('')}</dl>`:''}${
  open.length?`<p data-unnamed-sources><strong>Your agent names nothing for: ${open.map(text=>`“${escape(text)}”`).join(', ')}.</strong></p>`:''}</div>`
}
