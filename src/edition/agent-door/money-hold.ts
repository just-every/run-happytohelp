import type {Env} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {readMoney} from '../../modules/conversations/money/judge'
import {amounts} from '../../modules/conversations/money/amounts'
import {plain} from '../../modules/conversations/money/text'
import {replyRule,type OtherTicket} from './reply-money'
import {shownMoney} from '../../modules/conversations/money/shown'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {addsPerson,asksOwner} from './ask-owner'
import {firstAnswer,lookAgain,type Judged} from './money-look'
import {invalidArgument} from './refusals'
import {filesFollowMail} from './file-policy'
import {fileHold,fileIdsOf} from './files-with-mail'
import {mentionWhy,ruleForMentions,ruleForSmallSums} from './money-rule'

const says='decides: these words give, promise, refuse or change money, also when they only say "Yes, that is done" to somebody who asked for money. Set ask_owner if the owner’s rules and records do not settle it. none: they do none of that, also when they explain where the refund button is, repeat a price from a published help article or say that a payment arrived'
export const moneyInput={money:{type:'string',enum:['none','decides'],description:`What these words do about money. Your answer decides whether the owner is asked. Needed whenever they go out without the owner reading them first, so set it on every call. ${says}. New sums and decisions normally ask. Check replies.mentions_of_money in happytohelp.integrations.read for the owner’s exceptions. When HappyToHelp doubts a none, it sends nothing and quotes the sentence, once: look again and repeat the call with your answer.`}} as const

/** Whose answer decides about money, settled once as the call first arrives and saved with it. The manager says what its words do. A sum
 * the company has published nowhere goes by the company's own policy instead: a hold stands as `ask_owner` and waits like a reply the
 * manager marked, and a specific permission as `money_rule`. The manager can send neither: a mark of its own is text. The
 * owner can have every mention of money held. Without that, words that may decide about money make the tool ask the manager once more.
 * `outside`: a ticket in a desk that is not kept here, with what was said on it. */
export async function decideMoney(env:Env,tool:string,args:Record<string,unknown>,ctx:ToolContext,projectId:string,words:string|null,outside?:OtherTicket):Promise<Record<string,unknown>>{
 if(words===null)return args
 const ticket=tool===REPLY_TOOL?String(args.id):null
 const judged:Judged={projectId,tool,target:ticket!==null?{type:'conversation',id:ticket}:outside?{type:'outside_ticket',id:outside.id}:null,words:ticket===null&&!outside?[words,args.people??null]:[words]}
 if(asksOwner(tool,args))return {...args,...await firstAnswer(env,ctx,judged)}
 const {reading,sum,mentions,doubt,ticket:said}=await shownMoney(env,projectId,ticket,words,outside?.said)
 const files=fileIdsOf(args).length>0
 const every=mentions||args.money==='decides'||sum?await ruleForMentions(env,ctx,'known'):null
 if(every)return {...args,ask_owner:{why:mentionWhy(every)}}
 // What waits for later is not counted yet, so his rule for small sums cannot weigh it. Nor can it weigh what stands in a file.
 const rule=!files&&ticket!==null&&reading.gives&&reading.counted&&args.send_at===undefined?await ruleForSmallSums(env,ctx,projectId,ticket,reading.amounts):null
 if(rule)return {...args,money_rule:rule}
 if(!files&&(args.money==='decides'||sum)){
  const named=amounts(plain(words))
  const check=args.money==='none'&&readMoney(words,said,named)
  const allowed=await replyRule(env,ctx,projectId,tool,args,words,named.length>0&&check&&!check.gives,outside)
  if(allowed){
   const first=check&&check.gives?await lookAgain(env,ctx,judged,args,check):await firstAnswer(env,ctx,judged)
   return {...args,...first,money_rule:allowed}
  }
 }
 if(args.money==='decides')return {...args,...await firstAnswer(env,ctx,judged),ask_owner:{why:sum??'your manager says that it gives, promises, refuses or changes money'}}
 if(sum)return {...args,ask_owner:{why:sum}}
 if(files&&!await filesFollowMail(env))return {...args,...await firstAnswer(env,ctx,judged),ask_owner:{why:fileHold}}
 // The owner reads every first message to a new person before it goes.
 return doubt.gives&&!addsPerson(tool,args)?{...args,...await lookAgain(env,ctx,judged,args,doubt)}:args
}
/** Words can promise money in a way no list knows. So a message that no person reads first goes out only when its manager has said
 * that it does nothing about money. */
export function requireMoneySaid(args:Record<string,unknown>,ctx:Pick<ToolContext,'approvers'>){
 if(!ctx.approvers.length&&args.money===undefined&&!args.money_rule)throw invalidArgument('money',`needed, because nobody reads this message before it goes out. Nothing was sent. Say it with a new idempotency_key. ${says}`,'none')
}
