import type {Thread} from './mail'

/** How far back a first look goes. */
export const LOOK_DAYS=30
/** What a mailbox says at one look. `seen` stays the same until something in it changes. `whole` says that every exchange
 * of the days looked at is here, so one that is missing has left the inbox. `cut` says that only the newest messages were
 * looked at. `more` says that the next look goes on. */
export interface Look {seen:string;threads:Thread[];leftOut:number;whole?:boolean;cut?:boolean;more?:boolean}
/** The words of one message and the names of its files, which stay in the mailbox. */
export interface Body {text:string;files:string[];cut:boolean}
export interface MailboxReader {
 /** Null when nothing changed since `seen`. `since` is the oldest day to look at. */
 look(seen:string|undefined,since:number):Promise<Look|null>
 /** The earlier messages these ones name that lie outside the days looked at. */
 earlier(thread:Thread):Promise<Thread>
 bodies(refs:string[]):Promise<Map<string,Body>>
}
