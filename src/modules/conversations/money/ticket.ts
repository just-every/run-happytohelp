import type {Env} from '../../../platform/env'
import {anonymousReaders,visibleArticleSql} from '../../knowledge/door'
import {amounts,type Amount} from './amounts'
import {asksOfUs} from './explains'
import {readMoney,speaksOfGiving,type MoneyReading,type TicketWords} from './judge'
import {plain} from './text'

const recent=30
/** What was last said on a ticket, newest first. The customer still asks for money when they did so after the last reply that spoke of
 * giving it: "let me check" settles nothing. */
export function spokenOnTicket(said:readonly {customer:boolean;text:string}[]):TicketWords{
 const last=said.slice(0,recent),settled=last.findIndex(row=>!row.customer&&speaksOfGiving(row.text)),open=settled<0?last:last.slice(0,settled)
 return {customer:last.filter(row=>row.customer).map(row=>row.text),asks:open.some(row=>row.customer&&speaksOfGiving(row.text)),asksUs:open.some(row=>row.customer&&asksOfUs(row.text))}
}
export async function ticketWords(env:Env,projectId:string,conversationId:string):Promise<TicketWords>{
 const {results}=await env.DB.prepare(`SELECT content,actor_role FROM messages WHERE project_id=? AND conversation_id=? AND erased_at IS NULL AND content IS NOT NULL ORDER BY revision DESC LIMIT ${recent}`)
  .bind(projectId,conversationId).all<{content:string;actor_role:string}>()
 return spokenOnTicket(results.map(row=>({customer:row.actor_role==='contact',text:row.content})))
}
/** The sums that stand in the help articles anybody can read, looked up only for the sums the reply names. */
export async function publishedPrices(env:Env,projectId:string,named:readonly Amount[]):Promise<Amount[]>{
 const figures=[...new Set(named.map(one=>String(Math.trunc(one.value)).slice(-3)))]
 if(!figures.length)return []
 const {results}=await env.DB.prepare(`SELECT a.title,a.summary,a.content FROM knowledge_articles a WHERE a.project_id=? AND a.status='published'
  AND EXISTS(SELECT 1 FROM json_each(?) figure WHERE instr(a.title||' '||coalesce(a.summary,'')||' '||a.content,figure.value))
  AND ${visibleArticleSql('a',anonymousReaders)} ORDER BY a.updated_at DESC LIMIT 100`).bind(projectId,JSON.stringify(figures)).all<{title:string;summary:string|null;content:string}>()
 return results.flatMap(row=>amounts(plain([row.title,row.summary,row.content].join('\n'))))
}
/** What these words show about money, on this ticket and beside the company's own published prices. `asks`: the customer waits for an
 * answer about money. `said`: what was said on a ticket that is not kept here. */
export async function moneyIn(env:Env,projectId:string,conversationId:string|null,words:string,said?:TicketWords):Promise<{reading:MoneyReading;published:Amount[];asks:boolean}>{
 const [ticket,published]=await Promise.all([conversationId?ticketWords(env,projectId,conversationId):said,publishedPrices(env,projectId,amounts(plain(words)))])
 return {reading:readMoney(words,ticket,published),published,asks:!!ticket?.asks}
}
