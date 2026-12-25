import type {Env} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {createAgentDoor,type AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import {isKind} from './answer-kind-names'
import {kindItemsOf,kindRecord,standingKinds,type KindItem,type KindRecord} from './answer-kinds'
import type {AskedKind} from './kind-door'
import {kindOfStanding} from './kind-policy'

/** What the owner's pages say of a kind, beside what the shared pages say of any request and any standing approval. */
const entities:Record<string,string>={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>entities[c]!)
export const isPage=(response:Response)=>!!response.headers.get('content-type')?.startsWith('text/html')
const what:Record<KindItem['what'],string>={sent_as_written:'sent as written',changed:'changed before it was sent',thrown_away:'declined or not used',sent_without_asking:'went out without asking'}
const listed=(items:KindItem[])=>items.length?`<ul class="items">${items.map(item=>`<li>${item.url?`<a href="${escape(item.url)}">${escape(item.ticket)}</a>`:escape(item.ticket)} · ${what[item.what]} · <time datetime="${item.at}">${item.at}</time></li>`).join('')}</ul>`:''
export const judged='Your manager gave this kind its name and decides which answers belong to it. HappyToHelp does not check that.'
export const stillAsks='What still asks you: every other answer, each one about giving or changing money, each sum you have not published and each one your manager marks for you. Nothing goes out when the customer wrote again.'
export function recordWords({sent_as_written,changed,thrown_away,sent_without_asking}:KindRecord){
 return sent_as_written+changed+thrown_away+sent_without_asking===0?'There is no record yet. HappyToHelp has not seen what became of an answer of this kind.'
  :`HappyToHelp counted, of earlier drafts and answers of this kind: ${sent_as_written} sent as written, ${changed} changed before sending, ${thrown_away} declined or not used.${sent_without_asking?` ${sent_without_asking} more went out without asking you.`:''}`
}
/** What his yes to a kind does, beside the record of that kind, and a second yes for these words alone. */
export async function withKind(env:Env,origin:string,kind:AskedKind,response:Response){
 if(!response.ok)return response
 const page=isPage(response)?await response.text():null,body=page===null?await response.json() as {approval?:{state?:string}}:null
 if(body?body.approval?.state!=='pending':!page!.includes('<p data-approval-standing>'))return page===null?Response.json(body,response):new Response(page,response)
 const [record,items]=await Promise.all([kindRecord(env,kind.surface),kindItemsOf(env,origin,{kind:kind.surface})])
 if(body){
  Object.assign(body.approval!,{kind:{name:kind.name,judged_by_agent:judged,still_asks:stillAsks,record:{...record,words:recordWords(record)},items,yes_to_this_one_only:'Answer with yes "once" instead.'}})
  return Response.json(body,response)
 }
 const lasting=page!.includes('name="yes" value="standing"')
 const section=`<div class="field" data-answer-kind="${escape(kind.surface)}"><h2>The kind “${escape(kind.name)}”</h2><p>${judged}</p>${lasting?`<p>${stillAsks}</p>`:''}<h2>What became of earlier ones</h2><p data-kind-record>${recordWords(record)}</p>${listed(items)}</div>`
 const shown=page!.replace(/<p data-approval-standing>[^<]*<\/p>/,words=>words+section)
 return new Response(lasting?twoYeses(shown,'Yes, this kind from now on'):shown,response)
}
/** The shared page has one yes. The second is the same form without the end date, and says that it covers these words alone.
 * Three long buttons read one under the other, the lasting one with its end date first. */
export function twoYeses(shown:string,lasting:string){
 const button='data-approval-action="approve">Approve</button></form>',inOrder='.actions{flex-direction:column;align-items:stretch;max-width:26rem}.actions form{flex:none}.actions button{width:100%}.actions .field{margin:0 0 12px}'
 return !shown.includes(button)?shown:shown.replace('</style>',inOrder+'</style>').replace(/<form action="[^"]*\/approve(?:\?[^"]*)?"[\s\S]*?<\/form>/,form=>form.replace('>Approve</button>',`>${lasting}</button>`)
  +form.replace(/<div class="field">[\s\S]*?<\/div>/,'').replace('name="yes" value="standing"','name="yes" value="once"').replace(button,'class="secondary" data-approval-action="approve-once">Send only this one</button></form>'))
}

const nameOf=(row:{surface:string;name:string|null})=>`${isKind(row.surface,REPLY_TOOL)?'Replies here':'Answers in your other desk'}: “${row.name??'a kind whose name is no longer kept'}”`
const went=(n:number)=>`${n} ${n===1?'answer':'answers'} went out under it`
interface Entry {id:string;in_force:boolean;revoked_at:string|null;ended:boolean}
/** The owner's standing approvals, with the name of each kind and what went out under it. */
export async function withStandingKinds(env:Env,request:Request,response:Response,options:AgentDoorOptions){
 if(!response.ok)return response
 const {origin}=options,path=new URL(request.url).pathname,one=/^\/agents\/standing\/([^/]+)\/?$/.exec(path)?.[1]
 if(isPage(response)){
  const page=await response.text(),ids=one?[one]:[...page.matchAll(/data-standing-id="([^"]+)"/g)].map(match=>match[1]!),rows=ids.length?await standingKinds(env,ids):[]
  if(!rows.length)return new Response(page,response)
  if(one){
   const [row]=rows,name=escape(nameOf(row!)),items=await kindItemsOf(env,origin,{standing:row!.id})
   return new Response(page.replace(/<h1>[^<]*<\/h1>/,()=>`<h1>${name}</h1>`).replace(/<div class="actions">|<\/section>/,found=>`<p>${judged}</p><p data-kind-sent="${row!.sent}">${went(row!.sent)}.</p>${listed(items)}${found}`),response)
  }
  return new Response(rows.reduce((page,row)=>page.replace(new RegExp(`(data-standing-id="${row.id}">)[^<]*(</a><p class="meta">[\\s\\S]*?)(</p>)`),(_,open,meta,close)=>`${open}${escape(nameOf(row))}${meta} · <span data-kind-sent="${row.sent}">${went(row.sent)}</span>${close}`),page),response)
 }
 const body=await response.json() as {standing:Entry|Entry[]},entries=[body.standing].flat()
 for(const row of await standingKinds(env,entries.map(entry=>entry.id))){
  const entry=entries.find(entry=>entry.id===row.id)!
  Object.assign(entry,{kind:row.name,sent:row.sent})
  // The list judges every row under the policy as it stands for all. One kind is judged as its own page does.
  if(Array.isArray(body.standing)&&!entry.in_force&&!entry.revoked_at&&!entry.ended)entry.in_force=await inForce(env,options,request,row.id)
 }
 return Response.json(body,response)
}
async function inForce(env:Env,options:AgentDoorOptions,request:Request,id:string){
 const alone={...options}
 await kindOfStanding(env,alone,id)
 const answer=await createAgentDoor(alone).handle(new Request(`${options.origin}/agents/api/standing/${encodeURIComponent(id)}`,{headers:request.headers}))
 return !!answer?.ok&&(await answer.json() as {standing:{in_force:boolean}}).standing.in_force
}
