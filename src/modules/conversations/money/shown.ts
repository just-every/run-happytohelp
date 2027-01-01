import type {Env} from '../../../platform/env'
import {customerFacts} from '../../customers/facts/read'
import {amounts,said,same,type Amount} from './amounts'
import {spelledSum} from './currency'
import {explains} from './explains'
import {mentionsMoney,readMoney,type MoneyReading,type TicketWords} from './judge'
import {plain,sentences,withoutQuotes} from './text'
import {publishedPrices,ticketWords} from './ticket'
import {changesPrice,givesIn,languagesOf,tellsOfPayment} from './words'

/** What the words of a manager show about money. The manager judges what they do; this only says where to look, and which sum is new.
 * `sum`: why a sum counts as new, or null. `mentions`: they speak of money in any way these lists know. `doubt`: the
 * reading without the sentences that only explain how something works, which is what a manager is asked about again. */
export interface ShownMoney {ticket:TicketWords;reading:MoneyReading;sum:string|null;mentions:boolean;doubt:MoneyReading}

/** A sum the company has said nowhere yet. One that a payment shows, or that the customer wrote, is only repeated, unless its sentence
 * gives or changes something. */
export function newSum(words:string,customer:readonly string[],published:readonly Amount[],known:readonly Amount[]):string|null{
 const text=plain(withoutQuotes(words,customer)),languages=languagesOf(text)
 for(const part of sentences(text)){
  const gives=!!givesIn(part)||!!changesPrice(part,languages)
  if(!gives&&tellsOfPayment(part))continue
  const here=amounts(part),fresh=here.find(one=>![...published,...(gives?[]:known)].some(other=>same(other,one)))
  if(fresh)return `it names ${said(fresh,words)}, which is not in your published help articles`
  if(!here.length&&spelledSum(part))return 'it names a sum in words, which cannot be found in your published help articles'
 }
 return null
}
/** The payments another tool recorded for the customer of this ticket. */
async function paid(env:Env,projectId:string,conversationId:string):Promise<Amount[]>{
 const ticket=await env.DB.prepare('SELECT contact_id FROM conversations WHERE id=? AND project_id=?').bind(conversationId,projectId).first<{contact_id:string}>()
 if(!ticket)return []
 const {facts}=await customerFacts(env,projectId,ticket.contact_id,100)
 return facts.flatMap(fact=>fact.kind==='payment'&&fact.amount&&fact.currency?[{value:Number(fact.amount),currency:fact.currency}]:[])
}
/** `said`: what was said on a ticket that is not kept here. */
export async function shownMoney(env:Env,projectId:string,conversationId:string|null,words:string,said:TicketWords={customer:[],asks:false}):Promise<ShownMoney>{
 const named=amounts(plain(words))
 const [ticket,published,payments]=await Promise.all([conversationId?ticketWords(env,projectId,conversationId):said,
  publishedPrices(env,projectId,named),conversationId&&named.length?paid(env,projectId,conversationId):[]])
 // A customer who waits for an answer about money named the sum they want, so repeating it can be a yes. The reading still shows a
 // repeated sum, because it can be given in words no list knows.
 const known=[...payments,...(ticket.asks?[]:ticket.customer.flatMap(wrote=>amounts(plain(wrote))))]
 const reading=readMoney(words,ticket,published)
 return {ticket,reading,sum:newSum(words,ticket.customer,published,known),mentions:reading.gives||mentionsMoney(words),
  doubt:reading.gives?readMoney(words,{...ticket,asks:ticket.asksUs??ticket.asks},published,explains):reading}
}
