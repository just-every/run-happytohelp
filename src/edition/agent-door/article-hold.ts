import type {Env} from '../../platform/env'
import {amounts} from '../../modules/conversations/money/amounts'
import {readArticle} from '../../modules/conversations/money/article'
import {plain} from '../../modules/conversations/money/text'
import {publishedPrices} from '../../modules/conversations/money/ticket'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {articleRule,articleRuleAt,ruleForArticles} from './money-rule'

/** Told to the agent that asks, so that it can put the rule to the owner. */
export const allowArticles=(at:string|null)=>at
 ?`The owner can also let articles that state something about money go, with this rule in Business policy (${at}): ${JSON.stringify(articleRule)}. It frees articles only: no reply and no other message. A rule with a limit, for all classes or for customer messages frees no such article.`
 :'The company\'s policy was reviewed as a whole and takes no added rule, so each article that states something about money asks.'

/** The tool's own decision about a help article, made once, as the call first arrives, and saved with it. A product for invoices or
 * orders names money on every page, so only an article that states or changes something about money waits for the owner's own yes, unless
 * his own rule lets such articles go. A hold keeps where he can add that rule. */
export async function decideArticleMoney(env:Env,args:Record<string,unknown>,ctx:ToolContext,projectId:string,parts:readonly string[]):Promise<Record<string,unknown>>{
 const reading=readArticle(parts,await publishedPrices(env,projectId,amounts(plain(parts.join('\n')))))
 const why=reading.states?reading.why:args.money==='decides'?'your manager says that it gives, refuses or changes money, or names a price that is not published':null
 if(!why)return args
 const rule=await ruleForArticles(env,ctx)
 return rule?{...args,money_rule:rule}:{...args,ask_owner:{why,rule_at:await articleRuleAt(env,ctx.origin)}}
}
