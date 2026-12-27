import type {Env,Actor} from '../../platform/env'
import {ticketUrl} from '../../modules/api-integrations/ticket-link'
import {answeredThereToo} from '../../modules/move-in/other-desk'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {ToolRefusal,type AgentDoorOptions,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {createAgentDoor} from '../../vendor/agent-base/modules/agent-door/index.ts'
import {canReadApproval,type ApprovalMark,type ApprovalRecord,type SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {CallResult,Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {askReason,asksOwner,toolHold} from './ask-owner'
import {actorFor,redacted} from './read'
import {markedIsOver} from './marked-read'
import {keepUnused,UNKNOWN} from '../../vendor/agent-base/modules/agent-door/interrupted'
import {unproven} from '../../vendor/agent-base/modules/agent-door/person-proof'
import {readSettled} from './interrupted-yes'
import {runtime} from './reply-permission'
import {leftAlone,markedMeanwhile,noMoreMail} from './no-more-mail'
import {WITHDRAW_TOOL,WITHDRAWN,withdrawnNext} from './withdraw-reply'
import {whyNotSent as whyNotScheduled} from './scheduled-read'
import {mailChanged} from '../../modules/integrations/email-sender'
import {mailNow} from './mail-now'
import {alone,nextAfterMail,readOwnerAnswerMail} from './owner-answer-mail'
import {hasRunOut,runOutNext,runsOutAt} from './runs-out'
import {passedUnread,withTimePassed} from './runs-out-page'

/** Where a ticket stands: what a reply was written to, or what the owner was shown. */
export interface TicketState {revision:number;last_message_id:string|null}
/** `scheduled`: what became of the words, where his yes put them on the ticket for later. `mails`: the states of their mail. */
interface Marked extends ApprovalRecord {asked_at:string|null;scheduled?:string|null;mails?:string|null}
type Reader=Pick<ToolContext,'person'|'origin'>
type Answer='waiting'|'yes_scheduled'|'yes_sent'|'yes_not_sent'|'yes_unknown'|'no'|'no_answer'|'withdrawn'

export const askedOwnerSchema={type:'array',items:{type:'object'},description:'Present when a reply on this ticket was marked with ask_owner, or held because of money: what the owner was asked, newest first, and his answer. answer is waiting, yes_sent, yes_scheduled (he said yes to a reply with send_at, and ticket.scheduled_replies says how it stands), yes_not_sent (he said yes, but these words were not sent, or every mail with them failed), yes_unknown (he said yes, and not every copy is known to be accepted: mail.state says whether only some were, one is still pending or nobody knows), no, no_answer, or withdrawn (you took it back). owner_note is his reason for a no, when he gave one: for you, never for a customer. mail comes with a yes that was carried out: state for the whole, requester for the requester’s own copy, cc for the copies of everybody else, null when they cannot be told apart, and copies for all together. accepted means that the mail provider took a copy, not that anybody received it. next says what to do now. approval_id is what happytohelp.conversations.withdraw takes while it waits. This is the place to look for his answer.'}
const latest=5

/** May this caller read the request: the sponsor of the agent that asked, or somebody who decides it. */
export async function mayRead(env:Env,ctx:Reader,saved:SavedApproval){
 return canReadApproval(runtime(env,ctx.origin).rt,ctx.person,saved)
}
/** The marked replies of one ticket that this caller may read, newest first. An erased one names nobody and is left out. */
async function markedReplies(env:Env,ctx:Reader,ticketId:string){
 const rows=(await readSettled(env,ctx.origin,async()=>(await env.DB.prepare(`SELECT ask.*,(SELECT at FROM agent_door_audit WHERE id=json_extract(ask.saved,'$.decision_id')) asked_at,
  (SELECT json_object('state',state,'reason',reason) FROM workflow_schedules WHERE id=json_extract(ask.result,'$.result.scheduled.id')) scheduled,
  (SELECT group_concat(state) FROM email_deliveries WHERE id>='message:'||json_extract(ask.result,'$.result.message.id')||':notification' AND id<'message:'||json_extract(ask.result,'$.result.message.id')||':notification;') mails FROM agent_door_approvals ask
  WHERE json_extract(ask.saved,'$.tool')=? AND json_extract(ask.saved,'$.args.id')=? AND json_type(ask.saved,'$.args.ask_owner') IS NOT NULL
  AND json_extract(ask.saved,'$.tombstone') IS NULL ORDER BY ask.rowid DESC`).bind(REPLY_TOOL,ticketId).all<Marked>()).results))
  .map(row=>({row,saved:JSON.parse(row.saved) as SavedApproval,marks:JSON.parse(row.approvals) as ApprovalMark[],result:row.result?JSON.parse(row.result) as CallResult:null}))
 const readable=await Promise.all(rows.map(item=>mayRead(env,ctx,item.saved)))
 return Promise.all(rows.filter((_,index)=>readable[index]).map(async item=>({...item,why:await whyStopped(env,item)})))
}
const mailMoved='the name, the line about AI, the signature or the sender of this email had changed'
/** A cause that the recorded result does not name: somebody it goes to was marked before he answered, or the mail around the words changed. */
async function whyStopped(env:Env,{row,saved,marks,result}:{row:Marked;saved:SavedApproval;marks:ApprovalMark[];result:CallResult|null}){
 return row.state==='refused'&&result?.code==='approval_evidence_changed'?await markedMeanwhile(env,saved,Date.parse(marks.at(-1)?.at??''))??((await mailNow(env,saved).catch(()=>null))?.changed?mailMoved:undefined):undefined
}
type Asked=Awaited<ReturnType<typeof markedReplies>>[number]
/** Why the owner said no, in his own words, for whoever may read the request. Undefined when he gave no reason. */
export const ownerNote=(result:CallResult|null|undefined)=>typeof result?.fields?.owner_note==='string'?result.fields.owner_note:undefined
/** What an agent does with it. The reason often fits the next customer as well. */
export const notePrivate='owner_note says why, for you alone: keep to it, also for other customers it plainly fits, and never quote or mention it to a customer.'

function answerOf({row,saved,result}:Pick<Asked,'row'|'saved'|'result'>,now:number):Answer{
 if(row.state==='executed'){
  const state=row.scheduled&&JSON.parse(row.scheduled).state
  // The reply is in the ticket. When the provider refused every copy, its words reached nobody.
  if(!state&&leaves({row})==='never')return 'yes_not_sent'
  return !state&&row.mails?.includes('uncertain')?'yes_unknown':!state||state==='sent'?'yes_sent':state==='cancelled'?'yes_not_sent':'yes_scheduled'
 }
 if(result?.code===WITHDRAWN)return 'withdrawn'
 if(row.state==='refused')return result?.code===UNKNOWN?'yes_unknown':'yes_not_sent'
 if(row.state==='rejected')return 'no'
 return row.state==='expired'||row.state==='pending'&&now>=Date.parse(saved.expires_at)?'no_answer':'waiting'
}

/** Asked for every agent: `markedIsOver` judges only what a Business gave its agent. */
const closedSince=async(env:Env,{args}:SavedApproval)=>!args.follow_up&&!!await env.DB.prepare("SELECT 1 FROM conversations WHERE id=? AND status_category='closed'").bind(args.id).first()
/** The same for the manager. A request that a yes can no longer send, such as one on a closed ticket, has left the owner's Today
 * without an answer, so it does not hold the manager back from asking afresh. */
async function answerNow(env:Env,ctx:Pick<ToolContext,'origin'|'now'>,asked:Asked):Promise<Answer>{
 const answer=answerOf(asked,ctx.now())
 return answer==='waiting'&&asked.row.state==='pending'&&(await closedSince(env,asked.saved)||await markedIsOver(env,ctx.origin,asked.saved))?'no_answer':answer
}

const stopped:Readonly<Record<string,string>>={
 ticket_closed_followup_required:'the ticket was closed in the meantime',
 revision_conflict:'something new had arrived on the ticket',
 approval_evidence_changed:'who receives the reply, the email around the words, or something else he was shown, had changed',
 recipient_unavailable:'this customer cannot be written to now',
 reply_already_sent:'the customer already had these words',
 reply_unconfirmed:'the customer may already have these words',
 agents_paused:'agents were paused',
 consent_revoked:'the manager’s access was withdrawn',
 sponsor_unavailable:'the manager’s access was withdrawn',
 insufficient_scope:'the manager’s access was withdrawn',
}
/** Why a reply he said yes to was not sent. */
const whyNotSent=({row,result,why}:Pick<Asked,'row'|'result'|'why'>)=>row.scheduled?whyNotScheduled(JSON.parse(row.scheduled).reason):why??String(result?.fields?.detail??stopped[result?.code??'']??'the send was stopped').replace(/\.$/,'')
/** He said yes to a mail that is another one by now. He is asked again, with the same words. */
const anotherMail=({row,why}:Pick<Asked,'row'|'why'>)=>why===mailMoved||!!row.scheduled&&JSON.parse(row.scheduled).reason===mailChanged
/** What became of the mail with an approved reply: a refused one waits to be sent again, or ends without leaving. */
const leaves=({row:{mails}}:Pick<Asked,'row'>)=>mails?.includes('sending')?'waits':mails?.split(',').every(state=>state==='failed')?'never':'left'
/** Its words are in the ticket. A reply for later that was cancelled never got there, though his yes was carried out. */
const inTicket=({row}:Pick<Asked,'row'>)=>row.state==='executed'&&!row.scheduled
const becameOf=(asked:Asked)=>({left:'He said yes and the reply was sent.',waits:'He said yes and the reply is in the ticket. Its mail has not left yet: email_status of that message says how it stands.',never:'He said yes and the reply is in the ticket, but its mail did not leave: email_status of that message says why.'})[leaves(asked)]

const next:Readonly<Record<Exclude<Answer,'waiting'>,(asked:Asked)=>string>>&{waiting(asked:Asked|null):string}={
 waiting:asked=>asked&&hasRunOut(asked.saved.args,Date.now())?runOutNext(!!asked.saved.returned,WITHDRAW_TOOL):(asked?.saved.returned?'He said yes, but nothing was sent, so he is asked once more by itself.':'He has not answered yet.')+' Do not ask again. A new message from the customer does not cancel this, and neither does an ordinary reply that says you have asked. When he says yes, the reply is sent by itself. Look here again later. If it no longer fits, withdraw it with '+WITHDRAW_TOOL+' and its approval_id.',
 yes_scheduled:()=>'He said yes to this reply at its time. Do not send it again. ticket.scheduled_replies says how it stands. '+alone,
 yes_sent:asked=>becameOf(asked)+(leaves(asked)==='left'?' Nothing more is needed for it. ':' Do not send it again. ')+alone,
 yes_not_sent:asked=>{
  if(inTicket(asked))return `${becameOf(asked)} Read the ticket as it is now, and write to the customer again only if they still need it. ${alone}`
  const {code,fields}=asked.result??{},said=`He said yes, but these words were not sent: ${whyNotSent(asked)}. `
  if(code==='reply_already_sent')return said+'Nothing more is needed.'
  if(anotherMail(asked))return said+'If the reply still fits the ticket, ask him again with the same words and a new idempotency_key. He then sees the email as it is now.'
  // A refusal that names its own way on, such as a person who asked not to be written to.
  if(typeof fields?.next==='string')return `${said}${fields.next} Do not ask him the same again.`
  return `${said}Do not ask him the same again. Read the ticket as it is now. Unless that is already done, write one reply that fits it and gives no more than he agreed to, and leave ask_owner out. When its words decide about money, say so in money: he is asked about it again.${code==='ticket_closed_followup_required'?' Set follow_up, because the ticket is closed.':''} ${alone}`
 },
 yes_unknown:({row})=>row.state==='executed'?`He said yes and the reply is in the ticket, but nobody knows whether its mail was sent: the mail provider did not confirm it. Do not send it again. Tell him, so that he can look for it at the mail provider. ${alone}`:`He said yes, and HappyToHelp was interrupted while it sent this reply. It cannot tell whether the reply went out. Do not send it again. Read the ticket as it is now: if the reply is there, its email_status says how the mail stands. If it is not, ask him before you write to the customer about this. ${alone}`,
 no:()=>'He said no. Do not send these words, and do not ask the same again. If the customer does not know yet, answer them without it, in an ordinary reply. An answer that refuses money decides about money, so say that in money and he is asked about that one too. Set ask_owner again only for something different.',
 no_answer:asked=>(asked.saved.returned?'He said yes once, but nothing was sent. He did not answer again':'He did not answer')+', and the request has run out or its words can no longer be sent. Nothing was sent. If it still matters, read the ticket as it is now and ask again with a reply that fits it and a new idempotency_key.',
 withdrawn:()=>withdrawnNext,
}
const leaveAlone='This customer asked not to be written to and has written nothing since. Do not write to them, whatever he answered, and do not ask him about it again. Answer when they write again.'
/** What to do now. A customer who wants no more mail is left alone, whatever he answered. */
async function nextFor(env:Env,asked:Asked,answer:Answer){
 if(!await leftAlone(env,String(asked.saved.args.id)))return next[answer](asked)
 const before={waiting:'He has not answered yet.',yes_sent:becameOf(asked),yes_scheduled:'He said yes to this reply at its time.',yes_not_sent:inTicket(asked)?becameOf(asked):`He said yes, but these words were not sent: ${whyNotSent(asked)}.`,yes_unknown:'He said yes, and HappyToHelp cannot tell whether this reply went out.',no:'He said no.',no_answer:'He did not answer, and these words can no longer be sent.',withdrawn:'You withdrew it before he answered.'}[answer]
 return `${before} ${leaveAlone}${asked.row.state==='pending'?` Withdraw the question with ${WITHDRAW_TOOL} and its approval_id.`:''}`
}

/** Keep the ticket projection separate from the answer used to decide repeated calls. */
async function ticketAnswer(env:Env,ctx:ToolContext,actor:Actor,ticketId:string,item:Asked){
 if(item.row.state!=='executed'){
  const answer=await answerNow(env,ctx,item),note=answer==='no'?ownerNote(item.result):undefined
  return {answer,...(note?{owner_note:note}:{}),next:await nextFor(env,item,answer)+(note?' '+notePrivate:'')}
 }
 const said=await readOwnerAnswerMail(env,actor,ticketId,item.saved,item.result?.result),{answer,mail}=said
 // A cancellation reason can include advice to compose a new reply.
 if(await leftAlone(env,ticketId))return {answer,mail,next:said.detail+' '+leaveAlone}
 const since=answer==='yes_sent'&&await wroteBefore(env,item)?' The customer wrote after you asked and before it went out. Check that their message is answered too.':''
 return {answer,mail,next:nextAfterMail(said)+since}
}

/** What the owner was asked about this ticket and what he said, inside the ticket. Connected applications do not get it. */
export async function withOwnerAnswers<T extends {ticket:object}>(env:Env,ctx:ToolContext,ticketId:string,read:T){
 if(ctx.clientId?.startsWith('edition:'))return read
 const asked=(await markedReplies(env,ctx,ticketId)).slice(0,latest)
 if(!asked.length)return read
 const actor=await actorFor(env,ctx),entries=await Promise.all(asked.map(async item=>{
  const {args}=item.saved
  return {approval_id:item.row.id,asked_at:item.row.asked_at,reason:askReason(args),words:args.content,...(runsOutAt(args)===null?{}:{runs_out_at:new Date(runsOutAt(args)!).toISOString()}),...(item.marks.length?{answered_at:item.marks.at(-1)!.at}:{}),
   ...await ticketAnswer(env,ctx,actor,ticketId,item)}
 }))
 return {...read,ticket:{...read.ticket,asked_owner:redacted(entries)}}
}
/** Message `m` came after ?1, the last message the reply was written to (at revision ?2). A late answer from the mailbox
 * comes after it too and stands before it, which moves ?1 up. */
const cameSince='(m.revision>coalesce((SELECT last.revision FROM messages last WHERE last.id=?1 AND last.conversation_id=m.conversation_id),?2) OR m.rowid>(SELECT last.rowid FROM messages last WHERE last.id=?1))'
/** Whether a customer wrote between the request and the reply it sent, and nobody has written since. */
async function wroteBefore(env:Env,{saved,result}:Asked){
 const sent=(result?.result as {message?:{id:string}}|undefined)?.message
 return !!sent&&!!await env.DB.prepare(`SELECT 1 FROM messages sent JOIN conversations c ON c.id=sent.conversation_id AND c.last_message_id=sent.id
  JOIN messages m ON m.conversation_id=c.id AND m.actor_role='contact' AND ${cameSince} AND m.revision<sent.revision WHERE sent.id=?3 AND c.id=?4 LIMIT 1`)
  .bind(saved.args.last_message_id??null,saved.args.revision,sent.id,saved.args.id).first()
}

/** A marked call made again is answered from what the owner was already asked, before the ticket is compared: his answer does
 * not depend on what the customer wrote since. True when this very call still waits for him. */
export async function askedBefore(env:Env,args:Record<string,unknown>,ctx:Reader&Pick<ToolContext,'agent'|'idempotencyKey'|'now'|'consent'>){
 if(!asksOwner(REPLY_TOOL,args))return false
 const all=await markedReplies(env,ctx,String(args.id)),same=(item:Asked)=>item.saved.args.content===args.content&&JSON.stringify(item.saved.args.media_ids??[])===JSON.stringify(args.media_ids??[])&&JSON.stringify(item.saved.args.file_ids??[])===JSON.stringify(args.file_ids??[])
 const own=all.find(item=>item.saved.key===ctx.idempotencyKey&&item.saved.principal.agent.id===ctx.agent.id),found=own??all.find(same)
 const answer=found&&await answerNow(env,ctx,found)
 // A reply that is in the ticket is judged by what became of its mail (repeated-reply.ts), not by his answer.
 if(!answer||answer==='yes_sent'||answer==='yes_scheduled'||answer==='yes_not_sent'&&inTicket(found)||['no_answer','withdrawn'].includes(answer)&&!own)return false
 // HappyToHelp held the words, so there is no way to send them but a new yes.
 if(answer==='yes_not_sent'&&!own&&(toolHold(args)||anotherMail(found)))return false
 if(answer==='waiting'&&own)return true
 throw answered(answer,await nextFor(env,found,answer),answer==='no'?ownerNote(found.result):undefined)
}
const codes:Readonly<Record<Exclude<Answer,'yes_sent'|'yes_scheduled'>,string>>={waiting:'already_asked',no:'approval_rejected',yes_not_sent:'owner_said_yes',yes_unknown:'owner_said_yes',no_answer:'approval_expired',withdrawn:WITHDRAWN}
function answered(answer:Exclude<Answer,'yes_sent'|'yes_scheduled'>,next:string,note?:string){
 return new ToolRefusal(codes[answer],undefined,{answer,reason:answer==='waiting'?'The owner was already asked about these words on this ticket.':'The owner was asked about this reply before.',next,...(note?{owner_note:note}:{})})
}
/** The repeat of a call that still waits says so, whatever has happened to the ticket in the meantime. */
export async function stillWaits<T>(plan:()=>Promise<T>){
 try{return await plan()}catch(error){
  if(error instanceof ToolRefusal)throw new ToolRefusal(codes.waiting,undefined,{answer:'waiting',reason:'The owner was already asked about this reply.',next:next.waiting(null)})
  throw error
 }
}

const said=(state:TicketState)=>`${state.revision}.${state.last_message_id??''}`
const shownMessages=30,shownLength=4000
/** What has been said on the ticket since the reply was written, for the person who answers. `seen` names exactly this state. */
async function ticketSince(env:Env,request:Request,args:SavedApproval['args'],whole=false){
 const ticket=await env.DB.prepare('SELECT id,project_id,revision,last_message_id,status_category,ticket_version,mailbox_id,subject,channel,contact_id FROM conversations WHERE id=?').bind(args.id).first<TicketState&{id:string;project_id:string;status_category:string;ticket_version:number;mailbox_id:string|null;subject:string;channel:string;contact_id:string}>()
 if(!ticket)return null
 const rows=(await env.DB.prepare(`SELECT m.content,m.created_at,m.erased_at,CASE WHEN m.actor_role='contact' THEN 'Customer' WHEN EXISTS(SELECT 1 FROM message_authorship a
   WHERE a.message_id=m.id AND a.project_id=m.project_id AND a.source_kind='business-agent') THEN 'Your manager' WHEN m.actor_role IN ('ai','system') THEN 'Automatic reply' ELSE 'Your team' END who,
  (SELECT group_concat(filename,', ') FROM media WHERE message_id=m.id) files
  FROM messages m WHERE m.project_id=?3 AND m.conversation_id=?4 AND ${cameSince} AND m.revision<=?5 ORDER BY m.revision DESC LIMIT ?6`)
  .bind(args.last_message_id??null,args.revision,ticket.project_id,ticket.id,ticket.revision,shownMessages+1).all<{content:string|null;created_at:number;erased_at:number|null;who:string;files:string|null}>()).results
 const messages=rows.slice(0,shownMessages).reverse().map(row=>{
  const text=row.erased_at?'(erased)':row.content??''
  return {from:row.who,at:new Date(row.created_at).toISOString(),text:!whole&&text.length>shownLength?text.slice(0,shownLength)+'… (the rest is on the ticket)':text,...(row.files&&!row.erased_at?{files:row.files}:{})}
 })
 return {ticket,messages,more:rows.length>shownMessages,closed:ticket.status_category==='closed'&&!args.follow_up,
  moved:ticket.revision!==args.revision||ticket.last_message_id!==args.last_message_id,wrote:rows.some(row=>row.who==='Customer'),seen:said(ticket),url:ticketUrl(env,request.url,ticket.project_id,ticket.id)}
}
async function waitingReply(env:Env,id:string){
 const row=await env.DB.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(id).first<Marked>()
 if(!row)return null
 const saved=JSON.parse(row.saved) as SavedApproval&{tombstone?:object}
 if(saved.tombstone||saved.tool!==REPLY_TOOL)return null
 const item={row,saved,marks:JSON.parse(row.approvals) as ApprovalMark[],result:row.result?JSON.parse(row.result) as CallResult:null}
 return {...item,why:await whyStopped(env,item),marked:asksOwner(saved.tool,saved.args)}
}

/** His yes counts for the ticket as his page showed it. The state he saw comes back with it, and the reply is then sent only
 * onto that state. Where the ticket has moved on, or the time for the words passed while his page was open, nothing is used up and he is
 * shown the request again. `carried`: he answered in his Business, whose list of requests has no way to say what it showed him. */
export async function yesToShown(env:Env,options:AgentDoorOptions,request:Request,id:string,carried=false):Promise<Response|TicketState|undefined>{
 const late=carried?null:await passedUnread(env,request,id)
 if(late)return shownAgain(env,options,request,late,'The time for this has passed. Your answer was not used. Read time_passed, then answer with its passed value.')
 const asked=await waitingReply(env,id)
 if(!asked?.marked||asked.row.state!=='pending')return
 const since=await ticketSince(env,request,asked.saved.args)
 if(!since)return
 const body=await (request.clone() as Request).json().catch(()=>null) as {seen?:unknown}|null
 const seen=new URL(request.url).searchParams.get('seen')??body?.seen
 if(seen===since.seen||seen===undefined&&!since.moved)return {revision:since.ticket.revision,last_message_id:since.ticket.last_message_id}
 return shownAgain(env,options,request,asked.row,'Something new is on the ticket. Your answer was not used. Read ticket_since, then answer with its seen value.')
}
/** Nothing is used up, and the answer holds the request as it is now. */
async function shownAgain(env:Env,options:AgentDoorOptions,request:Request,row:ApprovalRecord,reason:string):Promise<Response|undefined>{
 const url=new URL(request.url),headers=new Headers(request.headers)
 for(const name of ['content-length','content-type'])headers.delete(name)
 // The shared door decides who may read the request. Whoever may not gets its own answer to the yes.
 const read=()=>createAgentDoor(options).handle(new Request(url.origin+url.pathname.replace(/\/approve$/,''),{headers}))
 let current=await read()
 if(!current?.ok)return
 // His yes did nothing, and the request says so from here on, also to his Business.
 const rt={options:options as Runtime['options'],tools:[],now:options.now??Date.now} satisfies Runtime
 if(request.headers.get('origin')===options.origin&&!await unproven(rt,request)&&await keepUnused(rt,row,'approval_effect_changed')&&!(current=await read())?.ok)return
 const {approval}=await (await withTimePassed(env,row.id,await withTicketSince(env,request,row.id,current))).json() as {approval:object}
 return Response.json({code:'approval_effect_changed',reason,approval},{status:409,headers:{'cache-control':'no-store'}})
}

const entities:Record<string,string>={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>entities[c]!)
const lines=(value:string)=>escape(value).replace(/\r?\n/g,'<br>')
const exactly='Approve sends the reply above exactly as it is written. Decline it if it no longer fits.'
const closedNow='The ticket has been closed since. Approve cannot send these words there. Your yes is kept, and your manager is told, so that it can write a reply that fits.'
/** What he has to know before he answers: `first` at the top of the request, `note` right above the buttons. */
async function beforeHeAnswers(env:Env,{saved,marked}:{saved:SavedApproval;marked:boolean},since:NonNullable<Awaited<ReturnType<typeof ticketSince>>>){
 const unwanted=await noMoreMail(env,saved)
 if(unwanted&&!unwanted.sends)return {first:`${unwanted.who} has asked for no more mail. Approve cannot send this reply.`,
  note:`Approve sends nothing.${marked&&await leftAlone(env,String(saved.args.id))?' Your manager is told not to write to them.':''}`}
 const there=await answeredThereToo(env,String(saved.args.id))
 const wrote=since.wrote?'The customer has written again since this reply was written. ':'',over=marked?'':'Something new is on the ticket, so Approve can no longer send this reply. If an answer is still needed, your manager writes a new one.'
 return {first:[unwanted?`${unwanted.who} has asked for no more mail. Approve still sends this reply. Say yes only if it answers something they wrote.`:wrote&&wrote+(marked?'Read it below before you answer.':'Approve can no longer send it.'),there].filter(Boolean).join(' '),
  note:since.closed?marked?closedNow:'The ticket has been closed since. Approve cannot send this reply there.':since.moved?over||exactly:''}
}
/** The inline decision needs the same warnings as the local page. Never approve across an omitted change. */
export async function reviewedTicket(env:Env,origin:string,saved:SavedApproval){
 const since=await ticketSince(env,new Request(origin),saved.args,true),marked=asksOwner(saved.tool,saved.args)
 if(!since||since.more||since.closed||since.moved&&!marked)return null
 const {first,note}=await beforeHeAnswers(env,{saved,marked},since)
 const notices=[first,...since.messages.map(m=>`${m.from} · ${m.at}\n${m.text}${m.files?'\nAttached: '+m.files:''}`),note].filter(Boolean)
 return {ticket:since.ticket,notices}
}
/** How it ended without being sent, for him. */
async function endedWords(env:Env,asked:NonNullable<Awaited<ReturnType<typeof waitingReply>>>,answer:Answer){
 if(answer==='withdrawn')return 'Your manager withdrew this before you answered. Nothing was sent, and there is nothing left for you to do.'
 if(answer!=='yes_not_sent')return null
 if(!asked.marked)return `These words were not sent: ${whyNotSent(asked)}.`
 return `Your yes is kept. These words were not sent: ${whyNotSent(asked)}. ${await leftAlone(env,String(asked.saved.args.id))?'Your manager is told not to write to them.':'The ticket tells your manager that you said yes, so it does not ask you this again.'}`
}
/** Adds to a reply that waits for him, as page or JSON, what the ticket says since and what a yes can still do, and after a yes that
 * sent nothing, why. */
export async function withTicketSince(env:Env,request:Request,id:string,response:Response){
 const asked=response.ok?await waitingReply(env,id):null
 if(!asked)return response
 const html=response.headers.get('content-type')?.startsWith('text/html'),answer=answerOf(asked,Date.now())
 const kept=await endedWords(env,asked,answer)
 const since=answer==='waiting'?await ticketSince(env,request,asked.saved.args):null
 if(!kept&&!since)return response
 const {first,note}=since?await beforeHeAnswers(env,asked,since):{first:'',note:''}
 if(!html){
  const body=await response.json() as {approval?:object}
  if(body.approval)Object.assign(body.approval,kept?{[asked.marked&&answer==='yes_not_sent'?'yes_kept':'not_sent']:kept}
   :{ticket_since:{...(asked.marked?{seen:since!.seen}:{}),messages:since!.messages,more:since!.more,url:since!.url,...(first?{first}:{}),...(note?{note}:{})}})
  return Response.json(body,response)
 }
 const page=await response.text()
 if(kept)return new Response((answer==='withdrawn'?page.replace('<strong>Expired</strong>','<strong>Withdrawn</strong>'):page).replace('<details><summary>Details',()=>`<p data-yes-kept>${escape(kept)}</p><details><summary>Details`),response)
 const {messages,more,url,moved,closed,seen}=since!
 const said=messages.length?`<h2>Said on the ticket since this was written</h2>
  <ul class="items">${messages.map(message=>`<li><strong>${message.from}</strong> · <time datetime="${message.at}">${message.at}</time><div${message.from==='Customer'?' class="notice"':''}>${lines(message.text)}${message.files?`<br>Attached: ${escape(message.files)}`:''}</div></li>`).join('')}</ul>`:'<p>The ticket has changed since this was written. Nothing new was said.</p>'
 const section=moved||closed||note?`<div class="field" data-ticket-since="${messages.length}">${moved||closed?`${said}
  <p><a href="${escape(url)}">${more?'Open the ticket for the earlier messages':'Open the ticket'}</a></p>`:''}${note?`<p data-ticket-note><strong>${note}</strong></p>`:''}</div>`:''
 const head=first?page.replace('<div data-approval-summary',()=>`<p class="notice" data-before-answer><strong>${first}</strong></p><div data-approval-summary`):page
 return new Response(shown(head,section,asked.marked?`/agents/api/approvals/${encodeURIComponent(id)}/approve`:null,seen),response)
}
/** The shared page with what was said since, and a yes that names it. The page is not ours: where either place to change is
 * missing it stays as it was, and a yes to a ticket that has moved on is then refused. Without `action` the yes stays as it is: an
 * ordinary reply counts only for the ticket it was written to. */
function shown(page:string,section:string,action:string|null,seen:string){
 const actions='<div class="actions">',form=`action="${action}"`
 if(!page.includes(actions)||action&&!page.includes(form))return page
 if(!action)return page.replace(actions,()=>section+actions)
 return page.replace(actions,()=>section+actions).replace(form,()=>`action="${action}?seen=${encodeURIComponent(seen)}"`)
  // The shared page knows one reason to show a request again. Here the ticket is the other.
  .replace('The company policy changed while this page was open, and your yes would now do something else.','The ticket or the company policy changed while this page was open.')
}
