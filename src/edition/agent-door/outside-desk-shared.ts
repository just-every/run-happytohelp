import {checkOf,statusReport} from '../../modules/outside-desk/answer-status'
import type {Actor,Env} from '../../platform/env'
import type {MemberAccess} from '../../modules/access/gate'
import {DeskError,type DeskThread,type OutsideDesk} from '../../modules/outside-desk/contract'
import {deskAndTicket,openDesk,vendorName,type DeskRow,type RuleRow,type TicketRow,type WriteRow} from '../../modules/outside-desk/store'
import {noteNamed} from '../../modules/outside-desk/look'
import {evidence,sameRules,type Evidence} from '../../modules/outside-desk/revision'
import {anyAnswer,wasNote,wasOpen} from '../../modules/outside-desk/shown'
import {askedIn,isQuestion,referenceOf} from '../../modules/outside-desk/own-notes'
import {quoted} from '../../modules/outside-desk/words'
import {stillFits} from '../../modules/outside-desk/write'
import {ToolRefusal,type JsonSchema,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {isOwnKeyAgent} from '../../vendor/agent-base/modules/agent-door/own-keys'
import {targetId} from './input'
import {DRAFT,EARLIER,LIST,READ} from './outside-desk-names'
import {accessFor} from './read'
import {invalidArgument} from './refusals'

export const clauses=['CONVERSATION-001','ACCESS-001']
export const object=(properties:Record<string,JsonSchema>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
export const outsideId={...targetId,description:`The ticket in the other desk, as id in a row of ${LIST}. Not the number people see there: ${READ} takes that and gives this id.`}
export const baseInput={type:'string',minLength:1,maxLength:100,description:`last_message_id from ${READ}, read just before. The final check refuses a changed public message. A reply can still arrive while writing.`}
export const revisionInput={type:'string',minLength:1,maxLength:100,description:`revision from the same ${READ}. It also covers the ticket status, private notes, who can receive this reply and the owner’s rules. If the final check sees a change, read the ticket again.`}
export const wordsInput=(description:string)=>({type:'string',minLength:1,maxLength:20000,description})
export const restsOnInput={type:'object',description:'Where these words come from. A teammate checks them by it before sending them, so one source that has nothing to do with them costs the trust in all. Name a source only when a sentence of content says what it says because of it. The customer never sees it. Leave both lists empty when there is none: that is said too.',
 properties:{answers:{type:'array',items:{type:'string',maxLength:20},maxItems:5,uniqueItems:true,description:`Ticket numbers from ${EARLIER}, asked for this ticket. Not one that you read and did not use.`},
  rules:{type:'array',maxItems:5,uniqueItems:true,description:`Rules from ${READ} that a sentence of content repeats or applies. Leave out one you only kept to, such as what never to promise, and one about another matter.`,
   items:object({id:targetId,part:{type:'string',minLength:3,maxLength:300,description:'The words of that rule which the sentence uses, copied from it, and as few of them as say it: the note shows them all. The rest is not shown, since one rule can speak of several things.'}})}},required:['answers','rules'],additionalProperties:false}

const failures:Record<DeskError['code'],string>={desk_unreachable:'The other desk did not answer. Nothing was changed. Try again in a few minutes.',
 desk_reconnect:'The other desk no longer accepts the connection. Ask the owner to connect it again on the page Your help desk.',
 desk_busy:'The other desk is busy. Wait at least retry_after seconds if given.',desk_refused:'The other desk refused this to the person who connected it, and nothing was written. They may no longer see this ticket there, or their role may not do this. Trying again does not help: a person answers it there, or the owner connects the desk with the key of somebody who may.',
 desk_too_long:'This ticket has more than 300 messages, more than can be read from the other desk at once. A person has to answer it there.'}
/** What the desk's own failure means for the agent. */
export async function asking<T>(ask:()=>Promise<T>){
 try{return await ask()}catch(error){
  if(error instanceof DeskError)throw new ToolRefusal(error.code,undefined,{reason:failures[error.code],...(error.retryAfter?{retry_after:error.retryAfter}:{})})
  throw error
 }
}
/** The owner let this agent in: he consented for his Business, or gave it a key of his own that opens this desk. A key from before
 * keys opened it holds no scope for it. An application connected by a workspace key has neither. */
const letIn=(ctx:ToolContext)=>(Boolean(ctx.consent)||isOwnKeyAgent(ctx.agent.id)&&ctx.scopes.includes(READ))&&!ctx.clientId?.startsWith('edition:')
/** What `deskActor` asks, for a read that leaves the other desk out instead of refusing. */
export const maySeeDesk=(ctx:ToolContext,access:MemberAccess)=>letIn(ctx)&&access.permissions.has('conversations.reply')&&!access.ticketScope
export async function deskActor(env:Env,ctx:ToolContext):Promise<Actor>{
 if(!letIn(ctx))throw new ToolRefusal('insufficient_scope')
 const {actor,access}=await accessFor(env,ctx,'conversations.reply')
 // The other desk has no groups that HappyToHelp knows, so a teammate limited to some tickets here gets none there.
 if(access.ticketScope)throw new ToolRefusal('not_found',undefined,{reason:'Whoever connected this agent may read only some tickets. The other desk is for people who may read all.'})
 return actor
}
function connected(row:DeskRow|undefined):DeskRow{
 if(!row)throw new ToolRefusal('no_desk_connected',undefined,{reason:'No other desk is connected. The owner connects Zendesk or Freshdesk on the page Your help desk.'})
 return row
}
export interface Opened {actor:Actor;row:DeskRow;ticket:TicketRow;rules:RuleRow[]}
/** One stage of one call reads the same ticket once. The door gives every later stage, and the run itself, a context of its
 * own, so what was read before the decision is never what the write rests on. */
export function oncePerStage<T>(read:(env:Env,ctx:ToolContext,id:string)=>Promise<T>){
 const stages=new WeakMap<ToolContext,Map<string,Promise<T>>>()
 return (env:Env,ctx:ToolContext,id:unknown)=>{
  const key=String(id),stage=stages.get(ctx)??new Map<string,Promise<T>>();stages.set(ctx,stage)
  if(!stage.has(key))stage.set(key,read(env,ctx,key))
  return stage.get(key)!
 }
}
export const openTicket=oncePerStage<Opened>(async(env,ctx,id)=>{
 const actor=await deskActor(env,ctx),{desk,ticket,rules}=await deskAndTicket(env,actor.projectId,'id',id),row=connected(desk)
 if(!ticket||ticket.state==='erased')throw new ToolRefusal('not_found',undefined,{reason:`id: no ticket of the other desk is kept under this id. Take it from ${LIST}. A ticket nobody waits on is forgotten after a week`})
 return {actor,row,ticket,rules}
})
/** The ticket and the rules as they stand now, which is what a write rests on. */
export interface Current extends Evidence {thread:DeskThread}
const absent=(reason:string)=>new ToolRefusal('not_found',undefined,{reason})
/** A ticket by the number people see there. One that no look has listed yet is asked for at once, in one reading, and noted here, so
 * that the other tools take it too. Finished Freshdesk tickets can be read for a follow-up. An erased ticket is always left alone. */
export async function openNumber(env:Env,ctx:ToolContext,number:string):Promise<{row:DeskRow;ticket:TicketRow;now:Current}>{
 const actor=await deskActor(env,ctx),{desk:found,ticket:known}=await deskAndTicket(env,actor.projectId,'number',number),row=connected(found)
 if(known?.state==='erased')throw absent(`Ticket #${number} belongs to somebody who was erased in HappyToHelp, so it is not read here again. A person answers it in the other desk.`)
 const desk=await connectedDesk(env,row)
 if(known)return {row,ticket:known,now:await threadThere(env,desk,known)}
 const thread=await desk.read(number)
 if(!thread)throw absent(`The other desk has no ticket #${number} that the connected account can see. Ask whoever named it for the number again.`)
 if(thread.ticket.status==='finished'&&(row.vendor!=='freshdesk'||!['4','5'].includes(thread.ticket.status_code??'')))throw absent(`Ticket #${number} is finished in the other desk, so nobody waits there and it is not opened here. ${EARLIER} finds what the company answered there.`)
 const ticket=await noteNamed(env,row,thread)
 if(!ticket)throw absent(`Ticket #${number} can no longer be read here: the desk was disconnected or the person was erased in the meantime.`)
 return {row,ticket,now:await threadThere(env,desk,ticket,thread)}
}
/** `given`: the ticket as it was read a moment ago in this same call. */
export async function threadThere(env:Env,desk:OutsideDesk,ticket:TicketRow,given?:DeskThread):Promise<Current>{
 const thread=given??await desk.read(ticket.number)
 if(!thread)throw absent(`Ticket #${ticket.number} is no longer in the other desk.`)
 return {thread,...await evidence(env,ticket,thread,!desk.conditional)}
}
/** The same, or a refusal when anything the agent read before it wrote these words is no longer so. */
export async function threadNow(env:Env,desk:OutsideDesk,ticket:TicketRow,args:Record<string,unknown>,answer=false):Promise<Current>{
 return checkedThread(await threadThere(env,desk,ticket),args,answer&&!desk.conditional)
}
/** A numbered read checks each proposal against the very thread it is
 * returning. A write always obtains a new reading via threadNow. */
export function checkedThread(now:Current,{last_message_id:base,revision,then}:Record<string,unknown>,mayFollowUp:boolean):Current{
 const finished=mayFollowUp&&then==='unchanged'&&now.revision===revision&&['4','5'].includes(now.thread.ticket.status_code??'')
 if(!stillFits(now.thread,String(base),finished))throw moved(now.thread.ticket.status==='finished'?'finished':'public')
 requireRules(now.rules,revision)
 // Older requests have no requester evidence. They keep their original checks and cannot use a new money permission.
 if(now.revision!==revision){
  const previous=now.revision.split('.').slice(0,3).join('.'),older=previous.slice(0,previous.lastIndexOf('.'))
  // Only a stored approval or draft from before status choices may use
  // the older evidence. It can never cross into a finished ticket.
  if(!then&&!finished&&revision===previous)return now
  if(!then&&!finished&&revision===older){
   const thread={...now.thread}
   delete thread.directRequester
   return {...now,thread}
  }
  throw moved(String(revision).startsWith(previous+'.')?'status':String(revision).startsWith(older+'.')?'recipient':'private')
 }
 return now
}
const changes={status:'The ticket status changed since you read it.',finished:'The ticket was finished in the other desk in the meantime.',public:'Somebody wrote on this ticket in the other desk since you read it: the customer, or a teammate who answered.',
 recipient:'The requester or recipient information changed since you read the ticket.',private:'A private note on this ticket is new or was changed since you read it.',rules:'The owner’s rules changed since you read the ticket.',unread:'These words came without the revision of the ticket, so nobody can tell whether a private note or a rule changed since.',
 any:'Somebody wrote on this ticket in the other desk since you read it, in public or in a private note, or the owner’s rules changed.'}
export const moved=(what:keyof typeof changes)=>new ToolRefusal('revision_conflict',undefined,{reason:changes[what]+' Nothing was written.',
 next:`Reopen the ticket by number with ${READ} and check the private notes and rules. For ordinary work stop unless waiting. On a finished Freshdesk ticket only propose a separate owner-approved follow-up for news owed or requested. Decide afresh with a new idempotency_key.`})
/** Asked without the desk, so before anybody is asked for a yes. A request from before there was a revision has none. */
export function requireRules(rules:readonly RuleRow[],revision:unknown){
 if(revision===undefined)throw moved('unread')
 if(!sameRules(revision,rules))throw moved('rules')
}
export const connectedDesk=(env:Env,row:DeskRow)=>asking(()=>openDesk(env,row))

/** What a finished or unfinished write means for the agent. A write the desk did not take is a refusal. */
export function written(row:Pick<WriteRow,'id'|'state'|'kind'|'rests_on'|'content'|'created_at'|'remote_id'>,ticket:Pick<TicketRow,'id'|'number'|'url'>,vendor:DeskRow['vendor']){
 const desk=vendorName[vendor]
 if(row.state==='changed')throw moved('any')
 if(row.state==='refused')throw new ToolRefusal('desk_refused',undefined,{reason:row.kind==='answer'?
  `${desk} refused the reply. Nothing was sent. Check required fields, status rules, the author and permissions in the desk before deciding afresh. Do not retry these words automatically.`:failures.desk_refused})
 if(row.state==='failed')throw new ToolRefusal('desk_unreachable',undefined,{reason:row.kind==='note'
  ?`${desk} did not take the note. Reopen #${ticket.number} by number with ${READ}. Stop unless the read says waiting. Only then decide afresh with a new idempotency_key.`
  :`The reply could not proceed. Check #${ticket.number} in ${desk} before deciding what remains. Do not repeat it automatically.`})
 const done=row.state==='done',status=checkOf(row),reference=referenceOf(row),until=reference?`a teammate answers in a new private note starting with ${reference}: or replies in public`:'a teammate writes there'
 return {id:ticket.id,number:ticket.number,url:ticket.url,state:done?'written':'unconfirmed',...(done&&status?{status}:{}),
  next:done?row.kind==='note'?isQuestion(row)?`Your question is on the ticket as a private note of its own. It stands until ${until} or you take it back with takes_back. ${READ} shows what became of it. Reopen #${ticket.number} by number. Stop unless the read says waiting. Only draft if the customer still waits and there is no draft yet.`
   :`Private note ${row.remote_id} was posted. Reopen #${ticket.number} with ${READ} and check the latest public messages. Someone may have answered while the note was on its way. Stop unless the read says waiting. A person checks and sends any reply. Wording alone cannot prove use.${askedIn(row)?` Its question stands until ${until} or you take it back with takes_back. ${READ} shows what became of it.`:''}`:`${desk} recorded the public reply. ${status?statusReport(vendor,status):'Check the current status there.'}`
   :`${desk} has not confirmed whether it recorded this ${row.kind==='note'?'private note':'public reply'}. Do not repeat it. Check the ticket in ${desk}. HappyToHelp checks again before another write.`}
}
const receipt=object({id:targetId,number:{type:'string'},url:{type:'string'},state:{enum:['written','unconfirmed']},next:{type:'string'}})
export const writtenOutput={...receipt,properties:{...receipt.properties,status:object({requested:{type:'string'},observed:{type:'string'},reason:{type:'string'}})}}

/** An answer that waited for the owner before a rule was named by its words holds the ids alone, and he was shown the whole rule. */
interface RestsOn {answers:string[];rules:(string|{id:string;part:string})[]}
export interface Named {answers:string[];rules:{id:string;part:string}[]}
/** Only what the agent was really shown for this ticket can be named. */
export function namedGrounds({ticket,rules:kept}:Opened,given:unknown):Named{
 const {answers,rules}=given as RestsOn,shown=JSON.parse(ticket.earlier_json) as string[],named=answers.map(number=>number.replace(/^#/,''))
 if(named.some(number=>/\D/.test(number)||!shown.includes(number)))throw invalidArgument('rests_on.answers',`numbers of earlier answers that ${EARLIER} gave for this ticket. Ask it first, or leave the list empty`,[])
 return {answers:named,rules:rules.map((given,index)=>{
  const {id,part}=typeof given==='string'?{id:given,part:null}:given,rule=kept.find(rule=>rule.id===id)
  if(!rule)throw invalidArgument(`rests_on.rules[${index}].id`,`id of a rule as ${READ} gives it now. Leave the rule out when there is none`)
  const shown=part===null?rule.content:quoted(rule.content,part)
  if(!shown)throw invalidArgument(`rests_on.rules[${index}].part`,`words that stand in this rule, copied from it. It says: “${rule.content}” If no sentence of yours comes from it, leave the rule out`)
  return {id,part:shown}
 })}
}
/** For the owner only: on the page where he says yes. It is part of what he says yes to, so other words here would end every yes that is still
 * asked for. A private note says it shorter, in outside-desk-note.ts. Only our own words, ticket numbers and the words of his rules that
 * were used: a subject there is somebody else's text and could pass for a rule. Naming none is not the
 * same as finding none: the words may still speak of one, so the line says which of the two it is. */
export const groundsLine=({answers,rules}:Named,{earlier_json}:Pick<TicketRow,'earlier_json'>)=>answers.length||rules.length
 ?'Rests on '+[...answers.map(answer=>`the ${wasNote(earlier_json,answer)?'private note':'answer'} on ticket #${answer}${wasOpen(earlier_json,answer)?', which was still open or pending':''}`),...rules.map(rule=>`your rule “${rule.part}”`)].join(', and on ')+'.'
 :`Your agent linked no earlier answer and no rule to this. ${!anyAnswer(earlier_json)?'HappyToHelp has shown it no earlier answer for this ticket.':'It was shown earlier answers for this ticket.'} Check it with care.`
