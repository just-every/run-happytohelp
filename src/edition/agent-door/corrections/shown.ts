import type {Env} from '../../../platform/env'
import {ticketScopeSql} from '../../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../../modules/conversations/contact-privacy'
import {lineOf} from '../../../modules/outside-desk/words'
import type {ToolContext} from '../../../vendor/agent-base/modules/agent-door/index'
import type {SavedApproval} from '../../../vendor/agent-base/modules/agent-door/approvals'
import {LEARN as DESK_LEARN} from '../outside-desk-names'
import {mayRead} from '../owner-answers'
import {correctedIn,corrections,countsFor,type Correction} from './known'
import {LEARN_TOOL} from './names'
import {day,stands} from './words'

const newestRaw=10,rawFor=90*86400000,most=1200
type Reader=Pick<ToolContext,'person'|'origin'|'now'>
const meaning=(tool:string)=>`What the owner or a teammate corrected in your words, newest first. It goes before every older answer, draft or saved reply that says otherwise: where one is about what you write, follow it, and do not use the words it replaces. Where two disagree, the newer one counts. You judge what is about the same thing; HappyToHelp compares words only. for undecided: decide whether it holds for other customers, and keep it once with ${tool}. you_wrote and sent_instead were for another customer: carry no name or detail over. owner_note is for you alone.`
export const correctionsSchema={type:'object',description:'Present when somebody of the company corrected words of yours: a no with a reason, a draft they changed, or an answer they wrote themselves after a no. Read it before you write, and before you take an older answer as how the company answers this.',
 properties:{meaning:{type:'string'},items:{type:'array',items:{type:'object'}}},required:['meaning','items'],additionalProperties:false} as const

/** Those that this caller may read. A line an agent kept for everybody names no customer. The rest follow the ticket or the request they are from. */
export async function readableFor(env:Env,ctx:Reader,projectId:string,list:readonly Correction[],desk=false){
 const ids=[...new Set(list.flatMap(item=>item.place==='here'&&item.ticket&&!(item.how==='learned'&&!item.only)?[item.ticket]:[]))]
 const open=new Set(ids.length?(await env.DB.prepare(`SELECT c.id FROM conversations c WHERE c.project_id=? AND c.id IN (SELECT value FROM json_each(?)) AND ${ticketScopeSql('?')} AND ${contactAvailableSql()}`).bind(projectId,JSON.stringify(ids),ctx.person.id).all<{id:string}>()).results.map(({id})=>id):[])
 const may=await Promise.all(list.map(async item=>item.how==='learned'&&!item.only||(item.place==='desk'?desk||!item.only:!item.ticket||open.has(item.ticket))&&(!item.saved||await mayRead(env,ctx,item.saved))))
 return list.filter((_,index)=>may[index])
}
export interface Waiting {id:string;saved:SavedApproval}
/** The requests that wait for a yes, with the words each would send. */
export const waitingRequests=async(env:Env):Promise<Waiting[]>=>(await env.DB.prepare(`SELECT id,saved FROM agent_door_approvals WHERE state='pending' AND json_extract(saved,'$.expires_at')>? AND json_extract(saved,'$.tombstone') IS NULL AND json_type(saved,'$.args.content')='text' ORDER BY rowid DESC LIMIT 200`)
 .bind(new Date().toISOString()).all<{id:string;saved:string}>()).results.map(row=>({id:row.id,saved:JSON.parse(row.saved) as SavedApproval}))
export const saysCorrected=(item:Correction,text:string)=>item.stops?item.wrong.find(words=>stands(text,words)):undefined

const cut=(text:string)=>text.length>most?text.slice(0,most)+'…':text
export function correctionView(item:Correction,waits:readonly Waiting[]=[]){
 return {id:item.id,at:new Date(item.at).toISOString(),by:item.by,how:item.how,for:item.only?'this_customer':item.how==='learned'?'everybody':'undecided',
  ...(item.says?{rule:item.says}:{}),...(item.how==='learned'&&item.wrong.length?{instead_of:item.wrong}:{}),
  ...(item.wrote?{you_wrote:cut(item.wrote)}:{}),...(item.note?{owner_note:item.note}:{}),...(item.sent?{sent_instead:cut(item.sent)}:{}),...(item.ticket&&(item.only||item.how!=='learned')?{ticket:item.ticket}:{}),...(item.number?{number:item.number}:{}),
  ...(waits.length?{still_waiting:waits.map(({id,saved})=>({approval_id:id,ticket:String(saved.args.id??'')}))}:{})}
}
/** What an agent gets with a ticket: everything kept, and the newest that nobody has settled yet. */
export async function correctionsFor(env:Env,ctx:Reader,projectId:string,{people,ticket=null,desk=false}:{people:readonly string[]|null;ticket?:string|null;desk?:boolean}){
 const all=await corrections(env,projectId,ctx.origin)
 let raw=0
 const list=(await readableFor(env,ctx,projectId,all.filter(item=>people?countsFor(item,people):!item.only),desk)).filter(item=>item.how==='learned'||item.ticket===ticket||item.at>ctx.now()-rawFor&&raw++<newestRaw)
 if(!list.length)return {list,shown:null}
 const waiting=await waitingRequests(env),may=await Promise.all(waiting.map(item=>mayRead(env,ctx,item.saved))),mine=waiting.filter((_,index)=>may[index])
 return {list,shown:{meaning:meaning(desk?DESK_LEARN:LEARN_TOOL),items:list.map(item=>correctionView(item,mine.filter(({saved})=>saysCorrected(item,String(saved.args.content)))))}}
}
/** Said beside an older answer that holds corrected words, so that nobody takes it for how the company answers this now. */
export const olderSays=(item:Correction,words?:string)=>`Do not answer like this any more. ${item.by==='owner'?'The owner':'A teammate'} corrected ${words?`“${lineOf(words)}”`:'this'} on ${day(item.at)}${item.says?`: ${item.says}`:item.note?`. The reason: ${item.note}`:'. sent_instead of that correction says what was sent.'}`
/** The mark for one older answer, or null. */
export function olderMark(list:readonly Correction[],text:string,at:number,ids:readonly string[],people:readonly string[]|null){
 for(const item of list){
  if(at>=item.at||(people?!countsFor(item,people):item.only))continue
  const words=saysCorrected(item,text)
  if(words||item.older.some(id=>ids.includes(id)))return {correction:item.id,says:olderSays(item,words)}
 }
 return null
}

interface Later {id:string;state:string;words?:string}
/** A reply that an agent scheduled before its words were corrected is not sent at its time, and the agent hears so before. */
const laterReplies=(env:Env,projectId:string,list:readonly Correction[],people:readonly string[],rows:readonly Later[])=>Promise.all(rows.map(async row=>{
 const at=row.state==='waiting'&&row.words?await env.DB.prepare('SELECT at FROM h2h_agent_operations WHERE id=? AND project_id=?').bind(row.id,projectId).first<number>('at'):null
 const found=at===null?null:await correctedIn(env,projectId,list.filter(item=>item.at>at),row.words!,people)
 return found?{...row,next:`It will not be sent: ${olderSays(found.item,found.words)} Take it back with happytohelp.conversations.unschedule and write it anew.`}:row
}))
interface Message {id:string;actor_role:string;content?:string|null;created_at:number}
/** What was corrected, inside the ticket, and a mark on each older answer of the company that says it. Connected applications do not get it. */
export async function withCorrections<T extends {ticket:object}>(env:Env,ctx:ToolContext,projectId:string,ticketId:string,read:T){
 if(ctx.clientId?.startsWith('edition:'))return read
 const contact=await env.DB.prepare('SELECT contact_id FROM conversations WHERE id=? AND project_id=?').bind(ticketId,projectId).first<string>('contact_id'),people=contact?[contact]:[]
 const {list,shown}=await correctionsFor(env,ctx,projectId,{people,ticket:ticketId})
 if(!shown)return read
 const messages=(read as {messages?:Message[]}).messages,later=(read.ticket as {scheduled_replies?:Later[]}).scheduled_replies
 return {...read,...(Array.isArray(messages)?{messages:messages.map(message=>{
  const mark=['contact','system'].includes(message.actor_role)||!message.content?null:olderMark(list,message.content,message.created_at,[message.id],people)
  return mark?{...message,corrected:mark}:message
 })}:{}),ticket:{...read.ticket,...(later?{scheduled_replies:await laterReplies(env,projectId,list,people,later)}:{}),owner_corrections:shown}}
}
