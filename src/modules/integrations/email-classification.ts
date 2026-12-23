import {emailAddress} from './inbound-routing'

/**
 * Automatic-mail classification. A mark that says a machine answered (`automatic`)
 * means nobody waits: the mail stays on its ticket without reopening it. Any other
 * reason (a list or bulk mark alone, a no-reply sender, the words of a subject) may sit on
 * a person's mail, so that mail waits and counts like any other. HappyToHelp still
 * writes nothing on its own to mail with a reason: an AI reply or a notice could
 * answer a machine and start a reply loop.
 *
 * Every ingress keeps a bounded copy of the evidence the message carried (the
 * envelope sender, the header From, the subject and a fixed set of headers).
 * The classifier reads only that evidence and names every rule that matched.
 */

// Headers the classifier reads come first; the trailing threading headers are
// retained for inspection only and are the first dropped from stored evidence.
export const EVIDENCE_HEADERS=['auto-submitted','precedence','x-auto-response-suppress','list-id','list-unsubscribe','list-unsubscribe-post','x-autoreply','x-autorespond','return-path','authentication-results','received-spf','x-spam-flag','x-spam-score','x-zendesk-ticket-id','x-freshdesk-ticket-id','x-hs-conversation-id','x-helpscout-conversation-id','x-intercom-conversation-id','x-intercom-conversation','reply-to','message-id','in-reply-to','references'] as const
export type EvidenceHeader=typeof EVIDENCE_HEADERS[number]
/** `sender_verified` records whether the ingress verified the header From (DKIM, DMARC
 * or aligned SPF); the envelope sender is delivery metadata, never identity. `written` is the time a mailbox message
 * names itself, `sent` marks an answer the office wrote in the mailbox itself. */
export interface EmailEvidence {mail_from?:string;reply_candidate?:string;envelope_from:string;header_from:string|null;subject:string|null;headers:Partial<Record<EvidenceHeader,string>>;sender_verified?:boolean;mailbox_baseline?:boolean;written?:number;sent?:boolean;grant?:{recipient:string;token_hash:string}}
export interface EmailClassification {automatic:boolean;reasons:string[]}
/** SQL for a receipt whose sender earns nothing HappyToHelp writes on its own. */
export const unansweredMailSql=(receipt:string)=>`(${receipt}.automatic=1 OR json_valid(${receipt}.evidence_json) AND json_array_length(${receipt}.evidence_json,'$.reasons')>0)`
export type HeaderEntry={key:unknown;value:unknown}

const retained=new Set<string>(EVIDENCE_HEADERS)
// Control characters never reach stored evidence, so JSON escaping can at most
// double a value and the stored bound below always holds.
const bounded=(value:unknown,max:number)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,max):null

/** Evidence from header entries in receipt order; the first occurrence of a header wins. */
export function emailEvidence(input:{envelopeFrom:unknown;headerFrom:unknown;subject:unknown;headers:Iterable<HeaderEntry|null|undefined>}):EmailEvidence{
 const headers:EmailEvidence['headers']={}
 for(const header of input.headers){
  if(!header||typeof header.key!=='string')continue
  const key=header.key.trim().toLowerCase(),value=bounded(header.value,200)
  if(retained.has(key)&&value!==null&&!(key in headers))headers[key as EvidenceHeader]=value
 }
 return {envelope_from:bounded(input.envelopeFrom,320)||'',header_from:bounded(input.headerFrom,320),subject:bounded(input.subject,200),headers}
}

/** A raw header block (SendGrid Inbound Parse `headers`), with folded lines joined. */
export function headerBlockEntries(block:string):HeaderEntry[]{
 const entries:{key:string;value:string}[]=[]
 for(const line of block.slice(0,65536).split(/\r?\n/)){
  if(/^[ \t]/.test(line)){const last=entries.at(-1);if(last)last.value=`${last.value} ${line.trim()}`;continue}
  const separator=line.indexOf(':')
  if(separator>0)entries.push({key:line.slice(0,separator),value:line.slice(separator+1)})
 }
 return entries
}

/** The JSON gateway supplies headers as an object of name to string value. */
export function gatewayHeaderEntries(value:unknown):HeaderEntry[]{
 return value&&typeof value==='object'&&!Array.isArray(value)?Object.entries(value).map(([key,entry])=>({key,value:entry})):[]
}

/** Autoresponders prefix the original subject; customers write the same words inline. */
export const AUTOMATIC_SUBJECT=/^\s*(?:(?:re|fwd?|aw|wg)\s*:\s*)*(?:automatic reply|auto-?reply|out of (?:the )?office)\s*(?:[:\-–—(\[]|$)/i
/** How delivery reports begin. A customer writes "Delivery status" or "Returned mail: parcel 12" too, so these words and
 * those of NOTICE_SUBJECT say nothing on their own, only on mail that `sentByProgram` finds. */
const REPORT_SUBJECT=/^\s*(?:(?:re|fwd?|aw|wg)\s*:\s*)*(?:undeliverable|delivery status(?: notification)?|delivery failure|mail delivery failed|returned mail)\s*(?:[:\-–—(\[]|$)/i

/** Mailboxes that only programs write from, and the fixed subjects of receipts and payment notices. A forwarded or
 * answered one comes from a person. */
const NOTICE_SENDER=/^(?:receipts?|e-?receipts?|invoices?|statements?|notifications?|notify|alerts?|auto-?confirm|payment-?notifications?|billing-?notifications?)(?:\+.*)?$/
const NOTICE_SUBJECT=/^\s*(?:(?:your\s+)?(?:e-?)?(?:receipt|invoice|statement)\s+from\s|(?:payment|order)\s+(?:receipt|received|confirmation)\s*(?:[:#(\-–—]|$))/i

/** A program sends in its author's name from an address of its own, where bounces return. A person's mail program sends
 * from the author's own address, which a forward may rewrite (SRS, Gmail's `+caf_`). */
function sentByProgram(evidence:EmailEvidence){
 const address=(value:string)=>emailAddress(value)||value.trim().toLowerCase(),author=address(evidence.header_from??'')
 return [evidence.envelope_from,evidence.headers['return-path']].some(value=>value!==undefined&&address(value)!==author&&!/(?:^|\+)srs[01]?[=+-]|\+caf_=/i.test(value))
}

function senderReasons(value:string|null,reasons:Set<string>){
 const address=value?emailAddress(value)||value.trim().toLowerCase():''
 const local=address.split('@',1)[0]||''
 if(/^(?:mailer-daemon|postmaster)$/.test(local))reasons.add('mailer-daemon')
 if(/no[-_.]?reply|do[-_.]?not[-_.]?reply/.test(local))reasons.add('no-reply')
}

export function classifyInboundEmail(evidence:EmailEvidence):EmailClassification{
 const reasons=new Set<string>(),header=(name:EvidenceHeader)=>evidence.headers[name]?.trim().toLowerCase()
 const autoSubmitted=header('auto-submitted'),suppress=header('x-auto-response-suppress'),autoreply=header('x-autoreply')??header('x-autorespond'),precedence=header('precedence')??''
 if(autoSubmitted!==undefined&&autoSubmitted!=='no')reasons.add('auto-submitted')
 if(/(?:^|\s)(?:bulk|list|junk|auto_reply)(?:\s|$)/.test(precedence))reasons.add('precedence')
 if(suppress!==undefined&&suppress!=='none')reasons.add('x-auto-response-suppress')
 if(header('list-id')!==undefined)reasons.add('list-id')
 if(header('list-unsubscribe')!==undefined)reasons.add('list-unsubscribe')
 if(autoreply!==undefined&&autoreply!=='no')reasons.add('x-autoreply')
 senderReasons(evidence.envelope_from,reasons)
 senderReasons(evidence.header_from,reasons)
 const subject=evidence.subject??'',program=sentByProgram(evidence)
 if(AUTOMATIC_SUBJECT.test(subject)||program&&REPORT_SUBJECT.test(subject))reasons.add('subject')
 // Only the author's own address: a person's mail can pass through a provider's notification envelope.
 if(NOTICE_SENDER.test((evidence.header_from&&emailAddress(evidence.header_from)||'').split('@',1)[0])||program&&NOTICE_SUBJECT.test(subject))reasons.add('receipt-or-notice')
 // A null return path (`MAIL FROM:<>`) is how delivery reports and RFC 3834 auto-replies arrive.
 if(evidence.envelope_from===''||evidence.envelope_from==='<>'||header('return-path')==='<>')reasons.add('null-sender')
 // Lists and bulk senders add X-Auto-Response-Suppress to people's mail too.
 const list=reasons.has('list-id')||reasons.has('list-unsubscribe')||/(?:^|\s)(?:bulk|list|junk)(?:\s|$)/.test(precedence)
 // A bulk mark with one-click unsubscribe (RFC 8058) is a mailing. The programs that mark a person's
 // mail to a list as bulk are older than one-click, and today's lists say `list`.
 const mailing=/(?:^|\s)bulk(?:\s|$)/.test(precedence)&&/^list-unsubscribe\s*=\s*one-click$/.test(header('list-unsubscribe-post')??'')
 if(mailing)reasons.add('one-click-unsubscribe')
 const automatic=mailing||reasons.has('auto-submitted')||reasons.has('x-autoreply')||reasons.has('null-sender')||/(?:^|\s)auto_reply(?:\s|$)/.test(precedence)
  ||reasons.has('x-auto-response-suppress')&&!list||[evidence.envelope_from,evidence.header_from].some(value=>/(?:^|<)\s*mailer-daemon@/i.test(value??''))
 return {automatic,reasons:[...reasons]}
}
/** Whether marked mail answers something, as an absence notice does, rather than being
 * a machine's own notice (a report, an alert) that names no earlier mail. */
export function automaticAnswer(evidence:EmailEvidence){
 const headers=evidence.headers
 return /^\s*auto-replied/i.test(headers['auto-submitted']??'')||/auto_reply/i.test(headers.precedence??'')||(headers['x-autoreply']??headers['x-autorespond'])!==undefined||Boolean(headers['in-reply-to']||headers.references)
}

export const MAX_EVIDENCE_JSON=4000
/** Stored beside the claim. Oversized evidence loses retained headers from the end
 * of EVIDENCE_HEADERS (threading first), so what the classifier read survives longest. */
export function evidenceJson(evidence:EmailEvidence,classification:EmailClassification):string{
 const headers={...evidence.headers},serialize=()=>JSON.stringify({...evidence,headers,reasons:classification.reasons})
 let stored=serialize()
 for(let index=EVIDENCE_HEADERS.length-1;stored.length>MAX_EVIDENCE_JSON&&index>=0;index--){delete headers[EVIDENCE_HEADERS[index]];stored=serialize()}
 return stored
}
