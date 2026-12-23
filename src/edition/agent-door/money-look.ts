import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {auditStatement} from '../../modules/audit/record'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {canonical} from '../../vendor/agent-base/modules/agent-door/policy/document'
import type {MoneyRule} from './money-rule'
import {invalidArgument} from './refusals'

/** What a manager said in `money`. `nothing`: it left it out. */
export type MoneyAnswer='none'|'decides'|'nothing'
export interface MoneyPlace {projectId:string;tool:string;/** What the words belong to, null when the call names no record. */target:{type:string;id:string}|null}
/** The exact words a manager judges, in one place. Without a target, `words` also holds whom they are for. */
export interface Judged extends MoneyPlace {words:readonly unknown[]}
/** Saved with a call whose manager was asked twice. A caller cannot send it. */
type First={money_first?:MoneyAnswer}

const longest=300
const said=(args:Record<string,unknown>)=>(args.money??'nothing') as MoneyAnswer
/** One question for each agent, place and text, found again by its id. */
const questionId=(ctx:ToolContext,{projectId,tool,target,words}:Judged)=>hashToken(canonical(['money',projectId,ctx.agent.id,tool,target?.id??null,words]))
const stored=(env:Env,id:string)=>env.DB.prepare("SELECT json_extract(detail_json,'$.said') said,json_extract(detail_json,'$.call') call FROM audit_events WHERE id=?").bind(id).first<{said:MoneyAnswer;call:string}>()

/** The first answer to these exact words, if the manager was asked about them. */
export async function firstAnswer(env:Env,ctx:ToolContext,judged:Judged):Promise<First>{
 const asked=await stored(env,await questionId(ctx,judged))
 return asked?{money_first:asked.said}:{}
}
/** Asks the manager to look at one sentence again, once for these exact words in this place. Nothing is sent, and the question stands in
 * the security log. The next call with these words and another key passes with its own answer, whatever that is. The same key is the same
 * call, so it gets the same question. */
export async function lookAgain(env:Env,ctx:ToolContext,judged:Judged,args:Record<string,unknown>,{why,sentence}:{why:string;sentence:string}):Promise<First>{
 const id=await questionId(ctx,judged),call=await hashToken(ctx.idempotencyKey??''),{target}=judged
 await env.DB.prepare(`INSERT OR IGNORE INTO audit_events(id,project_id,at,category,action,outcome,actor_type,actor_id,source,target_type,target_id,detail_json)
  VALUES(?,?,?,'approval','agent.money_asked','refused','user',?,'rer',?,?,?)`)
  .bind(id,judged.projectId,Date.now(),ctx.person.id,target?.type??null,target?.id??null,JSON.stringify({said:said(args),tool:judged.tool,agent:ctx.agent.id,call})).run()
 const asked=(await stored(env,id))!
 if(asked.call!==call){
  if(args.money===undefined)throw invalidArgument('money','needed now, because you were asked about these words. Nothing was sent or published. Say none or decides, with a new idempotency_key','none')
  return {money_first:asked.said}
 }
 const words=sentence.replace(/\s+/g,' ').trim(),shown=words.length>longest?words.slice(0,longest-1).trimEnd()+'…':words
 throw new ToolRefusal('money_look_again',undefined,{sentence:shown,
  reason:`Nothing was sent or published. Look once more at this sentence: “${shown}” HappyToHelp asks because ${why}${args.money===undefined?'':`, and you said ${said(args)}`}. Does it give, promise, refuse or change money?`,
  next:'Make the same call again with the same words and a new idempotency_key. Set money to none if they only explain or report something, or to decides if they give, promise, refuse or change money. That answer counts for these exact words here, and you are not asked about them again. The owner can see both answers in the security log.'})
}

const answers:Readonly<Record<MoneyAnswer,string>>={none:'that it decides nothing about money',decides:'that it gives, promises, refuses or changes money',nothing:'nothing about money'}
/** One line for the owner on a request whose manager was asked twice. */
export const twiceItems=(args:Record<string,unknown>)=>args.money_first===undefined?[]
 :[`HappyToHelp asked your manager to look at the money once more. First it said ${answers[args.money_first as MoneyAnswer]}, then ${answers[said(args)]}.`]

/** The record of what the manager said about money, written in the same commit as the message or article itself. */
export function moneySaid(env:Env,ctx:ToolContext,args:Record<string,unknown>,{projectId,tool,target}:MoneyPlace,guard:{sql:string;params:unknown[]}):D1PreparedStatement[]{
 const rule=args.money_rule as MoneyRule|undefined
 if(args.money===undefined&&args.money_first===undefined&&!rule)return []
 return [auditStatement(env.DB,{projectId,category:'approval',action:'agent.money_said',actor:{type:'user',id:ctx.person.id},source:'rer',...(target?{target}:{}),
  detail:{said:said(args),...(args.money_first===undefined?{}:{first:args.money_first}),...(rule?{rule:rule.id}:{}),approved:ctx.approvers.length>0,tool,agent:ctx.agent.id}},Date.now(),guard)]
}
