import {amounts,namesCurrency,said,same,withoutAmounts,type Amount} from './amounts'
import {standsForMoney} from './currency'
import {plain,sentences,withoutQuotes} from './text'
import {answersNow,changesPrice,givesIn,givesOnlySums,languagesOf,tellsOfPayment} from './words'

/** What was said on the ticket: everything the customer wrote, and what they still ask for in money. */
export interface TicketWords {customer:readonly string[];asks:boolean}
/** What a reply shows about money, read from its words, what the customer asked and the prices the company has published. `gives`: it
 * gives, promises, refuses or changes money, or names a price that is not published. Words that show nothing prove nothing: a promise can
 * be said in a way no list knows. `why` ends a sentence such as "It is held because". */
export type MoneyReading={gives:false}|{gives:true;why:string;amounts:Amount[];
 /** One sentence gives exactly the sum it names, once, and no other sentence gives anything. Only then can a limit in the owner's own
  * rule say whether it is small. */
 counted:boolean}
const quoted=(word:string)=>`“${word.replace(/\s+/g,' ').slice(0,60)}”`

export function readMoney(reply:string,ticket:TicketWords={customer:[],asks:false},published:readonly Amount[]=[]):MoneyReading{
 const text=plain(withoutQuotes(reply,ticket.customer)),reading=languagesOf(text),parts=sentences(text),named=amounts(text)
 for(const part of parts){
  const word=givesIn(part)??changesPrice(part,reading)
  if(word)return {gives:true,why:`it speaks of ${quoted(word)}`,amounts:named,
   counted:countable(part)&&parts.every(other=>other===part||!givesIn(other)&&!changesPrice(other,reading)&&!amounts(other).length)}
  const here=amounts(part),unknown=here.find(one=>!published.some(price=>same(price,one)))
  if((unknown||!here.length&&standsForMoney(part,reading))&&!tellsOfPayment(part))
   return {gives:true,counted:false,amounts:named,why:unknown?`it names ${said(unknown)}, which is not in your published help articles`:'it names a currency'}
 }
 if(ticket.asks&&parts.some(answersNow))return {gives:true,counted:false,amounts:named,why:'it answers a customer who asked for money'}
 return {gives:false}
}
const countable=(sentence:string)=>{const rest=withoutAmounts(sentence);return amounts(sentence).length===1&&!namesCurrency(rest)&&givesOnlySums(rest)}
export const speaksOfGiving=(text:string)=>sentences(plain(text)).some(part=>!!givesIn(part))
