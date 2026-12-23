import type {Env} from '../../platform/env'
import {amounts} from '../../modules/conversations/money/amounts'
import {readArticle} from '../../modules/conversations/money/article'
import {plain} from '../../modules/conversations/money/text'
import {publishedPrices} from '../../modules/conversations/money/ticket'

/** The tool's own decision about a help article, made once, as the call first arrives, and saved with it. A product for invoices or
 * orders names money on every page, so only an article that states or changes something about money waits for the owner's own yes. */
export async function decideArticleMoney(env:Env,args:Record<string,unknown>,projectId:string,parts:readonly string[]):Promise<Record<string,unknown>>{
 const reading=readArticle(parts,await publishedPrices(env,projectId,amounts(plain(parts.join('\n')))))
 const why=reading.states?reading.why:args.money==='decides'?'your manager says that it gives, refuses or changes money, or names a price that is not published':null
 return why?{...args,ask_owner:{why}}:args
}
