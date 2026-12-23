import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../../../platform/env'
import {sha256} from '../../../import-kit/src/provenance/identity'
import {headerBlockEntries} from '../../email-classification'
import {openImap,quote,type ImapSession} from '../socket'
import type {ImapCredential} from '../types'
import {BODY_BYTES,readBody} from './body'
import {READ_HEADERS,readMail,threadsOf,type Mail,type MailHeaders,type Thread} from './mail'
import type {Body,MailboxReader} from './reader'

type Folder='INBOX'|string
const HEADERS=READ_HEADERS.map(name=>name.toUpperCase()).join(' ')
const LOOKED_AT=5000,EARLIER=20
const month=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
export const day=(at:number)=>{const d=new Date(at);return `${d.getUTCDate()}-${month[d.getUTCMonth()]}-${d.getUTCFullYear()}`}

/** The names mail programs give the folder of sent mail, for a server that does not mark it. */
const SENT=/^(?:INBOX[./])?(?:\[(?:Gmail|Google Mail)\][./])?(?:sent(?: items| mail| messages)?|sent-mail|gesendet(?:e (?:objekte|elemente|nachrichten))?|(?:messages |éléments )?envoy&AOk-s|enviados|elementos enviados|posta inviata|inviati|verzonden(?: items)?|skickat|sendt)$/i
/** Which folder holds the sent mail. Without it nobody could tell who was answered. */
export function sentFolder(lines:string[]){
 const folders=lines.filter(line=>/^\* LIST /i.test(line)&&!/\\Noselect/i.test(line)).flatMap(line=>{
  const match=line.match(/^\* LIST \(([^)]*)\) (?:"(?:[^"\\]|\\.)*"|NIL) ("(?:[^"\\]|\\.)*"|[^\s]+)$/i)
  return match?[{marked:/\\Sent\b/i.test(match[1]),name:match[2].startsWith('"')?match[2].slice(1,-1).replace(/\\(.)/g,'$1'):match[2]}]:[]
 })
 return {sent:(folders.find(folder=>folder.marked)??folders.find(folder=>SENT.test(folder.name)))?.name,names:folders.map(folder=>folder.name)}
}
export async function findSentFolder(session:ImapSession,wanted?:string){
 const {sent,names}=sentFolder((await session.command('LIST "" "*"')).lines),folder=wanted||sent
 if(folder&&names.includes(folder))return folder
 throw new HTTPException(422,{message:`HappyToHelp could not tell which folder holds your sent mail, and needs it to see who was answered. Enter its name under Sent folder. This mailbox has: ${names.slice(0,40).join(', ')}.`})
}

interface Fetched {uid:number;received:number;bytes:Uint8Array}
/** The messages of one FETCH answer. Its lines end where a literal begins, so they are read side by side. */
export function fetched({lines,literals}:{lines:string[];literals:Uint8Array[]}):Fetched[]{
 const found:Fetched[]=[];let text='',bytes:Uint8Array|undefined,next=0
 const done=()=>{const uid=Number(text.match(/\bUID (\d+)/i)?.[1]);if(bytes&&uid)found.push({uid,received:Date.parse((text.match(/INTERNALDATE "([^"]+)"/i)?.[1]??'').trim().replace(/^(\d+)-(\w+)-(\d+)/,'$1 $2 $3'))||Date.now(),bytes});text='';bytes=undefined}
 for(const line of lines){
  if(/^\* \d+ FETCH \(/i.test(line))done()
  else if(!text)continue
  text+=' '+line
  if(/\{\d+\}$/.test(line))bytes=literals[next++]
 }
 done();return found
}
const numbers=(lines:string[])=>{const found=lines.filter(line=>/^\* SEARCH(?:\s|$)/i.test(line)).flatMap(line=>line.slice(8).trim().split(/\s+/).filter(Boolean).map(Number));if(found.some(uid=>!Number.isSafeInteger(uid)||uid<1))throw new Error('Invalid IMAP search');return found}

/** Reads a mailbox over IMAP with LOGIN, EXAMINE, SEARCH and FETCH of BODY.PEEK alone. EXAMINE opens a folder for
 * reading only, and PEEK leaves the read mark as it is, so nothing in the mailbox changes. */
export function imapReader(env:Env,credential:ImapCredential,sent:string,own:ReadonlySet<string>):MailboxReader{
 const open=async<T>(folder:Folder,work:(session:ImapSession,state:string)=>Promise<T>)=>{
  const {session,uidValidity,uidNext}=await openImap(env,credential,folder,true)
  try{return await work(session,`${uidValidity}:${uidNext}`)}finally{await session.wire.close()}
 }
 const heads=async(session:ImapSession,folder:Folder,validity:string,uids:number[],answered:ReadonlySet<number>)=>{
  const read:MailHeaders[]=[]
  for(let start=0;start<uids.length;start+=500)for(const {uid,received,bytes} of fetched(await session.command(`UID FETCH ${uids.slice(start,start+500).join(',')} (UID INTERNALDATE BODY.PEEK[HEADER.FIELDS (${HEADERS})])`)))
   read.push({ref:`${folder===sent?'sent':'inbox'}:${validity}:${uid}`,received,entries:headerBlockEntries(new TextDecoder().decode(bytes)) as MailHeaders['entries'],sent:folder===sent,inbox:folder!==sent,answered:answered.has(uid)})
  return read
 }
 return {
  async look(seen,since){
   const now=Date.now(),range=`SINCE ${day(since)}`
   const read=async(folder:Folder)=>open(folder,async(session,state)=>{
    const all=numbers((await session.command(`UID SEARCH ${range}`)).lines).sort((a,b)=>a-b),answered=folder===sent?[]:numbers((await session.command(`UID SEARCH ANSWERED ${range}`)).lines)
    return {all:all.slice(-LOOKED_AT),answered,state,cut:all.length>LOOKED_AT}
   })
   const folders=[await read('INBOX'),await read(sent)],print=sha256(JSON.stringify([since,folders]))
   if(print===seen)return null
   const mails:Mail[]=[]
   for(const [index,folder] of (['INBOX',sent] as Folder[]).entries()){
    const {all,answered,state}=folders[index];if(!all.length)continue
    for(const head of await open(folder,session=>heads(session,folder,state.split(':')[0],all,new Set(answered))))mails.push(readMail(head,own,now))
   }
   const cut=folders.some(folder=>folder.cut)
   return {seen:print,threads:threadsOf(mails,own),whole:!cut,cut,leftOut:mails.filter(mail=>mail.machine&&mail.inbox).length}
  },
  async earlier(thread){
   const here=new Set(thread.mails.map(mail=>mail.id)),missing=[...new Set(thread.mails.flatMap(mail=>mail.related))].filter(id=>!here.has(id)&&!/["\\\r\n]/.test(id)).slice(-EARLIER)
   if(!missing.length)return thread
   const mails:Mail[]=[]
   for(const folder of [sent,'INBOX'] as Folder[])await open(folder,async(session,state)=>{
    const uids=new Set<number>();for(const id of missing)for(const uid of numbers((await session.command(`UID SEARCH HEADER MESSAGE-ID ${quote(id)}`)).lines))uids.add(uid)
    if(uids.size)for(const head of await heads(session,folder,state.split(':')[0],[...uids].slice(0,EARLIER),new Set()))mails.push(readMail(head,own,Date.now()))
   })
   const [whole]=threadsOf([...thread.mails,...mails],own,()=>'<one>');return {...whole,waits:thread.waits}
  },
  async bodies(refs){
   const found=new Map<string,Body>()
   // One connection carries a bounded number of bytes.
   for(const place of ['inbox','sent']){const wanted=refs.filter(ref=>ref.startsWith(place+':'));for(let start=0;start<wanted.length;start+=40){
    const part=new Map(wanted.slice(start,start+40).map(ref=>[Number(ref.split(':')[2]),ref]))
    for(const {uid,bytes} of await open(place==='sent'?sent:'INBOX',async session=>fetched(await session.command(`UID FETCH ${[...part.keys()].join(',')} (UID BODY.PEEK[]<0.${BODY_BYTES}>)`)))){const ref=part.get(uid);if(ref)found.set(ref,await readBody(bytes))}
   }}
   return found
  },
 }
}
