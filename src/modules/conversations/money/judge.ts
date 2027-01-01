import {amounts,namesCurrency,said,same,withoutAmounts,type Amount} from './amounts'
import {standsForMoney} from './currency'
import {plain,sentences,withoutQuotes} from './text'
import {answersNow,changesPrice,givesIn,givesOnlySums,languagesOf,tellsOfPayment,type Reading} from './words'

/** What was said on the ticket: everything the customer wrote, and whether they still speak of money. `asksUs`: and ask it of the company,
 * not how they do something with their own clients. */
export interface TicketWords {customer:readonly string[];asks:boolean;asksUs?:boolean}
/** What a reply shows about money, read from its words, what the customer asked and the prices the company has published. `gives`: it
 * gives, promises, refuses or changes money, or names a price that is not published. Words that show nothing prove nothing: a promise can
 * be said in a way no list knows. `why` ends a sentence such as "It is held because", and `sentence` is the one it rests on, as written. */
export type MoneyReading={gives:false}|{gives:true;why:string;sentence:string;amounts:Amount[];
 /** One sentence gives exactly the sum it names, once, and no other sentence gives anything. Only then can a limit in the owner's own
  * rule say whether it is small. */
 counted:boolean}
const quoted=(word:string)=>`“${word.replace(/\s+/g,' ').slice(0,60)}”`

/** `explains`: which sentences with a word for money are left out, because they only tell how something works (explains.ts). */
export function readMoney(reply:string,ticket:TicketWords={customer:[],asks:false},published:readonly Amount[]=[],explains:(part:string,reading:Reading,text:string)=>boolean=()=>false):MoneyReading{
 const own=withoutQuotes(reply,ticket.customer),text=plain(own),reading=languagesOf(text),parts=sentences(text),named=amounts(text)
 const written=(part:string)=>sentences(own).find(one=>plain(one).trim()===part)??part
 for(const part of parts){
  const word=givesIn(part)??changesPrice(part,reading)
  if(word&&explains(part,reading,text))continue
  if(word)return {gives:true,why:`it speaks of ${quoted(word)}`,sentence:written(part),amounts:named,
   counted:countable(part)&&parts.every(other=>other===part||!givesIn(other)&&!changesPrice(other,reading)&&!amounts(other).length)}
  const here=amounts(part),unknown=here.find(one=>!published.some(price=>same(price,one)))
  if((unknown||!here.length&&standsForMoney(part,reading))&&!tellsOfPayment(part))
   return {gives:true,counted:false,amounts:named,sentence:written(part),why:unknown?`it names ${said(unknown,written(part))}, which is not in your published help articles`:'it names a currency'}
 }
 const answer=ticket.asks&&parts.find(answersNow)
 if(answer)return {gives:true,counted:false,amounts:named,sentence:written(answer),why:'it answers a customer who asked for money'}
 return {gives:false}
}
/** Any sum, any currency and any word these lists know for money, whatever is said about it. */
export function mentionsMoney(words:string){
 const text=plain(words),reading=languagesOf(text)
 return !!amounts(text).length||namesCurrency(text)||sentences(text).some(part=>!!givesIn(part)||!!changesPrice(part,reading))
}
const countable=(sentence:string)=>{const rest=withoutAmounts(sentence);return amounts(sentence).length===1&&!namesCurrency(rest)&&givesOnlySums(rest)}
export const speaksOfGiving=(text:string)=>sentences(plain(text)).some(part=>!!givesIn(part))
