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
 /** Answers the company gave to similar questions, looked up there and then, at most `limit`. */
 earlier(words:readonly string[],except:string,limit:number):Promise<DeskAnswer[]>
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
