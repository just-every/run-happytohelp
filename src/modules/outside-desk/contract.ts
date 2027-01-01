/** What HappyToHelp needs from a help desk that a company keeps. Everything above this file is written once against it: the look
 * for who waits, the agent's tools, the owner's page and the rule that nothing is written there twice. One vendor is one file
 * that fulfils it. */
export type Vendor='zendesk'|'freshdesk'
/** How a status participates in the saved queue. It cannot tell us who spoke or why the status changed. */
export type DeskStatus='open'|'paused'|'finished'
export type StatusSearch='open'|'pending'|'hold'
export const searchSize={freshdesk:30,zendesk:100}
export interface DeskTicket {
 /** What people there call it, and what its API takes. */
 number:string
 url:string
 subject:string
 status:DeskStatus
 /** The provider's own code. Keep Pending and Hold distinct, even when both pause a wait. */
 status_code:string|null
 /** Differs after every change to the ticket. A conditional write names it. */
 stamp:string
 opened_at:number
}
export interface DeskMessage {
 id:string
 /** Decided by the author's role in that desk, never by what the text says. */
 from:'customer'|'company'
 author:string|null
 /** Their number there, also where the desk does not give a name with it. */
 author_id:string|null
 /** The desk did not give enough information to attribute this message. */
 uncertain?:boolean
 public:boolean
 text:string
 at:number
 /** Freshdesk positively identified a private staff note. Neither a name nor the note text establishes this. */
 staffNote?:boolean
 /** Somebody changed it after it was written. Absent where the desk does not say so or lets nobody do it. */
 edited?:boolean
}
/** The newest messages, oldest first. `cut`: there are older ones. */
export interface DeskThread {ticket:DeskTicket;customer:{name:string|null;email:string|null};messages:DeskMessage[];cut:boolean
 /** Positive evidence of a direct public request, used only for the owner's money reply choice. */
 directRequester?:string
 /** Ticket participants can disqualify a staff reviewer, never nominate one. */
 separateFromCustomer?:(person:DeskReviewer)=>boolean}
/** `question` is the customer's first message and `answer` the company's last. `all_answers` holds every public one of the company in
 * order, each with what the customer wrote since the one before. `older_answers`: the ticket has older messages that were not read.
 * `customer_wrote_since`: the customer had the last word, so that answer may not have settled it. */
export interface DeskAnswer {number:string;url:string;subject:string;status:DeskStatus;question:string;answer:string;answered_at:number;customer_wrote_since:boolean;older_answers:boolean
 all_answers:{asked:string|null;answer:string;author:string|null;author_id:string|null;at:number}[]}
/** What a search for earlier answers looked at, so that nothing found is not taken for never answered. */
export interface DeskCoverage {
 /** Where the words were looked for, and which of them. */
 words_in:'first_messages'|'whole_tickets'
 words:string[]
 /** Tickets compared here, and the last change of the oldest that could be among them. Null: the desk searches all. A ticket that is
  * not finished counts wherever the company has answered on it. */
 compared:number|null
 since:number|null
 /** Tickets with one of the words, or with all of them where the desk itself searches. */
 matched:number
 /** Whether the customer's own tickets were looked for: `unknown` when the desk names nobody by number on this ticket. */
 customer:'searched'|'unknown'|'refused'
 customer_since:number|null
 customer_tickets:number|null
 customer_not_shown:{number:string;subject:string;why:'not_opened'|'no_public_answer'|'not_readable'}[]
 /** Tickets that changed last and hold an answer of the company, without those above. Words are compared here, not what they mean, so
  * whoever can read may find the same matter in other words. */
 answered_lately:{number:string;subject:string;asked:string;status:DeskStatus}[]
 /** Tickets that were opened and give no answer: nobody answered in public, or they cannot be read. */
 left_out:number
}
/** What somebody of the company wrote to colleagues on another ticket. `id` and `edited` as in a message. */
export interface DeskNote {number:string;url:string;subject:string;status:DeskStatus;id:string;note:string;author:string|null;author_id:string|null;at:number;edited:boolean}
/** What to look for. `never`: numbers of tickets that may not be opened. `corrected`: those on which a person changed or replaced a draft. */
export interface DeskSearch {words:readonly string[];current:string;never:readonly string[];corrected:readonly string[]}
/** `same_customer`: the desk has the same person's number on both tickets. Null when that was not compared. `notes`: every private note on
 * the tickets that were opened, HappyToHelp's own among them. */
export interface DeskFound {answers:(DeskAnswer&{same_customer:boolean|null})[];notes:(DeskNote&{same_customer:boolean|null})[];coverage:DeskCoverage}
/** The most requests a search makes, so that one run on Cloudflare's free plan has a few left. */
export const searchUntil=45
/** Requested with a new public reply. Never inferred from the words. */
export type AfterAnswer='solved'|'pending'|'open'
export interface DeskWrite {
 text:string
 public:boolean
 /** Only for a new private note. Resolved from the desk's staff directory on this call. */
 notify?:string
 /** The person there in whose name a public answer goes. Null: the account that connected. */
 author:string|null
 /** The ticket as it was read. A desk with conditional writes refuses when anything changed since. */
 stamp:string
 /** Ours alone, for finding this write again. */
 marker:string
 /** Only with a public answer. Without it the desk's own rules decide, as before. */
 then?:AfterAnswer
}
/** `changed`: the desk refused because the ticket moved. `refused`: it will never take this. `lost`: nobody knows. */
export type DeskWritten={state:'done';id:string}|{state:'changed'}|{state:'refused';status:number}|{state:'lost'}
/** One indexed page. A missing or malformed response is not an empty search. */
export function statusPage(found:any,size:number,ticket:(row:any)=>DeskTicket){
 const total=found?.total??found?.count,rows=found?.results
 if(!Number.isSafeInteger(total)||total<0||!Array.isArray(rows)||rows.length>size||rows.some(row=>!Number.isSafeInteger(row?.id)||row.id<=0))throw new DeskError('desk_unreachable')
 return {total:total as number,tickets:(rows as any[]).map(ticket)}
}
/** Both searches stop at ten pages. Keep only ticket summaries, once per number. A moving search can repeat a row
 * or end early, so count distinct results actually listed. A failed page leaves the previous look intact. */
export async function openPages(size:number,page:OutsideDesk['search'],room:()=>boolean){
 const listed=new Map<string,DeskTicket>()
 let total=0
 for(let n=1;n<=10;n++){
  const {total:count,tickets:rows}=await page('open',n)
  total=Math.max(total,count)
  for(const row of rows)listed.set(row.number,row)
  if(n*size>=total||rows.length<size||!room())break
 }
 return {tickets:[...listed.values()],total}
}
export interface DeskPerson {id:string;name:string}
export interface DeskReviewer extends DeskPerson {email:string}
/** `hidden`: tickets that the desk refuses to this account, such as one that went to a group its person is not in. What becomes of them
 * nobody here can know. One that is gone is in neither. */
export interface DeskNow {tickets:Map<string,DeskTicket>;hidden:Set<string>}
export interface OutsideDesk {
 /** Supports conditional updates. An uncertain public reply is never repeated. */
 readonly conditional:boolean
 /** One page, for a person looking beyond the saved queue. */
 search(status:StatusSearch,page:number):Promise<{tickets:DeskTicket[];total:number}>
 /** Open tickets the connected account can find, and the search total. Leave room for a thread and for named tickets. */
 waiting(until:number):Promise<{tickets:DeskTicket[];total:number}>
 /** The tickets of any status that changed since, the last one first, from the desk's own list and not from its search, which learns
  * of a change some minutes late. `since` in the answer: everything from then on is in it, later than asked when more changed than it holds. */
 changed(since:number):Promise<{tickets:DeskTicket[];since:number}>
 /** What became of these, at most `many` at once. */
 readonly many:number
 /** The most requests that reading one thread, or finding one lost write, takes. */
 readonly dear:number
 /** Requests made so far. One run on Cloudflare's free plan has 50. */
 spent():number
 /** How much of the account's allowance for this minute was left at the last answer, from 0 to 1. Its other apps live on it too. */
 left():number
 now(numbers:readonly string[]):Promise<DeskNow>
 /** A timer can rule out a start from status alone. Omit the conversation in that case. */
 read(number:string,options?:{openOnly:boolean}):Promise<DeskThread|null>
 /** Public answers of the company on other tickets, finished or not, looked up there and then, by the words and where the desk can
  * tell also the last ones of the customer of `current`, and what colleagues noted there. earlier.ts chooses how many. */
 earlier(search:DeskSearch):Promise<DeskFound>
 /** An exact requester lookup on a kept Freshdesk. */
 customerHistory?:import('./freshdesk-history').CustomerHistory
 write(number:string,write:DeskWrite):Promise<DeskWritten>
 /** Freshdesk's separate status change or a guarded reopen after a customer reply. Never includes words. */
 setStatus(ticket:DeskTicket,status:AfterAnswer):Promise<'accepted'|'refused'|'unknown'>
 /** Takes away a private note of the connected account, for good. Null where the desk has nothing of the kind. Asked again, it is `gone`. */
 readonly remove:((id:string)=>Promise<'gone'|'refused'|'lost'>)|null
 /** Asks the desk whether a write whose answer was lost is there. `after`: the newest message before it. */
 find(number:string,write:Pick<DeskWrite,'text'|'public'|'marker'|'author'>,after:string):Promise<string|null>
 /** Whose key this is. Both desks tell that to every agent. */
 self():Promise<DeskPerson>
 /** The people there in whose name an answer can go, the connected account first. `alone`: the desk does not list the others for this
  * account. That is no failure: Freshdesk lists them only for an administrator. */
 people():Promise<{people:DeskPerson[];alone:boolean}>
 /** Other staff with verified addresses and access to all tickets. Null if the directory is unavailable to this key. */
 reviewers?:()=>Promise<DeskReviewer[]|null>
 /** Minutes from opening to the first public answer, for up to 100 of the newest tickets opened from `from` up to `to`. */
 firstAnswers(from:number,to:number):Promise<number[]>
}
/** `code` is for people and agents to act on; `retryAfter` in seconds when the desk asked for a pause. */
export class DeskError extends Error {
 constructor(public code:'desk_unreachable'|'desk_reconnect'|'desk_busy'|'desk_refused'|'desk_too_long',public status?:number,public retryAfter?:number){super(code)}
}
/** One ticket that this account may not read, or that is too long to read, does not hold up the others. */
export async function readable<T>(ask:()=>Promise<T>){
 try{return await ask()}catch(error){if(error instanceof DeskError&&(error.code==='desk_refused'||error.code==='desk_too_long'))return undefined;throw error}
}
/** The person whose key it is and, where the desk lists them for that person, the others. Only a refusal of that list means `alone`: an
 * outage stays one. */
export async function peopleOf(self:()=>Promise<DeskPerson>,others:()=>Promise<DeskPerson[]>){
 const [own,staff]=await Promise.all([self(),others().catch(error=>{if(isDenied(error))return null;throw error})])
 return {people:[own,...(staff??[]).filter(({id})=>id!==own.id)],alone:staff===null}
}
/** The desk knows the key and does not let its person do or see this. */
export const isDenied=(error:unknown)=>error instanceof DeskError&&error.code==='desk_refused'&&error.status===403
