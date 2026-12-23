import type {Env} from '../../../platform/env'
import {replyMode} from '../../ai-support/reply-mode'
import {teamAvailability,visitorAssistant} from '../../management/live-availability'
import {turnsSql} from '../turns-sql'
import {oldConversations} from './history'
import {replayHandling} from './replay'
import {handlingRules,type HandlingRules} from './rules'
import {landsWords,mailSentence,noteWords,toldSentence,toldWords,type Handling} from './words'

const day=86400000
/** What HappyToHelp itself would have done with the messages an import brought over, and what this cannot know. */
export interface HandlingReport {of:ReadonlyMap<string,Handling>;limits:string[]}

/** Works out from the stored history and today's settings what HappyToHelp itself would have done with each imported message. It reads
 * only: no ticket, mail or notice comes of it. A message HappyToHelp took in itself has no entry, because its own ticket shows what happened. */
export async function readHandling(env:Env,projectId:string,userId:string,days:number,now=Date.now()):Promise<HandlingReport>{
 const {conversations,cut}=await oldConversations(env,projectId,userId,now-days*day)
 if(!conversations.length)return {of:new Map(),limits:[]}
 const [rules,missing]=await Promise.all([handlingRules(env,projectId),leftOut(env,projectId)])
 return {of:replayHandling(conversations,rules,now),limits:limits(rules,cut,missing)}
}

/** Records the last import could not take. Uploading them again once they are fixed makes a newer import. */
const leftOut=async(env:Env,projectId:string)=>(await env.DB.prepare("SELECT coalesce(json_extract(report_json,'$.counts.rejected'),0) count FROM move_in_runs WHERE project_id=? AND state='completed' ORDER BY updated_at DESC,id LIMIT 1").bind(projectId).first<{count:number}>())?.count??0

const limits=(rules:HandlingRules,cut:boolean,missing:number)=>[
 missing?`${missing} ${missing===1?'record':'records'} of your last import could not be taken over, so ${missing===1?'it is':'they are'} not counted here. Move in says which and why.`:'',
 'An import has no mail headers. HappyToHelp sets aside mail that a mail server marked as spam and tells nobody. Mail that a program marked as its own, such as an absence notice, opens no ticket again and tells nobody. Both look like ordinary messages here.',
 'HappyToHelp knows a receipt or an invoice notice that a program sent in a person’s name by its return address, and writes nothing automatic to it. An import does not keep that address, so such mail looks like a person’s here.',
 'An import does not say when a ticket was solved or set to wait. This takes the last answer or note of your team.',
 'An import does not say that somebody of your team forwarded a mail. In HappyToHelp such a ticket belongs to whoever forwarded it, and the customer gets nothing.',
 'Mail your old service had itself set aside is not in an import. Look at that list too: HappyToHelp opens a ticket for spam that carries no mark, confirms it and warns your team.',
 'Whether somebody was available, or would have come sooner after a warning, nobody can know.',
 rules.held?'Automatic mail to customers is on hold today, so none is shown.':'',
 rules.undecided?`${rules.undecided} of your published rules can mail a customer and ${rules.undecided===1?'needs':'need'} more than an import keeps. What ${rules.undecided===1?'it does':'they do'} is not shown.`:'',
 cut?'There are too many conversations in this period to go through them all, so the oldest are left out. Choose fewer days.':'',
].filter(Boolean)

export interface HandlingTotals {/** Messages this could be worked out for. */messages:number;/** Put with another matter of the same customer. */together:number;held:number;copies:number
 /** Solved with another message before the team was done with them. */solved_early:number;/** Mails HappyToHelp sends customers by itself. */mails:number;/** Messages the team is warned about because the customer waits too long. */late:number}
/** The same counts for the page and for the agent's sum. */
export function handlingTotals(ids:readonly string[],{of}:HandlingReport):HandlingTotals{
 const all=[...new Set(ids.flatMap(id=>of.get(id)??[]))],count=(is:(handling:Handling)=>boolean)=>all.filter(is).length
 return {messages:all.length,together:count(({notes})=>notes.includes('other_matter')),held:count(({lands})=>lands==='held'),copies:count(({lands})=>lands==='duplicate'),
  solved_early:count(({notes})=>notes.includes('solved_early')||notes.includes('solved_unfinished')),mails:all.reduce((sum,{mail})=>sum+mail.filter(({kind,if_waiting})=>kind!=='answer'&&!if_waiting).length,0),late:count(({told})=>told.some(({why,if_open})=>why==='late'&&!if_open))}
}

type Turn={message_id:string;channel:string;created_at:number}
/** A page of customer messages with what HappyToHelp itself would have done with each, and the counts over the whole period. */
export async function withHandling<T extends {days:number;turns:Turn[]}>(env:Env,projectId:string,userId:string,report:T,now=Date.now()){
 const [handling,ids]=await Promise.all([readHandling(env,projectId,userId,report.days,now),turnIds(env,projectId,userId,report.days,now)]),away=await awayInChat(env,projectId,report.turns,handling.of)
 return {...report,turns:report.turns.map(turn=>{const of=handling.of.get(turn.message_id);return {...turn,happytohelp:of?handlingView(of,away.has(turn.message_id)):null}}) as (T['turns'][number]&{happytohelp:ReturnType<typeof handlingView>|null})[],
  happytohelp:{totals:handlingTotals(ids,handling),limits:handling.limits}}
}
export async function turnIds(env:Env,projectId:string,userId:string,days:number,now:number,where='1'){
 return (await env.DB.prepare(`WITH ${turnsSql} SELECT message_id FROM turns WHERE ${where}`).bind(projectId,userId,now-days*day).all<{message_id:string}>()).results.map(row=>row.message_id)
}

/** In a chat the team's hours answer at once. Asked only for the messages on one page. */
async function awayInChat(env:Env,projectId:string,turns:readonly {message_id:string;channel:string;created_at:number}[],of:HandlingReport['of']){
 const chats=turns.filter(turn=>turn.channel==='widget'&&of.get(turn.message_id)?.lands==='new')
 if(!chats.length)return new Set<string>()
 const settings=JSON.parse((await env.DB.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(projectId).first<{settings_json:string}>())?.settings_json||'{}')
 if(replyMode(settings)==='auto'&&await visitorAssistant(env,projectId))return new Set<string>()
 // Who was online then is not known, so presence decides nothing here.
 const said=await Promise.all(chats.map(async turn=>{const state=await teamAvailability(env,projectId,settings,turn.created_at);return !state.available&&!state.live?turn.message_id:null}))
 return new Set(said.filter(id=>id!==null))
}

/** One message's handling as both the page and the agent's answer give it. */
function handlingView(handling:Handling,away=false){
 return {lands:handling.lands,says:landsWords[handling.lands],with:handling.with,notes:[...handling.notes,...away?['away' as const]:[]].map(note=>noteWords[note]),
  told:[...handling.told].sort((a,b)=>a.at-b.at).map(told=>({why:told.why,at:told.at,says:`${toldWords[told.why]}: ${toldSentence(told)}`})),
  mail:handling.mail.map(mail=>({kind:mail.kind,at:mail.at,says:mailSentence(mail),...mail.if_waiting?{if_waiting:true}:{}}))}
}
