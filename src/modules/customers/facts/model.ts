import {hashToken} from '../../../platform/auth'

/** What another tool said about a customer: a payment arrived, a parcel left, a booking exists.
 * It is that tool's word at `as_of`, never proof and never an instruction. Recording one sends nothing.
 *
 * A fact is one row of context_tracked_events. Its id comes from the source and that tool's own
 * reference, so saying it again finds the same row. `subject_id` is the customer somebody named, or
 * the address the tool gave, which counts only while the customer's mailbox is proven (read.ts). */
export const FACT_TYPE='CUSTOMER_FACT'
export const suggestedKinds=['payment','refund','invoice','order','shipment','booking','subscription','promise'] as const
export const maxFacts=100

export interface FactInput {
 kind:string;text:string;amount?:string;currency?:string;happened_at:string;due?:string;as_of?:string
 source:string;reference:string;link?:string;customer?:string;email?:string;customer_knows?:boolean
}
export interface Told {at:number;message_id:string|null}
/** The stored payload. It names no teammate or agent: the operation record keeps who recorded it. */
export interface Fact {
 kind:string;text:string;amount:string|null;currency:string|null;happened_at:string;due:string|null;as_of:number
 source:string;reference:string;link:string|null;email:string|null;version:number;told:Told|null
}
export interface Stored {subject:string;fact:Fact|null}
export type Outcome='recorded'|'updated'|'unchanged'|'older'|'other_kind'|'erased'|'customer_unavailable'

const DAY=86400000
const addressPrefix='address:'
export const addressSubject=(email:string|null)=>addressPrefix+(email??'')
export const isAddressSubject=(subject:string)=>subject.startsWith(addressPrefix)
/** An erased fact keeps only its id, so the same reference sent again does not bring the person back. */
export const ERASED_SUBJECT='erased'

export const factPrefix=(projectId:string)=>`fact:${projectId}:`
export const factKey=async(source:string,reference:string)=>(await hashToken(JSON.stringify([source.trim().toLowerCase(),reference.trim()]))).slice(0,32)
/** The version travels in the id, so telling or changing a fact that has moved on is refused. */
export const factId=(key:string,version:number)=>`${key}.${version}`
export function parseFactId(id:string){
 const match=/^([0-9a-f]{32})\.([1-9]\d{0,8})$/.exec(id)
 return match&&{key:match[1],version:Number(match[2])}
}

const dateOnly=/^\d{4}-\d{2}-\d{2}$/,dateTime=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/
function when(value:string,field:string){
 const time=dateOnly.test(value)||dateTime.test(value)?Date.parse(value):NaN
 // Date.parse rolls 31 February over; a real date reads back the same.
 if(!Number.isFinite(time)||new Date(Date.parse(value.slice(0,10))).toISOString().slice(0,10)!==value.slice(0,10))throw new Error(`${field} must be a date such as 2026-03-31, or a date and time with a zone`)
 return time
}
const line=(value:string|undefined,field:string)=>{
 const text=value?.trim()
 if(!text||/[\u0000-\u001f\u007f]/.test(text))throw new Error(`${field} must be one line of text`)
 return text
}

/** Refuses a fact with a plain reason. The door's schema has already checked types and lengths. */
export function normalized(input:FactInput,now:number):Omit<Fact,'version'>{
 const happened=when(input.happened_at,'happened_at'),asOf=input.as_of===undefined?happened:when(input.as_of,'as_of')
 // A date can already be tomorrow elsewhere. Anything later would block every later update.
 for(const [field,time] of [['happened_at',happened],['as_of',asOf]] as const)if(time>now+DAY)throw new Error(`${field} is in the future. Put a coming date in due`)
 if(input.due!==undefined)when(input.due,'due')
 if((input.amount===undefined)!==(input.currency===undefined))throw new Error('Give amount and currency together')
 let link:string|null=null
 if(input.link!==undefined){
  let url:URL|undefined
  try{url=new URL(input.link)}catch{}
  if(url?.protocol!=='https:'||url.username||url.password)throw new Error('link must be an https address')
  link=url.href
 }
 return {kind:input.kind,text:line(input.text,'text'),amount:input.amount??null,currency:input.currency??null,happened_at:input.happened_at,due:input.due??null,as_of:asOf,
  source:line(input.source,'source'),reference:line(input.reference,'reference'),link,email:input.email?.trim().toLowerCase()||null,
  told:input.customer_knows?{at:now,message_id:null}:null}
}

/** What a customer would be told. A change here makes it news again. */
const said=(fact:Omit<Fact,'version'>)=>JSON.stringify([fact.text,fact.amount===null?null:Number(fact.amount),fact.currency,fact.due])
const seen=(fact:Omit<Fact,'version'>)=>JSON.stringify([said(fact),fact.happened_at,fact.link,fact.email])

/** `subject` is the customer the caller named, already checked, or null when it only gave an address or nothing. */
export function plan(stored:Stored|undefined,input:Omit<Fact,'version'>,subject:string|null):{outcome:Outcome;next:Stored|null}{
 const given=subject??addressSubject(input.email)
 if(!stored)return {outcome:'recorded',next:{subject:given,fact:{...input,version:1}}}
 const old=stored.fact
 if(!old)return {outcome:'erased',next:null}
 if(old.kind!==input.kind)return {outcome:'other_kind',next:null}
 if(input.as_of<old.as_of)return {outcome:'older',next:null}
 const email=input.email??old.email
 // Somebody's explicit choice of customer stays until the tool names another address or customer.
 const keeps=subject===null&&(input.email===null||input.email===old.email||!isAddressSubject(stored.subject)&&old.email===null)
 const changed=said(old)!==said(input),fact:Fact={...input,email,version:old.version+(changed?1:0),told:input.told?(changed?input.told:old.told??input.told):changed?null:old.told}
 const next={subject:keeps?stored.subject:given,fact}
 const same=next.subject===stored.subject&&seen(old)===seen(fact)&&Boolean(old.told)===Boolean(fact.told)
 return {outcome:same?'unchanged':'updated',next}
}
