import type {Env} from '../../platform/env'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {ToolDefinition} from '../../vendor/agent-base/modules/agent-door/types'
import {asksOwner,holdForOwner} from './ask-owner'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {heldTool,replyToShown} from './external-tools'
import type {TicketState} from './owner-answers'
import type {AskWords} from './today-request'

export interface MarkedNow {tool:ToolDefinition;companyPolicy:NonNullable<AgentDoorOptions['companyPolicy']>;words:AskWords}

const since='Something new is on the ticket since this was written. The approval page shows it before you answer.'
/** Who reads the reply, as reply.ts lists them right after the channel. Mail recipients are named by address already. */
const reader=/^(Email recipient|Widget chat|Customer portal): (.*) \([^()]*\)$/s

/** The request as its approval page shows it, for the owner's Today. An article's text is the last thing its page shows. */
function wordsOf({summary,args}:SavedApproval,moved:boolean):AskWords{
 const {target,recipients=[],items=[]}=summary as {target?:{name?:string};recipients?:string[];items?:string[]}
 const content=String(args.content??items.at(-1)??''),at=items.lastIndexOf(content),about=items.filter((_,index)=>index!==at)
 const first=about.findIndex(item=>reader.test(item)),rest=first<0?[]:about.slice(first)
 const past=rest.findIndex(item=>!reader.test(item)),readers=past<0?rest:rest.slice(0,past)
 return {subject:target?.name,to:[...recipients,...readers.map(item=>reader.exec(item)!).filter(([,how])=>how!=='Email recipient').map(([,how,name])=>`${how}: ${name}`)],
  text:content,lines:[...about.slice(0,first<0?about.length:first),...rest.slice(readers.length),...(moved?[since]:[])]}
}

/** What the owner's yes to a marked or held call meets now, and the call in words. For a reply that is the ticket as a fresh approval page would show it, and the hold that asks him. */
export async function markedNow(env:Env,people:AgentDoorOptions['people'],saved:SavedApproval):Promise<MarkedNow|null>{
 if(!asksOwner(saved.tool,saved.args))return null
 if(saved.tool!==REPLY_TOOL){
  const tool=heldTool(env,saved.tool)
  return tool&&{tool,companyPolicy:holdForOwner(people),words:wordsOf(saved,false)}
 }
 const ticket=await env.DB.prepare('SELECT revision,last_message_id FROM conversations WHERE id=?').bind(saved.args.id).first<TicketState>()
 if(!ticket)return null
 const moved=ticket.revision!==saved.args.revision||ticket.last_message_id!==saved.args.last_message_id
 return {tool:replyToShown(env,ticket),companyPolicy:holdForOwner(people),words:wordsOf(saved,moved)}
}
