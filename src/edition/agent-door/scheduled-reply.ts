import type {Actor,Env} from '../../platform/env'
import {agentOperation,authorityAssertions,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {workflowNow} from '../../modules/workflows/clock'
import {SCHEDULED_REPLY} from '../../modules/workflows/schedule-agent'
import {scheduleStatements} from '../../modules/workflows/schedules-write'
import {invalidArgument} from './refusals'
import {replyReadersGuard,replyReadersParams,type ReplyReader} from './reply-audience'

const longest=366*24*3600000
export const instant=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/
/** What the agent's access was when it scheduled, so that the send can ask whether it still holds. Ids only. */
export interface ScheduledAccess {origin:string;consent?:string;clientId?:string;scopes:readonly string[];grant?:ToolContext['grant'];operationId:string;standing:string|null
 /** The kind of answer its agent named, and whether a person said yes to these words. */
 kind?:ScheduledPlan['kind']}

export const sendAtInput={send_at:{type:'string' as const,maxLength:40,examples:['2026-03-09T09:00:00+01:00'],
 description:'Leave it out to send now. With a date, a time and its UTC offset, at most 366 days ahead, the reply waits and goes out by itself at that time. It asks for a yes as it would now, and the yes covers these words at this time. If the yes comes after the time, the reply goes out at once. It is not sent if anybody writes on the ticket first, if the ticket is solved, closed or assigned to somebody else, or if you may no longer send it. One scheduled reply can wait on a ticket. It cannot carry media_ids, file_ids or follow_up. See what became of it under ticket.scheduled_replies in happytohelp.conversations.read, and take it back with happytohelp.conversations.unschedule.'}}
export const scheduledOutput={type:'object' as const,description:'Present instead of message when send_at was given and the reply now waits for its time.',properties:{
 id:{type:'string' as const},conversation_id:{type:'string' as const},send_at:{type:'string' as const},state:{type:'string' as const},note:{type:'string' as const},do_not_write:{type:'string' as const}},
 required:['id','conversation_id','send_at','state','note'],additionalProperties:false}

/** The time a reply is to go out, or null for now. Refuses a time nobody can have meant. `sent`: these words went out already. */
export async function sendTime(env:Env,args:Record<string,unknown>,ctx:ToolContext,sent:boolean){
 if(args.send_at===undefined)return null
 const text=String(args.send_at),at=instant.test(text)?Date.parse(text):NaN,now=workflowNow(env)
 if(!Number.isFinite(at)||at>now+longest)throw invalidArgument('send_at','a date and time with its UTC offset, at most 366 days ahead',sendAtInput.send_at.examples[0])
 if((args.media_ids as unknown[]|undefined)?.length||(args.file_ids as unknown[]|undefined)?.length)throw invalidArgument('send_at','only for a reply without media_ids and file_ids. Send a reply with files now, or schedule the words alone')
 if(args.follow_up)throw invalidArgument('send_at','only for a ticket that is not closed. Leave it out to open the follow-up ticket now')
 // A reviewed policy plans each send with its evidence as it is now. It has no plan for a later one.
 if(await env.DB.prepare('SELECT 1 FROM agent_door_effect_head WHERE id=1').first())throw new ToolRefusal('schedule_unavailable',undefined,{reason:'send_at: this company\'s reviewed policy decides each reply as it is sent, so none can be scheduled. Send the reply at its time instead'})
 // A call that already waits for a yes keeps its answer after its time has passed, and so does the yes itself.
 if(at<=now&&!sent&&!ctx.approvers.length&&!await asked(env,ctx))throw invalidArgument('send_at','a time in the future. Leave it out to send now',sendAtInput.send_at.examples[0])
 return at
}
const asked=async(env:Env,ctx:ToolContext)=>!!await env.DB.prepare(`SELECT 1 FROM agent_door_approvals WHERE json_extract(saved,'$.key')=? AND json_extract(saved,'$.principal.agent.id')=?`).bind(ctx.idempotencyKey,ctx.agent.id).first()

const zoneOf=async(env:Env,projectId:string)=>{
 const row=await env.DB.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(projectId).first<{settings_json:string}>()
 return String(JSON.parse(row?.settings_json??'{}').timezone??'UTC')
}
/** A time in the workspace's own zone, which it names. */
export async function inZone(env:Env,projectId:string,at:number){
 const timeZone=await zoneOf(env,projectId)
 return `${new Intl.DateTimeFormat('en-GB',{timeZone,weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(at)} (${timeZone})`
}
/** What the owner reads about the time. It says nothing of the present, because the same words are compared when he answers. */
export async function sendTimeItems(env:Env,projectId:string,at:number|null){
 if(at===null)return []
 return [`Goes out later: ${await inZone(env,projectId,at)}. If you say yes after that time, it goes out at once.`,'It is not sent if anybody writes on the ticket first, or if the ticket is solved, closed or assigned to somebody else.']
}

export interface WaitingReply {id:string;due_at:number;body:string;agent:number}
export const waitingReply=(env:Env,projectId:string,conversationId:string)=>env.DB.prepare(`SELECT s.id,s.due_at,s.body,EXISTS(SELECT 1 FROM h2h_agent_operations op WHERE op.id=s.id AND op.project_id=s.project_id) agent
 FROM workflow_schedules s WHERE s.project_id=? AND s.conversation_id=? AND s.kind='reply' AND s.state IN ('pending','sending') ORDER BY s.due_at,s.id LIMIT 1`).bind(projectId,conversationId).first<WaitingReply>()

const iso=(at:number)=>new Date(at).toISOString()
const scheduledView=(id:string,conversationId:string,at:number,note:string)=>({id,conversation_id:conversationId,send_at:iso(at),state:'waiting',note})
/** A second reply for later is not written beside one that waits: the first to go out would cancel the other. The same
 * words are answered as the reply that already waits, whatever key they come with. */
export async function requireNoneWaiting(env:Env,actor:Actor,conversationId:string,content:string){
 const waiting=await waitingReply(env,actor.projectId,conversationId)
 if(!waiting)return
 if(waiting.agent&&waiting.body===content)throw new ToolRefusal('reply_already_scheduled',undefined,{scheduled:scheduledView(waiting.id,conversationId,waiting.due_at,'These words already wait on this ticket for that time. Nothing was scheduled again. To change the time, take it back with happytohelp.conversations.unschedule and schedule it anew.'),operation:waiting.id})
 throw new ToolRefusal('scheduled_reply_waits',undefined,{reason:`Another reply already waits on this ticket for ${iso(waiting.due_at)}. ${waiting.agent?`Take it back first with happytohelp.conversations.unschedule and scheduled_id ${waiting.id}`:'A teammate scheduled it. Ask them, or send your reply now, which cancels theirs'}.`,scheduled_id:waiting.id})
}

export interface ScheduledPlan {
 conversation:{id:string;contact_id:string;mailbox_id:string|null;channel:string;subject:string}
 at:{revision:number;last_message_id:string|null};sendAt:number;content:string
 readers:ReplyReader[];recipientDigest:string;recipientIds:string[];subjectDigest:string;mailDigest:string;tells:string[];kind:{kind:unknown;kind_id:string;approved:boolean}|null
 /** The record of what the manager said about money, written only if the reply is really scheduled. */
 money(guard:{sql:string;params:unknown[]}):D1PreparedStatement[]
}
export async function scheduleReply(env:Env,actor:Actor,authority:NativeAgentAuthority,plan:ScheduledPlan){
 const {conversation,at,readers}=plan,{sql,params,ctx,operationId}=authority[nativeAgentAuthority]
 const ticket=await env.DB.prepare('SELECT id,revision,ticket_version,last_message_id,assigned_to,group_id,status_category FROM conversations WHERE id=? AND project_id=?').bind(conversation.id,actor.projectId).first<any>()
 if(!ticket)throw new ToolRefusal('not_found')
 if(ticket.revision!==at.revision||ticket.last_message_id!==at.last_message_id)throw new ToolRefusal('revision_conflict')
 if(ticket.status_category==='solved')throw new ToolRefusal('ticket_solved',undefined,{reason:'send_at: the ticket is solved, and a solved ticket holds no reply for later. Send the reply now, which opens the ticket again, or set another status first'})
 const audience=replyReadersGuard(readers),access:ScheduledAccess={origin:ctx.origin,consent:ctx.consent,clientId:ctx.clientId,scopes:ctx.scopes,grant:ctx.grant,operationId:ctx.operationId,standing:ctx.standing?.standing??null,...(plan.kind?{kind:plan.kind}:{})}
 const scheduled={sql:'EXISTS(SELECT 1 FROM workflow_schedules WHERE id=?)',params:[operationId]}
 const statements=await scheduleStatements(env,actor,ticket,{kind:'reply',due_at:plan.sendAt,timezone:await zoneOf(env,actor.projectId),body:plan.content,owner_id:actor.id,dependency_id:null},{id:operationId,now:workflowNow(env),
  guard:{sql:`${sql} AND EXISTS(SELECT 1 FROM conversations held WHERE held.id=? AND held.contact_id=? AND coalesce(held.requester_id,held.contact_id)=held.contact_id AND held.mailbox_id IS ? AND held.channel=? AND held.subject IS ?)
   AND ${audience.sql} AND NOT EXISTS(SELECT 1 FROM workflow_schedules other WHERE other.conversation_id=? AND other.kind='reply' AND other.state IN ('pending','sending'))`,
   params:[...params,conversation.id,conversation.contact_id,conversation.mailbox_id,conversation.channel,conversation.subject,...replyReadersParams(conversation.id,actor.projectId),audience.value,conversation.id]},
  receipt:[agentOperation(env,authority,SCHEDULED_REPLY,conversation.id,scheduled,
   {decision_id:ctx.operationId,notification_recipient_digest:plan.recipientDigest,notification_recipient_ids:plan.recipientIds,notification_subject_digest:plan.subjectDigest,...(plan.mailDigest?{notification_mail_digest:plan.mailDigest}:{}),
    readers:audience.value,mailbox_id:conversation.mailbox_id??'',tells:plan.tells,access:JSON.stringify(access)}),...plan.money(scheduled)]})
 const assertions=authorityAssertions(env,authority),results=await env.DB.batch(assertions.concat(statements))
 if(!results[assertions.length].meta.changes)throw new ToolRefusal('revision_conflict')
 return scheduledView(operationId,conversation.id,plan.sendAt,'Nothing has been sent yet. It goes out by itself at that time. Do not send it again. Read the ticket afterwards: ticket.scheduled_replies says whether it was sent and, if not, why.')
}
