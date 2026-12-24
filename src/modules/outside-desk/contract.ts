/** What HappyToHelp needs from a help desk that a company keeps. Everything above this file is written once against it: the look
 * for who waits, the agent's tools, the owner's page and the rule that nothing is written there twice. One vendor is one file
 * that fulfils it. */
export type Vendor='zendesk'|'freshdesk'
/** `open`: waits for the company or nobody has answered yet. `paused`: waits for the customer or for somebody else. */
export type DeskStatus='open'|'paused'|'finished'
export interface DeskTicket {
 /** What people there call it, and what its API takes. */
 number:string
 url:string
 subject:string
 status:DeskStatus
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
 public:boolean
 text:string
 at:number
}
/** The newest messages, oldest first. `cut`: there are older ones. */
export interface DeskThread {ticket:DeskTicket;customer:{name:string|null;email:string|null};messages:DeskMessage[];cut:boolean}
/** `question` is the customer's first message and `answer` the company's last. `all_answers` holds every public one of the company in
 * order, each with what the customer wrote since the one before. `older_answers`: the ticket has older messages that were not read. */
export interface DeskAnswer {number:string;url:string;subject:string;question:string;answer:string;answered_at:number;older_answers:boolean
 all_answers:{asked:string|null;answer:string;author:string|null;author_id:string|null;at:number}[]}
/** What a search for earlier answers looked at, so that nothing found is not taken for never answered. */
export interface DeskCoverage {
 /** Where the words were looked for, and which of them. */
 words_in:'subjects'|'whole_tickets'
 words:string[]
 /** Finished tickets whose subjects were compared, and the last change of the oldest that could be among them. Null: the desk searches all. */
 compared:number|null
 since:number|null
 /** Finished tickets with one of the words, or with all of them where the desk itself searches. */
 matched:number
 /** Whether the customer's own finished tickets were looked for: `unknown` when the desk names nobody by number on this ticket. */
 customer:'searched'|'unknown'|'refused'|'not_searched'
 customer_since:number|null
 customer_finished:number|null
 customer_not_shown:{number:string;subject:string;why:'not_opened'|'no_public_answer'|'not_readable'}[]
 /** Tickets that were opened and give no answer: nobody answered in public, or they cannot be read. */
 left_out:number
}
/** `same_customer`: the desk has the same person's number on both tickets. Null when that was not compared. */
export interface DeskFound {answers:(DeskAnswer&{same_customer:boolean|null})[];coverage:DeskCoverage}
export interface DeskWrite {
 text:string
 public:boolean
 /** The person there in whose name a public answer goes. Null: the account that connected. */
 author:string|null
 /** The ticket as it was read. A desk with conditional writes refuses when anything changed since. */
 stamp:string
 /** Ours alone, for finding this write again. */
 marker:string
}
/** `changed`: the desk refused because the ticket moved. `refused`: it will never take this. `lost`: nobody knows. */
export type DeskWritten={state:'done';id:string}|{state:'changed'}|{state:'refused';status:number}|{state:'lost'}
/** One look lists this many open tickets. A desk can have more. */
export const LISTED=100
export interface OutsideDesk {
 /** True when a write repeated with the same stamp cannot land twice. Only then is a lost one sent again. */
 readonly conditional:boolean
 /** Open tickets, the last changed first, at most `LISTED`, and how many there are in all. */
 waiting():Promise<{tickets:DeskTicket[];total:number}>
 /** What became of these, at most `many` at once. One that is gone is absent. */
 readonly many:number
 /** The most requests that reading one thread, or finding one lost write, takes. */
 readonly dear:number
 /** Requests made so far. One run on Cloudflare's free plan has 50. */
 spent():number
 now(numbers:readonly string[]):Promise<Map<string,DeskTicket>>
 read(number:string):Promise<DeskThread|null>
 /** Public answers on finished tickets, looked up there and then: at most `limit` by the words, and where the desk can tell, the
  * last ones of the customer of `except`, together at most one more than `limit`. */
 earlier(words:readonly string[],except:string,limit:number):Promise<DeskFound>
 write(number:string,write:DeskWrite):Promise<DeskWritten>
 /** Asks the desk whether a write whose answer was lost is there. `after`: the newest message before it. */
 find(number:string,write:Pick<DeskWrite,'text'|'public'|'marker'>,after:string):Promise<string|null>
 /** The people there in whose name an answer can go. The connected account comes first. */
 people():Promise<{id:string;name:string}[]>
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
