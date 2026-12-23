import type {Env} from '../../../../platform/env'
import {htmlToMarkdown} from '../../../knowledge/importers'
import {bearer,graphMessagesUrl,MailboxProviderError,MailboxResponseTooLarge,providerJson} from '../http'
import {accessToken} from '../oauth-provider'
import type {MailboxRow} from '../types'
import {READ_HEADERS,readMail,threadsOf,type Mail} from './mail'
import type {Body,MailboxReader} from './reader'

const PAGE=100,IDS=500,LOOKED_AT=5000,EARLIER=500,PAGES=600,AT_ONCE=4,PATIENCE=15_000,TEXT=50_000,MIB=1024*1024
const FIELDS='id,conversationId,internetMessageId,internetMessageHeaders,subject,from,replyTo,toRecipients,ccRecipients,sentDateTime,receivedDateTime,isDraft'
/** Names that hold in every language of a mailbox. */
const FOLDERS=['inbox','sentitems'] as const
/** Where the record of changes was last read to, in each folder. */
type Seen=Record<typeof FOLDERS[number],string>
interface Person {emailAddress?:{name?:string;address?:string}}
interface Message {id:string;conversationId?:string;internetMessageId?:string;internetMessageHeaders?:{name:string;value:string}[];subject?:string;from?:Person;replyTo?:Person[];toRecipients?:Person[];ccRecipients?:Person[];sentDateTime?:string;receivedDateTime?:string;isDraft?:boolean}
interface Page<T> {value:T[];'@odata.nextLink'?:string;'@odata.deltaLink'?:string}

/** A shared mailbox is opened by its address, under the sign-in of a person who may read it. */
const root=(shared?:string)=>'https://graph.microsoft.com/v1.0/'+(shared?`users/${encodeURIComponent(shared)}`:'me')
/** Whether this sign-in may read both folders of a shared mailbox. */
export async function sharedMailboxOpens(token:string,shared:string){
 try{for(const folder of FOLDERS)await providerJson(`${root(shared)}/mailFolders/${folder}/messages?$select=id&$top=1`,{headers:bearer(token)});return true}
 catch(error){if(error instanceof MailboxProviderError&&[403,404].includes(error.status))return false;throw error}
}

/** Reads a Microsoft 365 mailbox with GET requests under Mail.Read, or Mail.Read.Shared for a shared mailbox. Neither can
 * send, move, mark or delete anything. A delta query for each folder says whether something changed since the last look;
 * then the days looked at are read again, so an exchange that left the inbox is seen to have left. */
export function graphReader(env:Env,row:MailboxRow,own:ReadonlySet<string>,shared:boolean):MailboxReader{
 const base=root(shared?row.address:undefined),conversations=new Map<string,string>();let token:Promise<string>|undefined,patience=PATIENCE
 const get=async<T>(url:string,{prefer=[],limit}:{prefer?:string[];limit?:number}={}):Promise<T>=>{for(;;)try{
  return await providerJson<T>(url,{headers:{...bearer(await (token??=accessToken(env,row))),Prefer:['IdType="ImmutableId"',...prefer].join(', ')}},limit)
 }catch(error){
  // Microsoft says how long to wait. A short wait is taken here; a longer one ends the look, and sync.ts keeps to it.
  const wait=error instanceof MailboxProviderError&&[429,503].includes(error.status)&&error.retryAfter
  if(!wait||wait*1000>patience)throw error
  patience-=wait*1000;await new Promise(resolve=>setTimeout(resolve,wait*1000))
 }}
 const each=async<A>(list:A[],work:(item:A)=>Promise<void>)=>{for(let start=0;start<list.length;start+=AT_ONCE)await Promise.all(list.slice(start,start+AT_ONCE).map(work))}
 const url=(path:string,query:Record<string,string>)=>`${base}/${path}?${new URLSearchParams(query)}`
 /** One round of change tracking, to its end. */
 const round=async(from:string)=>{
  let changed=false,at=from
  for(let pages=0;pages<PAGES;pages++){
   const page=await get<Page<unknown>>(graphMessagesUrl(at),{prefer:[`odata.maxpagesize=${IDS}`]}),end=page['@odata.deltaLink'],more=page['@odata.nextLink']
   changed||=page.value.length>0
   if(end)return {changed,link:graphMessagesUrl(end)}
   if(!more)break
   at=more
  }
  throw new Error('Microsoft did not end its list of changes')
 }
 const mailOf=(message:Message,folder:string|undefined,now:number)=>{
  conversations.set(message.id,message.conversationId??message.id)
  const address=(person:Person)=>person.emailAddress?.address??'',named=(person:Person|undefined)=>{const name=person?.emailAddress?.name?.replace(/[\r\n]+/g,' ').replace(/["\\]/g,'\\$&');return person&&(name?`"${name}" <${address(person)}>`:address(person))}
  // What was sent carries no transport headers here, so both folders are read from the fields Microsoft gives every message.
  const fields=Object.entries({from:named(message.from),to:message.toRecipients?.map(address).join(', '),cc:message.ccRecipients?.map(address).join(', '),'reply-to':named(message.replyTo?.[0]),subject:message.subject,date:message.sentDateTime,'message-id':message.internetMessageId}).flatMap(([key,value])=>value?[{key,value}]:[])
  const headers=(message.internetMessageHeaders??[]).map(({name,value})=>({key:name.toLowerCase(),value})).filter(({key})=>READ_HEADERS.includes(key)&&!fields.some(field=>field.key===key))
  return readMail({ref:message.id,received:Date.parse(message.receivedDateTime??'')||now,entries:[...fields,...headers],sent:folder==='sentitems',inbox:folder==='inbox',answered:false},own,now)
 }
 /** The messages of a list, page after page and no more than `most`. Only what is needed of a page is kept. */
 const list=async(from:string,folder:string|undefined,now:number,most:number)=>{
  const mails=new Map<string,Mail>();let at:string|undefined=from
  for(let pages=0;at&&mails.size<most;pages++){
   if(pages>=PAGES)throw new Error('Microsoft did not end its list of messages')
   const page:Page<Message>=await get(graphMessagesUrl(at),{limit:16*MIB})
   for(const message of page.value)if(!message.isDraft)mails.set(message.id,mailOf(message,folder,now))
   at=page['@odata.nextLink']
  }
  return {mails:[...mails.values()].slice(0,most),cut:!!at||mails.size>most}
 }
 /** Exchange keeps a conversation together, and a reply from another mail system can begin a new one, so the messages a
  * reply names count too. Different customers who each begin under the same subject stay apart. */
 const grouping=(mails:Mail[])=>{
  const began=new Map<string,Set<string>>(),conversation=(mail:Mail)=>conversations.get(mail.ref)!
  for(const mail of mails)if(!mail.ours&&!mail.machine&&!mail.related.length)began.set(conversation(mail),(began.get(conversation(mail))??new Set()).add(mail.from!.email))
  return (mail:Mail)=>{
   const id=conversation(mail),people=began.get(id);if(!people||people.size<2)return [id,...mail.related]
   const customer=[mail.from?.email,...mail.to].find(email=>email&&people.has(email))
   return [...customer?[`${id} ${customer}`]:mail.related.length?[]:[id],...mail.related]
  }
 }
 return {
  async look(seen,since){
   const before:Seen|undefined=seen?JSON.parse(seen):undefined;let changed=!before
   const begin=(folder:string)=>{changed=true;return round(url(`mailFolders/${folder}/messages/delta`,{$select:'id',$filter:`receivedDateTime ge ${new Date(since).toISOString()}`}))}
   const [inbox,sentitems]=await Promise.all(FOLDERS.map(async folder=>{
    if(!before)return begin(folder)
    // Microsoft forgets an old place in its record of changes, with 410 or another refusal. Then a new record begins.
    const now=await round(before[folder]).catch(error=>{if(error instanceof MailboxProviderError&&[400,404,410].includes(error.status))return begin(folder);throw error})
    changed||=now.changed;return now
   }))
   if(!changed)return null
   // The place is taken before the messages are read, so what arrives in between is a change at the next look.
   const now=Date.now(),read=await Promise.all(FOLDERS.map(folder=>list(url(`mailFolders/${folder}/messages`,{$select:FIELDS,$filter:`receivedDateTime ge ${new Date(since).toISOString()}`,$orderby:'receivedDateTime desc',$top:String(PAGE)}),folder,now,LOOKED_AT))),mails=read.flatMap(folder=>folder.mails),cut=read.some(folder=>folder.cut)
   return {seen:JSON.stringify({inbox:inbox.link,sentitems:sentitems.link} satisfies Seen),threads:threadsOf(mails,own,grouping(mails)),whole:!cut,cut,leftOut:mails.filter(mail=>mail.machine&&mail.inbox).length}
  },
  async earlier(thread){
   const here=new Set(thread.mails.map(mail=>mail.id));if(thread.mails.every(mail=>mail.related.every(id=>here.has(id))))return thread
   const mails:Mail[]=[],now=Date.now()
   await each([...new Set(thread.mails.map(mail=>conversations.get(mail.ref)!))],async id=>{
    const found=await list(url('messages',{$select:FIELDS,$filter:`conversationId eq '${id.replace(/'/g,"''")}'`,$top:String(PAGE)}),undefined,now,EARLIER)
    mails.push(...found.mails.filter(mail=>!here.has(mail.id)))
   })
   const all=[...thread.mails,...mails],last=thread.mails.at(-1)!.id,whole=threadsOf(all,own,grouping(all)).find(({mails})=>mails.some(mail=>mail.id===last))
   return whole?{...whole,waits:thread.waits}:thread
  },
  async bodies(refs){
   const found=new Map<string,Body>()
   await each(refs,async ref=>{
    const path=`messages/${encodeURIComponent(ref)}`
    try{
     const {body,hasAttachments}=await get<{body?:{contentType?:string;content?:string};hasAttachments?:boolean}>(url(path,{$select:'body,hasAttachments'}),{prefer:['outlook.body-content-type="text"'],limit:8*MIB})
     const files=hasAttachments?(await get<Page<{name?:string;isInline?:boolean}>>(url(`${path}/attachments`,{$select:'name,isInline'}))).value:[]
     const words=(body?.contentType?.toLowerCase()==='html'?await htmlToMarkdown(body.content??''):body?.content??'').trim()
     found.set(ref,{text:words.slice(0,TEXT),files:files.filter(file=>!file.isInline).map(file=>file.name||'unnamed file'),cut:words.length>TEXT})
    }catch(error){if(!(error instanceof MailboxResponseTooLarge||error instanceof MailboxProviderError&&error.status===404))throw error}
   })
   return found
  },
 }
}
