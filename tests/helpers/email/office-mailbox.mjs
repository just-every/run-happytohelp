import assert from 'node:assert/strict'

// One invented office mailbox as three providers show it, for people who also read and answer in the mail program.
// Response shapes: Gmail REST messages.list/get/send, threads.get, history.list; Microsoft Graph message delta,
// messages/{id}/$value and sendMail; IMAP4rev1 and SMTP over the TLS edge of imap-smtp.mjs.
const PAGE=20
const json=(value,status=200)=>Response.json(value,{status})
const domain=address=>address.split('@')[1]
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

export class OfficeMailbox{
 constructor(provider,address){Object.assign(this,{provider,address,messages:[],changes:[],sent:[],asked:[],drafts:0,failure:null,sessions:new Map(),next:{INBOX:1,Sent:1}})}
 /** Mail in this mailbox. `folder` is INBOX, SENT or ARCHIVE; Gmail may show a message under INBOX and SENT at once. */
 put({from,to=this.address,cc,subject='A question',text='Hello.',id,answers,at=Date.now(),headers='',folders=['INBOX']}){
  const before=answers&&this.messages.find(message=>message.id===answers),sender=domain(from.match(/[^<\s]+@[^>\s]+/)[0])
  const verdict=this.provider==='microsoft'?`spf=pass smtp.mailfrom=${sender}; dkim=pass header.d=${sender}; dmarc=pass action=none header.from=${sender}; compauth=pass reason=100`:`${this.provider==='gmail'?'mx.google.com':'mx.office.example'}; dkim=pass header.d=${sender}; dmarc=pass header.from=${sender}`
  const raw=[`From: ${from}`,`To: ${to}`,...(cc?[`Cc: ${cc}`]:[]),`Subject: ${before?'Re: '+before.subject:subject}`,`Message-ID: <${id}@${sender}>`,
   ...(before?[`In-Reply-To: ${before.messageId}`,`References: ${[...before.references,before.messageId].join(' ')}`]:[]),`Date: ${new Date(at).toUTCString()}`,
   ...(folders.includes('SENT')?[]:[`Authentication-Results: ${verdict}`]),...(headers?[headers]:[]),'Content-Type: text/plain; charset=utf-8','',text,''].join('\r\n')
  return this.add({id,messageId:`<${id}@${sender}>`,references:before?[...before.references,before.messageId]:[],subject:before?before.subject:subject,thread:before?.thread??'thread-'+id,raw,at,folders})
 }
 add(message){
  this.messages.push(message);this.change('messagesAdded',message)
  message.uids=Object.fromEntries(message.folders.filter(folder=>folder!=='ARCHIVE').map(folder=>[folder==='SENT'?'Sent':folder,this.next[folder==='SENT'?'Sent':folder]++]))
  return message
 }
 labels(message){return message.folders.filter(folder=>folder!=='ARCHIVE')}
 change(kind,message,labelIds){this.changes.push({id:String(this.changes.length+2),[kind]:[{message:{id:message.id,threadId:message.thread,...(this.labels(message).length?{labelIds:this.labels(message)}:{})},...(labelIds?{labelIds}:{})}]})}
 /** Somebody drags a message back into the Inbox, or out of it. */
 move(id,folder){
  const message=this.messages.find(message=>message.id===id),was=message.folders;message.folders=[folder,...was.filter(name=>name==='SENT')]
  delete message.uids.INBOX;if(folder==='INBOX'){message.uids.INBOX=this.next.INBOX++;message.moved=this.changes.length}
  this.change(folder==='INBOX'?'labelsAdded':'labelsRemoved',message,['INBOX'])
 }
 /** Mail that HappyToHelp sends through the mailbox lies in its sent mail too. */
 keep(raw){
  const header=name=>raw.match(new RegExp(`^${name}: (.*)$`,'im'))?.[1].trim(),messageId=header('Message-ID'),related=(header('References')??header('In-Reply-To')??'').match(/<[^>]+>/g)??[],before=this.messages.find(message=>related.includes(message.messageId))
  this.sent.push(raw);return this.add({id:'sent-'+this.messages.length,messageId,references:related,subject:before?.subject??'',thread:before?.thread??'thread-sent-'+this.sent.length,raw,at:Date.now(),folders:['SENT']})
 }
 /** Answers one provider request, or null for another host. */
 async outbound(request){
  const url=new URL(request.url),path=url.pathname
  if(url.hostname==='synthetic-mail-edge.example')return this.socket(await request.json())
  if(!['oauth2.googleapis.com','gmail.googleapis.com','login.microsoftonline.com','graph.microsoft.com'].includes(url.hostname))return null
  if(path.endsWith('/token'))return json({access_token:'office-access',refresh_token:'office-refresh',expires_in:3600,token_type:'Bearer',scope:this.provider==='gmail'?'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.settings.basic':'offline_access Mail.Read Mail.Send User.Read'})
  this.asked.push(request.method+' '+path)
  const failure=typeof this.failure==='function'?this.failure(request.method+' '+path):this.failure
  if(failure)return json({error:{code:failure}},failure)
  return this.provider==='gmail'?this.gmail(request,url,path.split('/users/me')[1]):this.graph(request,url,path)
 }
 async gmail(request,url,path){
  const shown=message=>({id:message.id,threadId:message.thread,...(this.labels(message).length?{labelIds:this.labels(message)}:{}),internalDate:String(message.at)})
  const paged=(all,size)=>{const start=Number(url.searchParams.get('pageToken')||0);return {items:all.slice(start,start+size),next:start+size<all.length?{nextPageToken:String(start+size)}:{}}}
  const size=Math.min(500,Number(url.searchParams.get('maxResults')||100)),history=String(this.changes.length+1)
  if(path==='/settings/sendAs')return json({sendAs:[{sendAsEmail:this.address,isPrimary:true,isDefault:true,verificationStatus:'accepted'}]})
  if(path==='/profile')return json({emailAddress:this.address,historyId:history})
  if(path==='/messages/send'){const message=this.keep(Buffer.from((await request.json()).raw,'base64url').toString());return json(shown(message))}
  if(path==='/messages'){
   const label=url.searchParams.get('labelIds'),all=this.messages.filter(message=>!label||message.folders.includes(label)).sort((a,b)=>b.at-a.at),{items,next}=paged(all,size)
   return json({messages:items.map(({id,thread})=>({id,threadId:thread})),resultSizeEstimate:all.length,...next})
  }
  if(path==='/history'){
   const kinds={messageAdded:'messagesAdded',labelAdded:'labelsAdded',labelRemoved:'labelsRemoved'},wanted=url.searchParams.getAll('historyTypes').map(kind=>kinds[kind]),label=url.searchParams.get('labelId')
   const all=this.changes.filter(change=>Number(change.id)>Number(url.searchParams.get('startHistoryId'))&&(!wanted.length||wanted.some(kind=>change[kind]))&&(!label||Object.values(change).flat().some(entry=>entry.message?.labelIds?.includes(label)))),{items,next}=paged(all,size)
   return json({...(items.length?{history:items.map(change=>({...change,messages:Object.values(change).flat().filter(entry=>entry.message).map(({message:{id,threadId}})=>({id,threadId}))}))}:{}),historyId:history,...next})
  }
  const thread=path.match(/^\/threads\/([^/]+)$/)?.[1]
  if(thread)return json({id:thread,messages:this.messages.filter(message=>message.thread===decodeURIComponent(thread)).sort((a,b)=>a.at-b.at).map(shown)})
  const message=this.messages.find(message=>'/messages/'+encodeURIComponent(message.id)===path)
  if(!message||message.gone)return json({error:{code:404}},404)
  if(message.failure)return json({error:{code:message.failure}},message.failure)
  return json({...shown(message),raw:Buffer.from(message.raw).toString('base64url')})
 }
 async graph(request,url,path){
  if(path==='/v1.0/me')return json({id:'office-user',mail:this.address,userPrincipalName:this.address,proxyAddresses:['SMTP:'+this.address]})
  if(path.endsWith('/sendMail')){this.keep(Buffer.from(await request.text(),'base64').toString());return new Response(null,{status:202})}
  const folder=path.match(/\/mailFolders\/(inbox|sentitems)\/messages\/delta$/i)?.[1].toLowerCase()
  if(folder){
   // The token carries what the first request asked for.
   const state=url.searchParams.has('$skiptoken')||url.searchParams.has('$deltatoken')?JSON.parse(url.searchParams.get('$skiptoken')??url.searchParams.get('$deltatoken')):{after:0,since:Date.parse(url.searchParams.get('$filter')?.match(/^receivedDateTime ge (\S+)$/)?.[1]??'1970-01-01T00:00:00Z'),fields:url.searchParams.get('$select').split(',')}
   const uid=message=>message.uids[folder==='inbox'?'INBOX':'Sent'],all=this.messages.filter(message=>uid(message)>state.after&&message.at>=state.since).sort((a,b)=>uid(a)-uid(b)),items=all.slice(0,PAGE),more=all.length>PAGE
   const token=encodeURIComponent(JSON.stringify({...state,after:items.length?uid(items.at(-1)):state.after})),base=`https://graph.microsoft.com/v1.0/me/mailFolders/${folder}/messages/delta?`
   return json({value:items.map(message=>({id:message.id,...(state.fields.includes('receivedDateTime')?{receivedDateTime:new Date(message.at).toISOString()}:{})})),...(more?{'@odata.nextLink':`${base}$skiptoken=${token}`}:{'@odata.deltaLink':`${base}$deltatoken=${token}`})})
  }
  const [,id,value]=path.match(/^\/v1\.0\/me\/messages\/([^/]+)(\/\$value)?$/)??[],message=this.messages.find(message=>message.id===decodeURIComponent(id??''))
  if(!message||message.gone)return json({error:{code:'ErrorItemNotFound'}},404)
  if(message.failure)return json({error:{code:message.failure}},message.failure)
  return value?new Response(message.raw,{headers:{'Content-Type':'message/rfc822'}}):json({id:message.id,receivedDateTime:new Date(message.at).toISOString()})
 }
 socket(input){
  const smtp=input.address.hostname.startsWith('smtp.')
  if(input.open){this.sessions.set(input.id,{smtp,data:false,raw:'',folder:null});return new Response(smtp?'220 office ESMTP ready\r\n':'* OK office IMAP ready\r\n')}
  const session=this.sessions.get(input.id),text=Buffer.from(input.data).toString()
  if(smtp){
   if(session.data){session.raw+=text;if(!session.raw.endsWith('\r\n.\r\n'))return new Response('');this.keep(session.raw.slice(0,-3));session.data=false;return new Response('250 queued\r\n')}
   if(text.startsWith('EHLO '))return new Response('250-office.example\r\n250 AUTH PLAIN\r\n')
   if(text.startsWith('AUTH PLAIN '))return new Response('235 authenticated\r\n')
   if(text.startsWith('MAIL FROM:')||text.startsWith('RCPT TO:'))return new Response('250 accepted\r\n')
   assert.equal(text,'DATA\r\n');session.data=true;return new Response('354 end with dot\r\n')
  }
  const [,tag,command]=text.match(/^(A\d+) (.*)\r\n$/)??[],ok=(lines='')=>new Response(`${lines}${tag} OK done\r\n`);assert.ok(tag)
  this.asked.push(command.replace(/^LOGIN .*/,'LOGIN'))
  if(command.startsWith('LOGIN '))return ok()
  if(command==='LIST "" "*"')return ok('* LIST (\\HasNoChildren) "/" INBOX\r\n* LIST (\\HasNoChildren \\Sent) "/" "Sent"\r\n')
  const examine=command.match(/^EXAMINE "?(INBOX|Sent)"?$/)
  if(examine){session.folder=examine[1];return ok(`* OK [UIDVALIDITY 7] stable\r\n* OK [UIDNEXT ${this.next[session.folder]}] next\r\n`)}
  const here=this.messages.filter(message=>message.uids[session.folder]).sort((a,b)=>a.uids[session.folder]-b.uids[session.folder]),uid=message=>message.uids[session.folder]
  const range=command.match(/^UID SEARCH UID (\d+):(\d+)$/),since=command.match(/^UID SEARCH SINCE (\d+)-(\w+)-(\d+)$/)
  if(range)return ok(`* SEARCH ${here.map(uid).filter(n=>n>=Number(range[1])&&n<=Number(range[2])).join(' ')}\r\n`)
  if(since)return ok(`* SEARCH ${here.filter(message=>message.at>=Date.UTC(Number(since[3]),months.indexOf(since[2]),Number(since[1]))).map(uid).join(' ')}\r\n`)
  const [,wanted,part]=command.match(/^UID FETCH ([\d,]+) \(UID (INTERNALDATE|BODY\.PEEK\[\])\)$/)??[];assert.ok(wanted,command)
  const date=at=>{const d=new Date(at),two=n=>String(n).padStart(2,'0');return `${two(d.getUTCDate())}-${months[d.getUTCMonth()]}-${d.getUTCFullYear()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} +0000`}
  const parts=here.filter(message=>wanted.split(',').includes(String(uid(message)))).flatMap((message,at)=>{
   if(part==='INTERNALDATE')return [Buffer.from(`* ${at+1} FETCH (UID ${uid(message)} INTERNALDATE "${date(message.at)}")\r\n`)]
   const bytes=Buffer.from(message.raw);return [Buffer.from(`* ${at+1} FETCH (UID ${uid(message)} BODY[] {${bytes.length}}\r\n`),bytes,Buffer.from(')\r\n')]
  })
  return new Response(Buffer.concat([...parts,Buffer.from(`${tag} OK done\r\n`)]))
 }
}
