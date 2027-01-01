import type {Env} from '../../platform/env'
import {nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import type {DeskThread} from '../../modules/outside-desk/contract'
import {threadState} from '../../modules/outside-desk/thread'
import type {RuleRow} from '../../modules/outside-desk/store'
import type {TicketWords} from '../../modules/conversations/money/judge'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {scopeMatches} from '../../vendor/agent-base/modules/agent-door/policy/decide'
import {humanTurn} from './requester'
import {ANSWER_TOOL} from './outside-desk-names'
import {runtime} from './reply-permission'
import {replySetting} from './reply-money-setting'
import type {MoneyRule} from './money-rule'

export interface OtherTicket {id:string;said:TicketWords;thread:DeskThread;rules:RuleRow[];cited:readonly {id:string;part:string}[]}
type Current=NonNullable<Awaited<ReturnType<typeof replySetting>>>
type Caller=Pick<ToolContext,'origin'|'agent'|'grant'>

/** A payment rule alone is not about words. A limit on small sums, however, must never
 * turn into an unlimited permission here. Include a predecessor and independently signed limits. */
export function stricter(current:Current,ctx:Caller){
 const {state,limits}=current
 const predecessor=ctx.grant?.catalogue==='rer-agent-classes/1'?state.effectAdoption?.predecessor?.document:null
 const rules=[state.document,predecessor,limits?.document].flatMap(doc=>doc?.rules??[])
 return rules.find(rule=>rule.class==='money'&&scopeMatches(rule,{seed:'happytohelp',agent:ctx.agent.id,specialist:ctx.agent.specialist??null},{measure:0,counterparty:'known'})&&
  (rule.max!==undefined||rule.max_per_day!==undefined||rule.do!=='autonomous'&&(rule.seed==='happytohelp'||rule.counterparty==='known')))
}

// Only the actual requester's current, human turn. A contact-shaped API write, a
// note, an earlier question or a customer's name on an outbound ticket is not one.
const writerGuard=(project:string,args:Record<string,unknown>)=>({
 sql:`EXISTS(SELECT 1 FROM conversations c JOIN messages m ON m.conversation_id=c.id AND m.project_id=c.project_id
 JOIN customer_turns t ON t.message_id=m.id AND t.project_id=c.project_id AND t.conversation_id=c.id
 WHERE c.project_id=? AND c.id=? AND m.id=? AND m.actor_role='contact' AND m.actor_id=c.contact_id AND m.erased_at IS NULL
 AND t.origin IN ('widget','portal','form','portal_form','email','recovered_email') AND ${humanTurn}
 AND NOT EXISTS(SELECT 1 FROM conversation_participants p WHERE p.conversation_id=c.id AND p.contact_id<>c.contact_id))`,
 params:[project,String(args.id),String(args.last_message_id)]})

export async function replyRule(env:Env,ctx:ToolContext,project:string,tool:string,args:Record<string,unknown>,words:string,quote:boolean,other?:OtherTicket):Promise<MoneyRule|null>{
 if(tool!==REPLY_TOOL&&tool!==ANSWER_TOOL||tool===ANSWER_TOOL&&!other||args.send_at!==undefined||args.follow_up||args.money===undefined||
  Array.isArray(args.media_ids)&&args.media_ids.length||other&&(!other.thread.directRequester||threadState(other.thread)!=='waiting'))return null
 const current=await replySetting(env,runtime(env,ctx.origin).rt)
 if(!current||current.project!==project||!current.state.document||current.state.revision===null||stricter(current,ctx))return null
 const {choice,state,revision}=current,line=words.trim()
 const exact=choice.prices.includes(line)||other?.rules.some(rule=>rule.source==='owner'&&choice.rules.includes(rule.id)&&rule.content===line&&
  other.cited.some(cite=>cite.id===rule.id&&cite.part===line))
 // Only an entire approved reply can be quoted. Even there, never turn a decision into a quote.
 if(!choice.allow&&(!exact||!quote))return null
 if(!other){
  const writer=writerGuard(project,args)
  if(!await env.DB.prepare('SELECT 1 WHERE '+writer.sql).bind(...writer.params).first())return null
 }
 return {id:choice.allow?'reply-money':'reply-price',revision:state.revision!,choice:revision}
}

/** The native authority has just pinned the project settings and policy for the write.
 * Check the choice against that snapshot, including a take-back after classification. */
export async function requireReplyRule(env:Env,args:Record<string,unknown>,authority:NativeAgentAuthority){
 const rule=args.money_rule as MoneyRule|undefined
 if(!rule?.choice)return
 const allowed=authority[nativeAgentAuthority],{ctx,projectId,tool}=allowed
 const current=await replySetting(env,runtime(env,ctx.origin).rt)
 if(!current||current.project!==projectId||current.revision!==rule.choice||stricter(current,ctx))throw new ToolRefusal('policy_changed')
 const checks=allowed.assertions??=[]
 if(tool===REPLY_TOOL)checks.push(writerGuard(projectId,args))
 if(current.linked)checks.push({sql:current.linked.guard.sql,params:current.linked.guard.values})
 if(current.limits)checks.push({sql:"(SELECT document FROM agent_door_business_asks WHERE id=1) IS ?",params:[current.limits.document?JSON.stringify(current.limits.document):null]})
}
