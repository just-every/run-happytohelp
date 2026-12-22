import type {Checked,Written} from './compare'
import type {DraftSources,Place} from './read'

/** The same words for the agent, the approval page and the page before switching on. They say where something is
 * written. They never say that it is true, and the customer's own claim is called the customer's. */
export const explanation='Dates, amounts, numbers and payments in this message, and where each is written down. A record can be wrong too. Nothing here stops the message.'
export const nothingToCheck='This message names no date, amount, order number or payment.'
export const heading=({state}:Pick<Checked,'state'>)=>state==='record'?'Written down in':state==='customer_only'?'Only the customer says this':'No record found'
export const otherHeading=({kind,says_something_else:other}:{kind:Checked['kind'];says_something_else:readonly Pick<Written,'from'>[]})=>kind==='number'?'A record has a number like it'
 :other.every(item=>item.from==='customer_message')?'The customer says something else':'A record says something else'
const names={payment:'Payment',refund:'Refund'} as const
export const nameOf=({kind,text}:Pick<Checked,'kind'|'text'>)=>kind==='payment'||kind==='refund'?names[kind]:text
/** A payment is a whole sentence, so it is shown beside its short name. */
export const statementOf=({kind,text}:Pick<Checked,'kind'|'text'>)=>kind==='payment'||kind==='refund'?text:null
const places:Record<Place,string>={facts:'what other tools recorded about the customer',messages:'the messages in this conversation',customer_details:'the customer’s details',articles:'help articles'}
export const notLookedIn=(list:readonly Place[])=>list.length?`Not looked in, because you may not open it here: ${list.map(place=>places[place]).join(', ')}.`:''
export const moreItems=(more:number)=>more?`${more} more ${more===1?'detail is':'details are'} not listed.`:''

/** One line for each thing that is on no record, is only the customer's word, or is contradicted. */
export function doubts(items:readonly (Pick<Checked,'text'|'kind'|'state'>&{says_something_else:readonly {from:Written['from'];label:string;quote?:string|null}[]})[]){
 return items.flatMap(item=>{
  const [first]=item.says_something_else
  if(item.state==='record'&&!first)return []
  return [`“${statementOf(item)??nameOf(item)}”: ${[item.state==='record'?'written down':heading(item).toLowerCase(),...first?[`${otherHeading(item).toLowerCase()} (${first.label}${first.quote?`: ${first.quote}`:''})`]:[]].join('; ')}.`]
 })
}
