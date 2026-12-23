import type {Env} from '../../platform/env'
import {amounts} from '../../modules/conversations/money/amounts'
import {readArticle} from '../../modules/conversations/money/article'
import {mentionsMoney} from '../../modules/conversations/money/judge'
import {plain} from '../../modules/conversations/money/text'
import {publishedPrices} from '../../modules/conversations/money/ticket'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {firstAnswer,lookAgain,type MoneyPlace} from './money-look'
import {articleRule,mentionWhy,moneyRuleAt,ruleForArticles,ruleForMentions} from './money-rule'

/** Told to the agent that asks, so that it can put the rule to the owner. */
export const allowArticles=(at:string|null)=>at
 ?`The owner can also let articles that decide something about money or name an unpublished sum go, with this rule in Business policy (${at}): ${JSON.stringify(articleRule)}. It frees articles only: no reply and no other message. A rule with a limit, for all classes or for customer messages frees no such article.`
 :'The company\'s policy was reviewed as a whole and takes no added rule, so each article that decides something about money or names an unpublished sum asks.'

const short=(words:string)=>words.length>200?words.slice(0,199).trimEnd()+'…':words
/** Whose answer decides about a help article, settled once as the call first arrives and saved with it. The manager says whether it
 * decides something about money. A sum the company has published nowhere waits for the owner's own yes whatever the manager says, unless
 * his own rule lets such articles go, and so does every mention of money where his rule says so. Words that only look like money make the tool ask the manager once more. A hold keeps where he can
 * add that rule. */
export async function decideArticleMoney(env:Env,args:Record<string,unknown>,ctx:ToolContext,place:MoneyPlace,parts:readonly string[]):Promise<Record<string,unknown>>{
 const reading=readArticle(parts,await publishedPrices(env,place.projectId,amounts(plain(parts.join('\n'))))),judged={...place,words:parts}
 const every=reading.states||mentionsMoney(parts.join('\n'))?await ruleForMentions(env,ctx,'public'):null
 const why=reading.states&&reading.sum?`${reading.why}, in the sentence “${short(reading.sentence)}”`:args.money==='decides'?'your manager says that it gives, promises, refuses or changes money':every?mentionWhy(every):null
 if(!why&&!reading.states)return args
 const rule=await ruleForArticles(env,ctx)
 if(rule)return {...args,money_rule:rule}
 if(why)return {...args,...await firstAnswer(env,ctx,judged),ask_owner:{why,rule_at:await moneyRuleAt(env,ctx.origin)}}
 return reading.states?{...args,...await lookAgain(env,ctx,judged,args,reading)}:args
}
