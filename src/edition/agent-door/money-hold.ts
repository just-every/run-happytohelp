import type {Env} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {moneyIn} from '../../modules/conversations/money/ticket'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {asksOwner} from './ask-owner'
import {invalidArgument} from './refusals'
import {ruleForSmallSums} from './money-rule'

const says='decides: these words give, promise, refuse or change money, or name a price that is not published, also when they only say "Yes, that is done" to somebody who asked for money. The owner is then asked. none: they do none of that, also when they repeat a price from a published help article or say that a payment arrived'
export const moneyInput={money:{type:'string',enum:['none','decides'],description:`What these words do about money. Needed whenever they go out without the owner reading them first, so set it on every call. ${says}.`}} as const

/** The tool's own decision about money, made once, as the call first arrives. What it adds is saved with the call: a hold as
 * `ask_owner`, so that it waits and is answered like a reply the manager marked, or the owner's own rule that lets it go. The manager
 * can send neither: a mark of its own is text. Words that show money are held whatever the manager says they do. */
export async function decideMoney(env:Env,tool:string,args:Record<string,unknown>,ctx:ToolContext,projectId:string,words:string|null):Promise<Record<string,unknown>>{
 if(asksOwner(tool,args)||words===null)return args
 const {reading}=await moneyIn(env,projectId,tool===REPLY_TOOL?String(args.id):null,words)
 if(!reading.gives)return args.money==='decides'?{...args,ask_owner:{why:'your manager says that it gives, promises, refuses or changes money'}}:args
 // What waits for later is not counted yet, so his rule for small sums cannot weigh it.
 const rule=tool===REPLY_TOOL&&reading.counted&&args.send_at===undefined?await ruleForSmallSums(env,ctx,projectId,String(args.id),reading.amounts):null
 return rule?{...args,money_rule:rule}:{...args,ask_owner:{why:reading.why}}
}
/** Words can promise money in a way no list knows. So a message that no person reads first goes out only when its manager has said
 * that it does nothing about money. */
export function requireMoneySaid(args:Record<string,unknown>,ctx:Pick<ToolContext,'approvers'>){
 if(!ctx.approvers.length&&args.money===undefined&&!args.money_rule)throw invalidArgument('money',`needed, because nobody reads this message before it goes out. Nothing was sent. Say it with a new idempotency_key. ${says}`,'none')
}
