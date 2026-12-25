import type {Env} from '../../platform/env'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {AgentDoorOptions,Runtime,ToolDefinition} from '../../vendor/agent-base/modules/agent-door/types'
import {savedTool} from '../../vendor/agent-base/modules/agent-door/resource-tool'
import {asksOwner,holdForOwner} from './ask-owner'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {ANSWER_TOOL} from './outside-desk-names'
import {heldTool,replyToShown} from './external-tools'
import {hasRunOut,passed} from './runs-out'
import type {TicketState} from './owner-answers'
import type {AskWords} from './today-request'
import {correctedNotices} from './corrections/request-page'
import {sourceNotices} from './named-sources'

export interface HeldNow {tool:ToolDefinition;companyPolicy:NonNullable<AgentDoorOptions['companyPolicy']>;words:AskWords}

const since='Something new is on the ticket since this was written. The approval page shows it before you answer.'
/** Who reads the reply, as reply.ts lists them right after the channel. Mail recipients are named by address already. */
const reader=/^(Email recipient|Widget chat|Customer portal): (.*) \([^()]*\)$/s

const subjectLine=/^Subject: (.*)$/s

/** The request as its approval page shows it, for the owner's Today. */
export function wordsOf({tool,summary,args}:SavedApproval,moved=false):AskWords{
 // A held read has no words of its own: its page shows what it asks for.
 if('uri' in summary)return {lines:[summary.uri]}
 if('arguments' in summary)return {lines:Object.entries(summary.arguments).map(([name,value])=>`${name}: ${typeof value==='string'?value:JSON.stringify(value)}`)}
 const {target,recipients=[],items=[]}=summary as {target?:{name?:string};recipients?:string[];items?:string[]}
 // publication.ts lists the article's own text last.
 // The mail with these words is the last line of reply.ts and start.ts, after its subject. Without a mail, and in a request
 // of a version before 0.4.133, the words stand alone.
 const mail=subjectLine.test(items.at(-2)??'')&&items.at(-1)!.includes('\n'+String(args.content))
 const at=mail||tool==='happytohelp.articles.publish'||tool===ANSWER_TOOL?items.length-1:items.lastIndexOf(String(args.content)),about=items.filter((_,index)=>index!==at&&!(mail&&index===at-1))
 const first=about.findIndex(item=>reader.test(item)),rest=first<0?[]:about.slice(first)
 const past=rest.findIndex(item=>!reader.test(item)),readers=past<0?rest:rest.slice(0,past)
 return {subject:mail?subjectLine.exec(items[at-1]!)![1]:target?.name,to:[...recipients,...readers.map(item=>reader.exec(item)!).filter(([,how])=>how!=='Email recipient').map(([,how,name])=>`${how}: ${name}`)],
  text:items[at],lines:[...(hasRunOut(args,Date.now())?[passed]:[]),...about.slice(0,first<0?about.length:first),...rest.slice(readers.length),...(moved?[since]:[])]}
}

/** What the owner's yes meets now, and the request in words. For a reply that waits for its own yes that is the ticket as a fresh
 * approval page would show it. The hold that asks him, and his own rule for small sums, are judged for every request. */
export async function heldNow(env:Env,rt:Runtime,saved:SavedApproval):Promise<HeldNow|null>{
 // What was corrected before stands first, so that no line about the request comes before it.
 const withCorrected=async(moved=false)=>{const words=wordsOf(saved,moved);return {...words,lines:[...await correctedNotices(env,rt.options.origin,saved),...await sourceNotices(env,rt.options.origin,saved),...words.lines??[]]}}
 const companyPolicy=holdForOwner(rt.options),asks=asksOwner(saved.tool,saved.args)
 if(!asks||saved.tool!==REPLY_TOOL){
  const tool=asks&&saved.tool!==ANSWER_TOOL?heldTool(env,saved.tool):savedTool(rt,saved.tool,saved.args,saved.principal)
  return tool?{tool,companyPolicy,words:await withCorrected()}:null
 }
 const ticket=await env.DB.prepare('SELECT revision,last_message_id FROM conversations WHERE id=?').bind(saved.args.id).first<TicketState>()
 if(!ticket)return null
 const moved=ticket.revision!==saved.args.revision||ticket.last_message_id!==saved.args.last_message_id
 return {tool:replyToShown(env,ticket),companyPolicy,words:await withCorrected(moved)}
}
