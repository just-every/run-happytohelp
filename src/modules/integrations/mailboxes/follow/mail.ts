import {companyDomain} from '../../../identity/workspace-defaults'
import {classifyInboundEmail,emailEvidence,type HeaderEntry} from '../../email-classification'
import {emailAddress} from '../../inbound-routing'

/** One message as its headers describe it. `ref` is how its mailbox finds it again. */
export interface Mail {ref:string;id:string;related:string[];at:number;from:{name:string;email:string}|null;to:string[];subject:string;ours:boolean;machine:boolean;inbox:boolean;answered:boolean}
/** The messages of one exchange that are in the mailbox, oldest first, without those a machine wrote. */
export interface Thread {mails:Mail[];waits:boolean}
export interface MailHeaders {ref:string;received:number;entries:{key:string;value:string}[];sent:boolean;inbox:boolean;answered:boolean}

/** All that is read of a message before it is known whether anybody waits on it. */
export const READ_HEADERS=['from','to','cc','reply-to','subject','date','message-id','in-reply-to','references','return-path','auto-submitted','precedence','x-auto-response-suppress','x-autoreply','x-autorespond','list-id','list-unsubscribe','list-unsubscribe-post']
const ids=(value:string|undefined)=>value?.match(/<[^<>\s]+>/g)??[]
/** RFC 2047 words, as names and subjects carry them. */
export function words(value:string){return value.replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?)/gi,'$1').replace(/=\?([^?*]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi,(whole,charset,kind,text)=>{
 try{return new TextDecoder(charset).decode(kind.toLowerCase()==='b'?Uint8Array.from(atob(text),c=>c.charCodeAt(0)):Uint8Array.from(text.replace(/_/g,' ').replace(/=([0-9a-f]{2})/gi,(_:string,hex:string)=>String.fromCharCode(parseInt(hex,16))),(c:string)=>c.charCodeAt(0)))}catch{return whole}
})}
function person(value:string|undefined){
 const email=value&&emailAddress(value);if(!email)return null
 const name=words((value.match(/^\s*(.*?)\s*<[^<>]*>\s*$/)?.[1]??'').replace(/^"(.*)"$/,'$1').replace(/\\(.)/g,'$1')).trim()
 return {name:name.slice(0,200)||email,email}
}

/** Reads one message's headers. `own` are the mailbox's own addresses. */
export function readMail(head:MailHeaders,own:ReadonlySet<string>,now:number):Mail{
 const header=(name:string)=>head.entries.find(entry=>entry.key.toLowerCase()===name)?.value.trim(),from=person(header('from')),reply=person(header('reply-to'))
 // The words of a subject prove no program: a customer writes "Invoice from May is wrong" too.
 const evidence=emailEvidence({envelopeFrom:from?.email??'unknown',headerFrom:from?.email,subject:null,headers:head.entries as HeaderEntry[]}),{automatic,reasons}=classifyInboundEmail(evidence)
 const to=[header('to'),header('cc')].flatMap(value=>value?.toLowerCase().match(/[^\s<>,;:"()]+@[^\s<>,;:"()]+/g)??[]),related=[...new Set([...ids(header('references')),...ids(header('in-reply-to'))])]
 // A site's contact form can write from the mailbox to itself, and may lie among the sent mail.
 const toItself=!!from&&own.has(from.email)&&!related.length&&to.length>0&&to.every(email=>own.has(email)),sent=head.sent&&!toItself
 // A contact form, or a group that passes mail on, writes from its own address and names the customer in Reply-To.
 const behind=!sent&&from&&reply&&reply.email!==from.email&&!own.has(reply.email)&&(own.has(from.email)||reasons.includes('no-reply')||sameCompany(from.email,own))
 const written=Date.parse(header('date')??''),at=Number.isSafeInteger(written)&&written>0&&written<=now?written:Math.min(head.received,now)
 return {ref:head.ref,id:ids(header('message-id'))[0]??`<${head.ref}>`,related,at,to,
  from:behind?{...reply,name:reply.name===reply.email&&from.name!==from.email?from.name:reply.name}:from,subject:words(header('subject')??'').trim().slice(0,500)||'(No subject)',
  ours:sent||!behind&&!toItself&&!!from&&own.has(from.email),
  // A mailing with one-click unsubscribe, a notice nobody can answer and our own absence notice are written by programs.
  // A group that passes a customer's mail on marks it as a list.
  machine:sent?reasons.some(reason=>['auto-submitted','x-autoreply'].includes(reason)):!from||automatic||header('list-unsubscribe-post')!==undefined&&!/\blist\b/i.test(header('precedence')??'')||!behind&&reasons.some(reason=>['no-reply','receipt-or-notice'].includes(reason)),inbox:head.inbox,answered:head.answered}
}
/** The business gave this customer an answer, and nobody waits any more. */
export const wasAnswered=({mails,waits}:Thread)=>{const asked=mails.findIndex(mail=>!mail.ours);return !waits&&asked>=0&&mails.slice(asked).some(mail=>mail.ours)}
const sameCompany=(email:string,own:ReadonlySet<string>)=>{const domain=companyDomain(email);return !!domain&&[...own].some(address=>companyDomain(address)===domain)}

/** How mail programs begin the subject of a message that is passed on. */
const PASSED_ON=/^\s*(?:fwd?|wg|tr|rv|enc|i|vs|vb|pd|doorst)\s*:/i

/** Puts messages that name each other together and says which exchange still waits: its customer wrote last, that message
 * still lies in the inbox, and no mail program marked it as answered. `grouped` says instead what a message belongs to. */
export function threadsOf(mails:Mail[],own:ReadonlySet<string>,grouped?:(mail:Mail)=>string|string[]):Thread[]{
 const parent=new Map<string,string>(),root=(id:string):string=>{let at=id;while(parent.get(at)!==undefined&&parent.get(at)!==at)at=parent.get(at)!;if(at!==id)parent.set(id,at);return at}
 for(const mail of mails)for(const id of [mail.id,...grouped?[grouped(mail)].flat():mail.related]){const a=root(mail.id),b=root(id);if(a!==b)parent.set(b,a)}
 const threads=new Map<string,Map<string,Mail>>()
 for(const mail of mails){
  if(mail.machine)continue
  const key=root(mail.id),thread=threads.get(key)??new Map<string,Mail>(),twice=thread.get(mail.id);threads.set(key,thread)
  // The same message can lie in the inbox and in the sent mail.
  thread.set(mail.id,twice?{...twice,ours:twice.ours||mail.ours,inbox:twice.inbox||mail.inbox,answered:twice.answered||mail.answered}:mail)
 }
 return [...threads.values()].map(thread=>{
  // Colleagues who write to somebody outside answer for the business, from whichever address.
  const customers=new Set([...thread.values()].filter(mail=>!mail.ours&&!sameCompany(mail.from!.email,own)).map(mail=>mail.from!.email)),outside=customers.size>0
  // What the business passes on or says among itself reaches no customer, so it answers nobody.
  const aside=(mail:Mail)=>mail.ours&&mail.to.length>0&&(mail.to.every(email=>own.has(email)||sameCompany(email,own))||PASSED_ON.test(mail.subject)&&!mail.to.some(email=>customers.has(email)))
  // A clock can be wrong. A message that names another was written after it.
  const times=new Map<string,number>(),written=(mail:Mail):number=>{
   const known=times.get(mail.id);if(known!==undefined)return known
   times.set(mail.id,mail.at)
   const at=Math.max(mail.at,...mail.related.flatMap(id=>thread.has(id)&&id!==mail.id?[written(thread.get(id)!)+1]:[]));times.set(mail.id,at);return at
  }
  const sorted=[...thread.values()].map(mail=>outside&&!mail.ours&&sameCompany(mail.from!.email,own)?{...mail,ours:true}:mail).filter(mail=>!outside||!aside(mail)).map(mail=>({...mail,at:written(mail)})).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id)),last=sorted.at(-1)!
  return {mails:sorted,waits:!last.ours&&last.inbox&&!last.answered}
 })
}
