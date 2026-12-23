import type {Env} from '../../../platform/env'
import {bearer,providerBytes,providerJson,graphPageUrl,unbase64,MIME_LIMIT,MailboxProviderError,MailboxResponseTooLarge} from './http'
import {accessToken} from './oauth-provider'
import {examineFolder,ImapRejection,openImap,type ImapSession} from './socket'
import {readCredential} from './store'
import {day,sentFolder} from './follow/imap'
import type {MailboxRow,ImapCredential,MailPlace} from './types'
/** `sent` is the position in the sent mail, where people's own answers lie. Gmail tells of both in one history. */
export type Cursor=
 | {kind:'gmail-backfill';baseline:string;page?:string}
 | {kind:'gmail-history';historyId:string;page?:string;sent?:1}
 | {kind:'graph';url:string;sent?:string}
 | {kind:'imap';uidValidity:string;lastUid:number;sent?:SentPosition}
interface SentPosition {folder:string;uidValidity:string;lastUid:number}
/** `caughtUp`: everything that lies in the Inbox has been listed, whatever is left of the sent mail. */
export interface SyncPage {cursor:Cursor;more:boolean;caughtUp:boolean}
/** `inboxOnly`: leave out what has left the Inbox since. Microsoft and IMAP list only what is in it.
 * `since`: how far back sent mail is read when it is read for the first time. */
export interface PageOptions {inboxOnly:boolean;since:number}
type Admit=(id:string,load:()=>Promise<Uint8Array>,place?:MailPlace)=>Promise<void>
interface Listed {id:string;at:number|null;place?:MailPlace}
export class BackfillRequired extends Error {}
/** The message is not in the Inbox any more, so nobody is asked to look at it. */
export class NotInInbox extends Error {}

interface GmailMessage {id:string;threadId?:string;labelIds?:string[];internalDate?:string}
const gmail='https://gmail.googleapis.com/gmail/v1/users/me'
/** Where a message lies, or null when it concerns nobody here: a draft, junk, or filed away by a rule. */
function gmailPlace({id,labelIds=[],internalDate}:GmailMessage):Listed|null{
 const inbox=labelIds.includes('INBOX'),sent=labelIds.includes('SENT')
 return labelIds.includes('DRAFT')||!inbox&&!sent?null:{id,at:Number(internalDate)||null,...(sent?{place:inbox?'both' as const:'sent' as const}:{})}
}
export async function gmailPage(env:Env,row:MailboxRow,cursor:Cursor|null,admit:Admit,{inboxOnly}:PageOptions):Promise<SyncPage>{
 const token=await accessToken(env,row),headers=bearer(token)
 if(cursor&&cursor.kind!=='gmail-backfill'&&cursor.kind!=='gmail-history')throw new Error('Invalid Gmail cursor')
 if(!cursor){const profile=await providerJson(`${gmail}/profile`,{headers});if(typeof profile.historyId!=='string')throw new Error('Gmail omitted history cursor');cursor={kind:'gmail-backfill',baseline:profile.historyId}}
 let found:Listed[],page:string|undefined,next:Cursor
 if(cursor.kind==='gmail-backfill'){
  const params=new URLSearchParams({maxResults:'20',labelIds:'INBOX',...(cursor.page?{pageToken:cursor.page}:{})})
  const result=await providerJson(`${gmail}/messages?${params}`,{headers})
  // Gmail lists the newest first.
  found=await gmailExchanges(headers,(result.messages||[]).reverse(),admit);page=result.nextPageToken
  next=page?{...cursor,page}:{kind:'gmail-history',historyId:cursor.baseline,sent:1}
 }else{
  // Mail arrives in the Inbox, or is put there later: a filter had archived it, or it was no junk after all.
  // A page token belongs to the question it was given for. Earlier versions asked for the Inbox alone.
  const pageToken=cursor.sent&&cursor.page
  const params=new URLSearchParams({startHistoryId:cursor.historyId,maxResults:'100',...(pageToken?{pageToken}:{})})
  for(const kind of ['messageAdded','labelAdded'])params.append('historyTypes',kind)
  const result=await providerJson(`${gmail}/history?${params}`,{headers}).catch(error=>{if(error instanceof MailboxProviderError&&error.status===404)throw new BackfillRequired('Gmail history expired');throw error})
  found=(result.history||[]).flatMap((h:any)=>[...(h.messagesAdded||[]),...(h.labelsAdded||[]).filter((a:any)=>a.labelIds?.includes('INBOX'))].flatMap((a:any)=>a.message?.id?gmailPlace(a.message)??[]:[]))
  page=result.nextPageToken
  if(typeof result.historyId!=='string')throw new Error('Gmail omitted history cursor')
  next=page?{...cursor,page,sent:1}:{kind:'gmail-history',historyId:result.historyId,sent:1}
 }
 const listed=[...new Map(found.map(message=>[message.id,message])).values()]
 if(listed.length>2000)throw new Error('Mailbox page exceeds message limit')
 for(const {id,place} of listed){if(typeof id!=='string'||id.length>512)throw new Error('Invalid Gmail message identity');await admit(id,()=>gmailMessage(token,id,inboxOnly&&!place),place)}
 return {cursor:next,more:Boolean(page)||next.kind==='gmail-backfill',caughtUp:!page}
}
/** The whole exchanges of the Inbox messages a page lists, in the order they were written, so that a question comes
 * before its answer and an answer before the next question. */
async function gmailExchanges(headers:Record<string,string>,messages:GmailMessage[],admit:Admit){
 const found:Listed[]=[]
 for(const thread of new Set(messages.map(message=>message.threadId))){
  const listed=messages.filter(message=>message.threadId===thread)
  if(!thread){for(const {id} of listed)found.push({id,at:null});continue}
  try{
   const result=await providerJson<{messages?:GmailMessage[]}>(`${gmail}/threads/${encodeURIComponent(thread)}?format=minimal`,{headers},8*1024*1024)
   found.push(...(result.messages||[]).flatMap(message=>gmailPlace(message)??[]))
  }catch(error){
   if(error instanceof MailboxProviderError&&error.status===404)continue
   if(!(error instanceof MailboxProviderError)||error.status<500)throw error
   // Only this exchange cannot be read just now. Its Inbox messages wait like any other the provider holds back.
   for(const {id} of listed)await admit(id,async()=>{throw error})
  }
 }
 return found.sort((a,b)=>(a.at??0)-(b.at??0))
}
async function gmailMessage(token:string,id:string,inboxOnly=false){
 const message=await providerJson(`${gmail}/messages/${encodeURIComponent(id)}?format=raw`,{headers:bearer(token)},Math.ceil(MIME_LIMIT*1.4))
 if(inboxOnly&&Array.isArray(message.labelIds)&&!message.labelIds.includes('INBOX'))throw new NotInInbox()
 if(typeof message.raw!=='string')throw new Error('Gmail omitted raw message')
 const raw=unbase64(message.raw);if(raw.length>MIME_LIMIT)throw new MailboxResponseTooLarge('Mailbox message exceeds size limit');return raw
}
/** Single messages by the identity a page gave them. */
export async function openMessages(env:Env,row:MailboxRow):Promise<{load(id:string):Promise<Uint8Array>;close():Promise<void>}>{
 if(row.provider!=='imap'){
  const token=await accessToken(env,row)
  return {load:id=>row.provider==='gmail'?gmailMessage(token,id):graphMessage({...bearer(token),Prefer:'IdType="ImmutableId"'},id),close:async()=>{}}
 }
 const {session,uidValidity,uidNext}=await openImap(env,await readCredential<ImapCredential>(env,row))
 const sent=(JSON.parse(row.cursor_json||'{}') as Partial<Extract<Cursor,{kind:'imap'}>>).sent,open=folders(session,{uidValidity,uidNext})
 return {close:()=>session.wire.close(),load:async id=>{
  const [place,validity,uid]=id.startsWith('sent:')?id.split(':'):['inbox',...id.split(':')]
  // The server has numbered its mail anew: this number means nothing now, and a backfill reads the mail again.
  if(validity!==(place==='sent'?sent?.uidValidity:uidValidity))throw new MailboxProviderError(404)
  await open(place==='sent'?sent!.folder:undefined);return imapMessage(session,Number(uid))
 }}
}
const graphMessage=async(headers:Record<string,string>,id:string)=>(await providerBytes(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(id)}/$value`,{headers})).bytes
const graphStart=(folder:'inbox'|'sentitems',filter='')=>`https://graph.microsoft.com/v1.0/me/mailFolders/${folder}/messages/delta?$select=id,receivedDateTime${filter}&$top=20`
export async function graphPage(env:Env,row:MailboxRow,cursor:Cursor|null,admit:Admit,{since}:PageOptions):Promise<SyncPage>{
 const token=await accessToken(env,row),headers={...bearer(token),Prefer:'IdType="ImmutableId", odata.maxpagesize=20'}
 if(cursor&&cursor.kind!=='graph')throw new Error('Invalid Microsoft cursor')
 const list=async(url:string,place?:MailPlace)=>{
  const result=await providerJson(graphPageUrl(url),{headers})
  if(!Array.isArray(result.value)||result.value.length>200)throw new Error('Invalid Microsoft page')
  const next=result['@odata.nextLink']||result['@odata.deltaLink'];if(typeof next!=='string')throw new Error('Microsoft omitted delta cursor')
  const found:Listed[]=result.value.filter((message:any)=>!message['@removed']).map((message:any)=>{
   if(typeof message.id!=='string'||message.id.length>2048)throw new Error('Invalid Microsoft message identity')
   return {id:message.id,at:Date.parse(message.receivedDateTime)||null,...(place?{place}:{})}
  })
  return {found,url:graphPageUrl(next),more:Boolean(result['@odata.nextLink'])}
 }
 const inbox=await list(cursor?.url??graphStart('inbox')),fresh=graphStart('sentitems',`&$filter=receivedDateTime ge ${new Date(since).toISOString()}`)
 // The Inbox is read to its end first: an answer needs the ticket it answers.
 const sent=cursor?.sent||!inbox.more?await list(cursor?.sent??fresh,'sent').catch(error=>{
  if(error instanceof MailboxProviderError&&[404,410].includes(error.status))return list(fresh,'sent')
  return heldBack(error)
 }):null
 if(sent?.found.length)for(const message of inbox.found)message.at??=Date.parse((await providerJson(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(message.id)}?$select=receivedDateTime`,{headers}).catch(gone))?.receivedDateTime)||null
 for(const {id,place} of inOrder(sent?.found??[],inbox.found))await admit(id,()=>graphMessage(headers,id),place)
 return {cursor:{kind:'graph',url:inbox.url,...(sent?{sent:sent.url}:cursor?.sent?{sent:cursor.sent}:{})},more:inbox.more||Boolean(sent?.more),caughtUp:!inbox.more}
}
const gone=(error:unknown)=>{if(error instanceof MailboxProviderError&&error.status===404)return null;throw error}
/** The sent mail cannot be read just now. What customers wrote goes on, and the answers come with a later look. */
const heldBack=(error:unknown)=>{if(error instanceof MailboxProviderError&&error.status>=500||error instanceof Error&&error.name==='TimeoutError')return null;throw error}
/** Both folders in the order their mail was written. A message with no known time keeps its place among its own. */
function inOrder(sent:Listed[],inbox:Listed[]){
 const timed=(list:Listed[])=>{let last=0;return list.map(message=>({...message,at:last=message.at??last}))}
 return [...timed(sent),...timed(inbox)].sort((a,b)=>a.at-b.at)
}
async function imapMessage(session:ImapSession,uid:number){
 const {literals}=await session.command(`UID FETCH ${uid} (UID BODY.PEEK[])`)
 // The server answers OK without any content for a message that is gone (RFC 3501, 6.4.8).
 if(!literals.length)throw new MailboxProviderError(404)
 if(literals.length>1)throw new Error('IMAP sent more than one message')
 return literals[0]
}
/** One connection shows one folder at a time. Undefined is the Inbox, which it shows first. */
function folders(session:ImapSession,inbox:{uidValidity:string;uidNext:number}){
 let shown:string|undefined,state=inbox
 return async(folder:string|undefined)=>{if(folder!==shown){state=await examineFolder(session,folder);shown=folder}return state}
}
export async function imapPage(env:Env,row:MailboxRow,cursor:Cursor|null,admit:Admit,{since}:PageOptions):Promise<SyncPage>{
 if(cursor&&cursor.kind!=='imap')throw new Error('Invalid IMAP cursor')
 const {session,uidValidity,uidNext}=await openImap(env,await readCredential<ImapCredential>(env,row)),open=folders(session,{uidValidity,uidNext})
 const numbers=async(query:string)=>(await session.command('UID SEARCH '+query)).lines.filter(l=>l.startsWith('* SEARCH')).flatMap(l=>l.slice(8).trim().split(/\s+/).filter(Boolean).map(Number)).sort((a,b)=>a-b)
 /** The next messages of the folder that is shown, after the last one read. */
 const list=async(lastUid:number,next:number)=>{
  const start=lastUid+1;if(start>=next)return {uids:[],end:lastUid,more:false}
  // Search a finite UID range; avoid unbounded SEARCH ALL on large mailboxes.
  const end=Math.min(next-1,start+999),uids=await numbers(`UID ${start}:${end}`)
  if(uids.some(n=>!Number.isSafeInteger(n)||n<start||n>end))throw new Error('Invalid IMAP UID response')
  const selected=uids.slice(0,20),read=uids.length>selected.length?selected[selected.length-1]:end
  return {uids:selected,end:read,more:read<next-1}
 }
 const times=async(uids:number[])=>new Map((await session.command(`UID FETCH ${uids.join(',')} (UID INTERNALDATE)`)).lines.flatMap(line=>{
  const uid=line.match(/\bUID (\d+)/i),at=line.match(/INTERNALDATE "([^"]+)"/i);return uid&&at?[[Number(uid[1]),Date.parse(at[1].trim().replace(/^(\d+)-(\w+)-(\d+)/,'$1 $2 $3'))||null] as const]:[]
 }))
 try{
  if(cursor&&cursor.uidValidity!==uidValidity)throw new BackfillRequired('IMAP UID validity changed')
  const inbox=await list(cursor?.lastUid||0,uidNext)
  // The Inbox is read to its end first: an answer needs the ticket it answers.
  const readSent=async():Promise<{position:SentPosition}&Awaited<ReturnType<typeof list>>|null>=>{
   let position=cursor?.sent
   const folder=position?.folder??sentFolder((await session.command('LIST "" "*"')).lines).sent;if(!folder)return null
   const state=await open(folder)
   if(position?.uidValidity!==state.uidValidity)position={folder,uidValidity:state.uidValidity,lastUid:((await numbers('SINCE '+day(since)))[0]??state.uidNext)-1}
   return {position:position!,...await list(position!.lastUid,state.uidNext)}
  }
  // A folder that was renamed or removed is looked for again next time.
  const sent=cursor?.sent||!inbox.more?await readSent().catch(error=>{if(error instanceof ImapRejection)return null;throw error}):null
  let found:(Listed&{uid:number})[]=inbox.uids.map(uid=>({id:`${uidValidity}:${uid}`,uid,at:null}))
  if(sent?.uids.length){
   const written=await times(sent.uids),answers=sent.uids.map(uid=>({id:`sent:${sent.position.uidValidity}:${uid}`,uid,at:written.get(uid)??null,place:'sent' as const}))
   if(found.length){await open(undefined);const came=await times(inbox.uids);found=found.map(message=>({...message,at:came.get(message.uid)??null}))}
   found=inOrder(answers,found) as typeof found
  }
  const position=(inboxUid:number,sentUid:number):Cursor=>({kind:'imap',uidValidity,lastUid:inboxUid,...(sent?{sent:{...sent.position,lastUid:sentUid}}:{})})
  for(const [index,{id,uid,place}] of found.entries()){
   let oversized=false
   await admit(id,async()=>{await open(place?sent!.position.folder:undefined);return imapMessage(session,uid).catch(error=>{oversized=error instanceof MailboxResponseTooLarge;throw error})},place)
   // An oversized literal leaves unread bytes on this connection. Its visible
   // hold is durable; resume at the next UID with a fresh TLS session next run.
   if(oversized){
    const left=(sentMail:boolean)=>found.slice(index+1).filter(message=>Boolean(message.place)===sentMail).map(message=>message.uid)
    const nextUid=(uids:number[],end:number)=>uids.length?Math.min(...uids)-1:end
    return {cursor:position(nextUid(left(false),inbox.end),nextUid(left(true),sent?.end??0)),more:true,caughtUp:!inbox.more&&!left(false).length}
   }
  }
  return {cursor:position(inbox.end,sent?.end??0),more:inbox.more||Boolean(sent?.more),caughtUp:!inbox.more}
 }finally{await session.wire.close()}
}
