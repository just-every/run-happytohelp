import type {Env} from '../../../../platform/env'
import {bearer,MailboxProviderError,providerJson,unbase64} from '../http'
import {accessToken} from '../oauth-provider'
import type {MailboxRow} from '../types'
import {htmlToMarkdown} from '../../../knowledge/importers'
import {READ_HEADERS,readMail,threadsOf,type Thread} from './mail'
import type {Body,MailboxReader} from './reader'

const base='https://gmail.googleapis.com/gmail/v1/users/me',PAGE=100,AT_ONCE=8,TEXT=50_000
interface Part {mimeType?:string;filename?:string;headers?:{name:string;value:string}[];body?:{data?:string};parts?:Part[]}
interface Message {id:string;threadId:string;labelIds?:string[];internalDate?:string;payload?:Part}
/** The first look walks the inbox, and the sent mail when answered mail is wanted, page by page from a baseline; later ones read only what Gmail says changed since. */
type Seen={history:string}|{baseline:string;page?:string}
const parts=(part:Part|undefined):Part[]=>part?[part,...(part.parts??[]).flatMap(parts)]:[]
const text=(part:Part|undefined)=>part?.body?.data?new TextDecoder().decode(unbase64(part.body.data)):''

/** Reads Gmail with GET requests under gmail.readonly, a permission that cannot send, label or mark anything. */
export function gmailReader(env:Env,row:MailboxRow,own:ReadonlySet<string>,answered:boolean):MailboxReader{
 let token:Promise<string>|undefined
 const get=async<T>(path:string,limit?:number)=>providerJson<T>(base+path,{headers:bearer(await (token??=accessToken(env,row)))},limit)
 const each=async<A,B>(list:A[],work:(item:A)=>Promise<B>)=>{const out:B[]=[];for(let start=0;start<list.length;start+=AT_ONCE)out.push(...await Promise.all(list.slice(start,start+AT_ONCE).map(work)));return out}
 const missing=(error:unknown)=>{if(error instanceof MailboxProviderError&&error.status===404)return null;throw error}
 return {
  async look(seen,since){
   let from:Seen|undefined=seen?JSON.parse(seen):undefined,ids:string[]=[],next:Seen,more=false
   if(from&&'history' in from){
    const changed=new Set<string>();let page:string|undefined,latest=from.history,reached=from.history
    do{
     const result:{history?:{id?:string;messages?:{threadId?:string}[]}[];nextPageToken?:string;historyId?:string}|null=await get<any>(`/history?${new URLSearchParams({startHistoryId:from.history,maxResults:'500',...(page?{pageToken:page}:{})})}`).catch(missing)
     // Gmail keeps its record of changes for about a week. After that the inbox is walked again.
     if(!result){from=undefined;break}
     for(const entry of result.history??[]){for(const message of entry.messages??[])if(message.threadId)changed.add(message.threadId);reached=entry.id??reached}
     page=result.nextPageToken;latest=result.historyId??latest
    }while(page&&changed.size<PAGE*5)
    if(from){if(latest===from.history)return null;ids=[...changed]}
    more=!!page;next={history:more?reached:latest}
   }
   if(!from||!('history' in from)){
    const baseline=from?.baseline??(await get<{historyId:string}>('/profile')).historyId
    const list=await get<{threads?:{id:string}[];nextPageToken?:string}>(`/threads?${new URLSearchParams({...(answered?{}:{labelIds:'INBOX'}),maxResults:String(PAGE),q:`${answered?'{in:inbox in:sent} ':''}after:${Math.floor(since/1000)}`,...(from?.page?{pageToken:from.page}:{})})}`)
    ids=(list.threads??[]).map(thread=>thread.id);more=!!list.nextPageToken
    next=more?{baseline,page:list.nextPageToken}:{history:baseline}
   }
   const now=Date.now(),headers=READ_HEADERS.map(name=>'&metadataHeaders='+name).join('');let leftOut=0
   const threads=(await each(ids,id=>get<{messages?:Message[]}>(`/threads/${encodeURIComponent(id)}?format=metadata${headers}`,8*1024*1024).catch(missing))).flatMap(thread=>{
    const mails=(thread?.messages??[]).filter(message=>!message.labelIds?.includes('DRAFT')).map(message=>readMail({ref:message.id,received:Number(message.internalDate)||now,entries:(message.payload?.headers??[]).map(({name,value})=>({key:name,value})),sent:!!message.labelIds?.includes('SENT'),inbox:!!message.labelIds?.includes('INBOX'),answered:false},own,now))
    leftOut+=mails.filter(mail=>mail.machine&&mail.inbox).length
    return threadsOf(mails,own,()=>'<one>')
   })
   return {seen:JSON.stringify(next!),threads,leftOut,more}
  },
  // Gmail gives an exchange whole.
  earlier:async(thread:Thread)=>thread,
  async bodies(refs){
   const found=new Map<string,Body>()
   await each(refs,async ref=>{
    const message=await get<Message>(`/messages/${encodeURIComponent(ref)}?format=full`,8*1024*1024).catch(missing);if(!message)return
    const all=parts(message.payload),named=all.filter(part=>part.filename),shown=all.filter(part=>!part.filename),plain=text(shown.find(part=>part.mimeType==='text/plain')).trim(),html=plain?'':text(shown.find(part=>part.mimeType==='text/html')),words=plain||(html?(await htmlToMarkdown(html)).trim():'')
    found.set(ref,{text:words.slice(0,TEXT),files:named.map(part=>part.filename!),cut:words.length>TEXT})
   })
   return found
  },
 }
}
