import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {startApp,sha} from '../../journeys/kit/app.mjs'
import {fakeTlsConnect} from './imap-smtp.mjs'
import {followInstallation} from '../../move-in/follow-installation.mjs'

export async function mailboxHistoryJourney({browserProof}={}){
 const results=[]
 const secret='synthetic-happytohelp-history-secret',requests=[],commands=[],sessions=new Map()
 const mime=(index)=>Buffer.from(`From: ${index?'Support':'Customer'} <synthetic-happytohelp-${index?'imap':'1'}@example.test>\r\nTo: synthetic-happytohelp-3@example.test\r\nDate: Tue, 10 Nov 2026 12:0${index}:00 +0000\r\nMessage-ID: <synthetic-happytohelp-${index+1}@example.test>\r\n${index?'References: <synthetic-happytohelp-1@example.test>\r\nIn-Reply-To: <synthetic-happytohelp-1@example.test>\r\n':''}Subject: Replacement parcel\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="synthetic-happytohelp"\r\n\r\n--synthetic-happytohelp\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${index?'Your replacement ships today.':'Please replace the café parcel.'}\r\n--synthetic-happytohelp\r\nContent-Type: text/plain; name="receipt.txt"\r\nContent-Disposition: attachment; filename="receipt.txt"\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from('synthetic-happytohelp receipt '+index).toString('base64')}\r\n--synthetic-happytohelp--\r\n`)
 const raws=[mime(0),mime(1)]
 const app=await startApp({listen:Boolean(browserProof),captureQueue:true,socketModule:`export const connect=${fakeTlsConnect.toString()}`,bindings:{INBOUND_EMAIL_TOKEN:secret,APP_ORIGIN:'https://app.example',INTEGRATION_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64'),GOOGLE_MAIL_CLIENT_ID:'synthetic-happytohelp-google',GOOGLE_MAIL_CLIENT_SECRET:secret,MICROSOFT_MAIL_CLIENT_ID:'synthetic-happytohelp-ms',MICROSOFT_MAIL_CLIENT_SECRET:secret,MAILBOX_SOCKET_HOSTS:'imap.synthetic.example,smtp.synthetic.example'},outbound:async request=>{
  const url=new URL(request.url);requests.push({method:request.method,path:url.pathname})
  if(url.hostname==='synthetic-mail-edge.example'){
   const body=await request.json();assert.equal(body.address.hostname,'imap.synthetic.example','history never opens SMTP');assert.equal(body.address.port,993)
   if(body.open){sessions.set(body.id,true);return new Response('* OK synthetic IMAP\r\n')}
   const line=Buffer.from(body.data).toString(),match=line.match(/^(A\d+) (.*)\r\n$/);assert.ok(match);const [,tag,command]=match
   // Credentials stay in the fake's private command handling, never in reports.
   if(command.startsWith('LOGIN ')){assert.ok(command.includes(secret));commands.push('LOGIN');return new Response(`${tag} OK login\r\n`)}
   commands.push(command)
   if(command.startsWith('EXAMINE '))return new Response(`* OK [UIDVALIDITY 73] stable\r\n* OK [UIDNEXT 900001] next\r\n${tag} OK examined\r\n`)
   if(command==='LIST "" "*"')return new Response(`* LIST () "/" "Archive"\r\n* LIST () "/" "Sent"\r\n${tag} OK list\r\n`)
   if(command==='UID SEARCH ALL')return new Response(`* SEARCH 1 900000\r\n${tag} OK searched\r\n`)
   const fetch=command.match(/^UID FETCH (1|900000) \(UID BODY\.PEEK\[\]\)$/);assert.ok(fetch,'only read commands allowed: '+command)
   const raw=raws[fetch[1]==='1'?0:1];return new Response(Buffer.concat([Buffer.from(`* 1 FETCH (BODY[] {${raw.length}}\r\n`),raw,Buffer.from(`)\r\n${tag} OK fetched\r\n`)]))
  }
  if(url.pathname.endsWith('/token')){assert.equal(request.method,'POST');const grant=new URLSearchParams(await request.text());assert.equal(/send|write|settings\.basic/i.test(grant.get('scope')||''),false);return Response.json({access_token:secret,refresh_token:secret,expires_in:grant.get('code')==='synthetic-happytohelp-live'?3600:1,...(grant.get('code')==='synthetic-happytohelp-broad'?{scope:url.hostname.includes('google')?'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send':'Mail.Read Mail.Send User.Read'}:{})})}
  assert.equal(request.method,'GET','no provider mailbox write method')
  if(url.pathname.endsWith('/settings/sendAs'))return Response.json({sendAs:[]})
  if(url.pathname.endsWith('/profile'))return Response.json({emailAddress:'synthetic-happytohelp-gmail@example.test'})
  if(url.pathname==='/v1.0/me')return Response.json({mail:'synthetic-happytohelp-microsoft@example.test'})
  if(url.pathname.endsWith('/labels'))return Response.json({labels:[{id:'Archive',name:'Archive'},{id:'Sent',name:'Sent'},{id:'STARRED',name:'STARRED'},{id:'UNREAD',name:'UNREAD'},{id:'Label_7',name:'To do/Alex'}]})
  if(url.pathname==='/v1.0/me/mailFolders'&&url.searchParams.has('$skip'))return Response.json({value:[]})
  if(url.pathname==='/v1.0/me/mailFolders')return Response.json({value:[{id:'Archive',displayName:'Archive',childFolderCount:1}], '@odata.nextLink':'https://graph.microsoft.com/v1.0/me/mailFolders?$skip=1'})
  if(url.pathname.endsWith('/childFolders'))return Response.json({value:[{id:'Sent',displayName:'Sent',childFolderCount:0}]})
  if(url.pathname.endsWith('/messages')){
   const microsoft=url.hostname==='graph.microsoft.com'
   if(microsoft&&url.searchParams.has('$skip'))return Response.json({value:[{id:'synthetic-happytohelp-2',conversationId:'synthetic-happytohelp-thread'}]})
   if(microsoft)return Response.json({value:[{id:'synthetic-happytohelp-1',conversationId:'synthetic-happytohelp-thread'}],'@odata.nextLink':`https://graph.microsoft.com${url.pathname}?$skip=1`})
   return Response.json(url.searchParams.has('pageToken')?{messages:[{id:'synthetic-happytohelp-2',threadId:'synthetic-happytohelp-thread'}]}:{messages:[{id:'synthetic-happytohelp-1',threadId:'synthetic-happytohelp-thread'}],nextPageToken:'synthetic-happytohelp-next'})
  }
  const m=url.pathname.match(/\/messages\/synthetic-happytohelp-([12])(?:\/\$value)?$/);assert.ok(m,'unexpected provider read: '+url.pathname)
  return url.hostname==='graph.microsoft.com'?new Response(raws[Number(m[1])-1]):Response.json({labelIds:m[1]==='1'?['Archive','STARRED','UNREAD','Label_7']:['Sent'],raw:raws[Number(m[1])-1].toString('base64url')})
 }})
 try{
  const w=await app.seedWorkspace('synthetic-happytohelp-history'),token=w.tokens.owner,base=`/api/management/projects/${w.projectId}`,boxes=base+'/mailboxes'
  const ok=(path,body,method)=>app.ok(path,{token,body,method})
  const tables=['ticket_contact_origins','contacts','context_subjects','conversations','messages','media','workspace_tags','conversation_tags','move_in_conversations','move_in_message_sources','move_in_attachment_bytes','move_in_origins']
  const snapshot=async()=>Object.fromEntries(await Promise.all(tables.map(async table=>[table,(await app.sql(`SELECT * FROM ${table}`)).map(row=>JSON.stringify(row)).sort()])))
  const other=await app.seedWorkspace('synthetic-happytohelp-history-other')
  const restricted=(await ok(base+'/roles',{name:'History without integration access',base:'admin',permissions:[]})).data
  await ok(`${base}/agents/${w.users.admin}`,{role:restricted.id},'PUT')
  for(const provider of ['gmail','microsoft','imap']){
   if(provider==='microsoft'){
    // From here on the person who answered from their own address belongs to the workspace.
    await app.db.prepare("INSERT INTO users(id,email,name,created_at) VALUES('answering-teammate','synthetic-happytohelp-imap@example.test','Alex',0)").run()
    await app.db.prepare("INSERT INTO memberships(user_id,project_id,role) VALUES('answering-teammate',?,'operator')").bind(w.projectId).run()
   }
   // Scope and PKCE assertions inspect the real authorization redirect.
   let box
   if(provider==='imap')box=(await ok(boxes+'/imap',{mode:'history',address:'synthetic-happytohelp-imap@example.test',imapHost:'imap.synthetic.example',username:'synthetic-happytohelp-1',password:secret,smtpHost:'smtp.synthetic.example',smtpPassword:'must-not-store'})).data
   else{
    const auth=new URL((await ok(boxes+'/connect',{provider,mode:'history'})).url),scopes=auth.searchParams.get('scope').split(' ')
    assert.equal(scopes.some(scope=>/send|settings\.basic|write/i.test(scope)),false);assert.ok(scopes.includes(provider==='gmail'?'https://www.googleapis.com/auth/gmail.readonly':'Mail.Read'))
    const callback=`/api/management/mailboxes/oauth/${provider}/callback?state=${auth.searchParams.get('state')}&code=synthetic-happytohelp-1`
    assert.equal((await app.call(callback,{token:other.tokens.owner})).status,403)
    assert.equal((await app.call(callback,{token})).status,302)
    box=(await ok(boxes)).data.find(value=>value.provider===provider)
   }
   if(provider==='imap'){
    const tables=['conversations','conversation_outbox','workflow_events']
    const counts=()=>Promise.all(tables.map(table=>app.first('SELECT count(*) n FROM '+table+' WHERE project_id=?',w.projectId)))
    const before=await counts()
    const live=await app.call('/api/integrations/email/inbound',{headers:{Authorization:'Bearer '+secret},body:{messageId:'synthetic-happytohelp-live-to-history',to:box.address,from:'synthetic-happytohelp-live-sender@example.test',subject:'Live delivery to a history-only mailbox',text:'This delivery must be refused.'}})
    assert.equal(live.status,404)
    await app.drainJobs()
    assert.deepEqual(await counts(),before,'live inbound creates no ticket, outbox row or workflow event')
   }
   const initial=await snapshot()
   const cipher=(await app.first('SELECT credential_cipher FROM mailbox_connections WHERE id=?',box.id)).credential_cipher,[iv,data]=cipher.split('.')
   const key=await crypto.subtle.importKey('raw',Buffer.alloc(32,7),'AES-GCM',false,['decrypt']),credentials=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(iv,'base64'),additionalData:Buffer.from(`${w.projectId}:mailbox:${box.id}`)},key,Buffer.from(data,'base64'))))
   assert.equal(Object.keys(credentials).some(key=>key.startsWith('smtp')),false,'no send credential in secret custody')
   assert.equal(box.mode,'history');assert.equal(box.addresses.every(value=>!value.can_send),true)
   assert.equal((await app.call(`${boxes}/${box.id}/history/folders`,{token:w.tokens.operator})).status,403)
   assert.equal((await app.call(`${boxes}/${box.id}/history/folders`,{token:w.tokens.admin})).status,403,'custom admin without integration permission cannot enumerate folders')
   const folders=(await ok(`${boxes}/${box.id}/history/folders`)).data;assert.ok(folders.some(folder=>folder.id==='Archive'))
   const prior=await app.first('SELECT count(*) n FROM conversations WHERE project_id=?',w.projectId)
   const read=await ok(`${boxes}/${box.id}/history`,{folders:['Archive','Sent']});assert.equal(read.messages,provider==='imap'?4:2)
   await app.drainJobs()
   const runId=read.data.id,runPath=`/api/move-in/projects/${w.projectId}/imports/${runId}`
   let review=(await ok(runPath)).data;assert.equal(review.state,'ready');assert.equal(review.error,null);assert.equal(review.plan.counts.rejected,0,JSON.stringify(review.plan))
   assert.equal((await app.first('SELECT count(*) n FROM conversations WHERE project_id=?',w.projectId)).n,prior.n,'review before native import')
   await ok(runPath+'/apply',{fingerprint:review.plan.fingerprint});await app.drainJobs()
   review=(await ok(runPath)).data;assert.equal(review.state,'completed',JSON.stringify(review));assert.equal(review.error,null)
   const conversations=await app.sql("SELECT c.* FROM conversations c JOIN move_in_conversations i ON i.conversation_id=c.id WHERE c.project_id=? AND i.vendor='mailbox'",w.projectId)
   assert.equal(conversations.length,prior.n+1)
   const latest=conversations.at(-1),rows=await app.sql('SELECT * FROM messages WHERE conversation_id=? ORDER BY revision',latest.id)
   assert.equal(rows.length,2);assert.match(rows[0].content,/café/);assert.deepEqual(rows.map(m=>m.actor_role),provider==='gmail'?['contact','contact']:['contact','operator'],'a teammate who answered from their own address is the team')
   assert.deepEqual((await app.sql('SELECT t.name FROM conversation_tags h JOIN workspace_tags t ON t.id=h.tag_id WHERE h.conversation_id=? ORDER BY t.name',latest.id)).map(tag=>tag.name),provider==='gmail'?['Archive','Mailbox history: gmail','STARRED','Sent','To do/Alex']:['Archive','Mailbox history: '+provider,'Sent'],'folders and labels stay visible as tags')
   const {messages,original_requester}=await ok('/api/conversations/'+latest.id+'/messages')
   assert.deepEqual(original_requester,{kind:'unknown'})
   assert.equal(messages[0].author.kind,'contact')
   assert.match(messages[0].author.ref,/^[a-f0-9]{32}$/)
   assert.deepEqual(messages.map(m=>m.id),rows.map(m=>m.id))
   assert.equal(messages[1].author.kind,provider==='gmail'?'contact':'unknown')
   assert.doesNotMatch(JSON.stringify(messages.map(m=>m.author)),/@|mailbox|name/)
   if(provider==='imap'){
    const sourceAuthor=await app.first('SELECT author_json FROM move_in_message_sources WHERE message_id=?',rows[1].id)
    assert.equal(JSON.parse(sourceAuthor.author_json).name,'Unknown source author')
    assert.equal(await app.first('SELECT id FROM contacts WHERE project_id=? AND email=?',w.projectId,box.address),null)
   }
   const media=await app.sql('SELECT * FROM media WHERE conversation_id=?',latest.id);assert.equal(media.length,2)
   const download=await app.request(`/api/conversations/${latest.id}/media/${media[0].id}`,{token});assert.equal(download.status,200);assert.match(await download.text(),/synthetic-happytohelp receipt/)
   const contact=await app.first('SELECT * FROM contacts WHERE id=?',latest.contact_id),visitor='synthetic-happytohelp-visitor-'+provider
   await app.db.prepare("INSERT INTO sessions(token_hash,actor_id,project_id,role,contact_id,expires_at) VALUES(?,?,?,'contact',?,?)").bind(sha(visitor),contact.id,w.projectId,contact.id,Date.now()+3600000).run()
   assert.equal((await app.call(`/api/conversations/${latest.id}`,{token:visitor})).status,404)
   assert.equal((await app.call(`/api/conversations/${latest.id}/messages`,{token:visitor})).status,404)
   const listed=await app.ok('/api/conversations',{token:visitor});assert.equal(listed.conversations.some(c=>c.id===latest.id),false)
   await app.db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(sha(visitor)).run()
   assert.equal((await app.first('SELECT count(*) n FROM conversation_outbox WHERE project_id=?',w.projectId)).n,0)
   assert.equal((await app.first('SELECT count(*) n FROM ticket_sla_state WHERE project_id=?',w.projectId)).n,0)
   assert.equal((await app.first('SELECT count(*) n FROM ai_generations WHERE project_id=?',w.projectId)).n,0)
   assert.deepEqual(await app.takeJobs(),[])
   for(const table of ['workflow_events','operator_notifications','notification_inbox','local_jobs'])assert.equal((await app.first(`SELECT count(*) n FROM ${table} WHERE project_id=?`,w.projectId)).n,0,table+' stays inert')
   const report=await ok(base.replace('/management/','/dashboard/')+'/reports?period=custom&start=2026-11-10&end=2026-11-11');assert.equal(report.volume,0,'history excluded from Reports')
   const beforeSend=requests.length,send=await app.call(`${base.replace('/management/','/dashboard/')}/tickets`,{token,body:{kind:'email',localId:'synthetic-happytohelp-send-'+provider,requesterEmail:'synthetic-happytohelp-refused@example.test',mailboxId:box.id,subject:'Must refuse',content:'Do not send'}})
   assert.ok(send.status>=400,JSON.stringify(send.data));assert.match(JSON.stringify(send.data),/Import history only|live mail/);assert.equal(requests.length,beforeSend)
   assert.equal((await app.call(`${boxes}/${box.id}/poll`,{token,body:{}})).status,409)
   const beforeRepeat=await snapshot()
   const repeat=await ok(`${boxes}/${box.id}/history`,{folders:['Archive','Sent']});await app.drainJobs();assert.equal(repeat.data.id,runId)
   assert.equal((await app.first('SELECT count(*) n FROM conversations WHERE project_id=?',w.projectId)).n,prior.n+1)
   assert.deepEqual(await snapshot(),beforeRepeat,'repeat preserves every imported business row')
   const beforeCron=requests.length;await app.scheduled();await app.drainJobs();assert.equal(requests.length,beforeCron,'history never polls in cron');const scheduledReads=requests.length-beforeCron
   if(browserProof&&provider==='imap')await browserProof({app,w,box})
   await ok(runPath+'/undo',{});await app.drainJobs();const undone=(await ok(runPath)).data;assert.equal(undone.state,'undone',JSON.stringify(undone));assert.equal(undone.error,null)
   assert.equal((await app.first('SELECT count(*) n FROM conversations WHERE project_id=?',w.projectId)).n,prior.n)
   assert.equal((await app.first('SELECT count(*) n FROM media WHERE project_id=?',w.projectId)).n,0)
   assert.deepEqual(await snapshot(),initial,'undo restores every imported business table exactly')
   if(provider==='gmail'){
    const again=await ok(`${boxes}/${box.id}/history`,{folders:['Archive','Sent']});assert.notEqual(again.data.id,runId,'reimport after undo has its own immutable journal');await app.drainJobs();const againPath=`/api/move-in/projects/${w.projectId}/imports/${again.data.id}`,againReview=(await ok(againPath)).data;assert.equal(againReview.state,'ready');await ok(againPath+'/apply',{fingerprint:againReview.plan.fingerprint});await app.drainJobs();assert.equal((await app.first('SELECT count(*) n FROM messages WHERE project_id=?',w.projectId)).n,raws.length);await ok(againPath+'/undo',{});await app.drainJobs();assert.deepEqual(await snapshot(),initial)
   }
   results.push({provider,sourceMessages:raws.length,importedThreads:1,importedMessages:rows.length,attachments:media.length,repeat:'no-op',undo:'exact',send:'refused',customerRead:'refused',scheduledReads,...(provider==='imap'?{liveInbound:'404; no ticket, outbox row or workflow event',teamReply:'Unknown source author',sparseUids:[1,900000]}:{})})
   const publicState=JSON.stringify(await ok(boxes))+JSON.stringify(await app.sql('SELECT * FROM audit_events WHERE project_id=?',w.projectId))
   assert.equal(publicState.includes(secret),false);assert.equal(publicState.includes('must-not-store'),false)
   if(provider!=='imap'){
    const live=new URL((await ok(`${boxes}/${box.id}/live`,{})).url);assert.ok(/send/i.test(live.searchParams.get('scope')))
    // Do not complete consent: inspection of the later request must leave history mode intact.
    assert.equal((await ok(boxes)).data.find(b=>b.id===box.id).mode,'history')
    const broad=new URL((await ok(boxes+'/connect',{provider,mode:'history'})).url),beforeBroad=await app.first('SELECT credential_cipher FROM mailbox_connections WHERE id=?',box.id)
    assert.equal((await app.call(`/api/management/mailboxes/oauth/${provider}/callback?state=${broad.searchParams.get('state')}&code=synthetic-happytohelp-broad`,{token})).status,502,'a provider token with send permissions is never stored')
    assert.deepEqual(await app.first('SELECT credential_cipher FROM mailbox_connections WHERE id=?',box.id),beforeBroad)
    assert.equal((await app.call(`/api/management/mailboxes/oauth/${provider}/callback?state=${live.searchParams.get('state')}&code=synthetic-happytohelp-live`,{token})).status,302)
    const activated=(await ok(boxes)).data.find(b=>b.id===box.id);assert.equal(activated.mode,'live');assert.equal(activated.cursor,null);assert.ok(activated.addresses.some(a=>a.can_send))
    await app.ok(`${boxes}/${box.id}`,{token,method:'DELETE'})
   }
  }
  if(process.env.H2H_HISTORY_RECEIPT)await writeFile(process.env.H2H_HISTORY_RECEIPT,JSON.stringify({providers:results,mailboxMethods:[...new Set(requests.filter(r=>!r.path.endsWith('/token')&&r.path!=='/socket').map(r=>r.method))],imapCommands:[...new Set(commands)].filter(c=>c!=='LOGIN')},null,2)+'\n')
 }finally{await app.close()}
}

export const mailEdge=`export const connect=${fakeTlsConnect.toString()}`
/** An invented mailbox that people answer from, over IMAP and over the Gmail API, with everything it was ever asked. */
export function playedMailbox({address='help@desk.example',password='app-password',sent='Sent Items'}={}){
 const mails=[],asked=[],changes=[],sessions=new Map(),kept={password,scopes:null};let next=0
 const month=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],two=n=>String(n).padStart(2,'0')
 const internal=at=>{const d=new Date(at);return `${two(d.getUTCDate())}-${month[d.getUTCMonth()]}-${d.getUTCFullYear()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} +0000`}
 const put=(folder,{from,to=address,subject,text='',at=Date.now(),answers,headers={},body,labels=[]})=>{
  const uid=++next,id=`<m${uid}@${from.split('@').at(-1).replace('>','')}>`,all={From:from,To:to,Subject:subject,Date:new Date(at).toUTCString(),'Message-ID':id,...(answers?{'In-Reply-To':answers.id,References:[...answers.references,answers.id].join(' ')}:{}),'MIME-Version':'1.0','Content-Type':'text/plain; charset=utf-8',...headers}
  const head=Object.entries(all).filter(([,value])=>value!==undefined).map(([name,value])=>`${name}: ${value}\r\n`).join(''),mail={uid,id,folder,at,head,raw:Buffer.from(head+'\r\n'+(body??text+'\r\n')),text,references:answers?[...answers.references,answers.id]:[],thread:answers?.thread??'t'+uid,flags:new Set(),labels:folder===sent?['SENT']:['INBOX','UNREAD',...labels]}
  mails.push(mail);changes.push(mail.thread);return mail
 }
 const at=folder=>mails.filter(mail=>mail.folder===folder),since=text=>{const [d,m,y]=text.split('-');return Date.UTC(Number(y),month.indexOf(m),Number(d))}
 const imap=line=>{
  const [,tag,command]=line.match(/^(A\d+) (.*)\r\n$/s)??[];assert.ok(tag,'one command on one line')
  const ok=(lines=[])=>Buffer.concat([...lines.map(item=>typeof item==='string'?Buffer.from(item+'\r\n'):item),Buffer.from(`${tag} OK done\r\n`)])
  if(command.startsWith('LOGIN ')){asked.push('LOGIN');return command===`LOGIN "${address}" "${kept.password}"`?ok():Buffer.from(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`)}
  asked.push(command);let match
  if(command==='LIST "" "*"')return ok(['* LIST (\\HasNoChildren) "/" INBOX','* LIST (\\HasNoChildren) "/" Archive',`* LIST (\\HasNoChildren) "/" "${sent}"`])
  if(match=command.match(/^EXAMINE (?:"(.+)"|(.+))$/)){this_.folder=match[1]??match[2];return ok([`* ${at(this_.folder).length} EXISTS`,'* OK [UIDVALIDITY 9] stable',`* OK [UIDNEXT ${next+1}] next`])}
  const here=at(this_.folder)
  if(match=command.match(/^UID SEARCH (ANSWERED )?SINCE (\S+)$/))return ok(['* SEARCH '+here.filter(mail=>mail.at>=since(match[2])&&(!match[1]||mail.flags.has('Answered'))).map(mail=>mail.uid).join(' ')])
  if(match=command.match(/^UID SEARCH HEADER MESSAGE-ID "(.+)"$/))return ok(['* SEARCH '+here.filter(mail=>mail.id===match[1]).map(mail=>mail.uid).join(' ')])
  if(match=command.match(/^UID FETCH ([\d,]+) \(UID INTERNALDATE BODY\.PEEK\[HEADER\.FIELDS \(([A-Z -]+)\)\]\)$/)){const wanted=new Set(match[2].toLowerCase().split(' '));return ok(match[1].split(',').flatMap(uid=>here.filter(mail=>mail.uid===Number(uid))).map((mail,i)=>{const bytes=Buffer.from(mail.head.split('\r\n').filter(line=>wanted.has(line.split(':')[0].toLowerCase())).join('\r\n')+'\r\n\r\n');return Buffer.concat([Buffer.from(`* ${i+1} FETCH (UID ${mail.uid} INTERNALDATE "${internal(mail.at)}" BODY[HEADER.FIELDS (${match[2]})] {${bytes.length}}\r\n`),bytes,Buffer.from(')\r\n')])}))}
  if(match=command.match(/^UID FETCH ([\d,]+) \(UID BODY\.PEEK\[\]<0\.(\d+)>\)$/))return ok(match[1].split(',').flatMap(uid=>here.filter(mail=>mail.uid===Number(uid))).map((mail,i)=>{const bytes=mail.raw.subarray(0,Number(match[2]));return Buffer.concat([Buffer.from(`* ${i+1} FETCH (UID ${mail.uid} BODY[]<0> {${bytes.length}}\r\n`),bytes,Buffer.from(')\r\n')])}))
  return Buffer.from(`${tag} BAD not a command that only reads\r\n`)
 }
 let this_
 const threads=()=>[...new Set(mails.filter(mail=>mail.labels.length).map(mail=>mail.thread))],message=(mail,format)=>({id:'g'+mail.uid,threadId:mail.thread,labelIds:mail.labels,internalDate:String(mail.at),payload:{mimeType:'text/plain',headers:mail.head.trim().split('\r\n').map(line=>({name:line.slice(0,line.indexOf(':')),value:line.slice(line.indexOf(':')+2)})),...(format==='full'?{body:{data:Buffer.from(mail.text).toString('base64url')}}:{})}})
 const google=async(request,url)=>{
  asked.push(`${request.method} ${url.pathname.replace('/gmail/v1/users/me','')}`)
  if(url.pathname==='/token'){const scope=new URLSearchParams(await request.text()).get('scope');return Response.json({access_token:'synthetic',refresh_token:'synthetic',expires_in:3600,scope:scope??kept.scopes})}
  if(request.method!=='GET')return new Response(null,{status:403})
  const path=url.pathname.replace('/gmail/v1/users/me',''),q=url.searchParams
  if(path==='/profile')return Response.json({emailAddress:address,historyId:String(1000+changes.length)})
  if(path==='/threads')return Response.json({threads:threads().filter(id=>mails.some(mail=>mail.thread===id&&mail.labels.includes(q.get('labelIds'))&&mail.at/1000>=Number(q.get('q').slice(6)))).map(id=>({id}))})
  if(path==='/history'){const from=Number(q.get('startHistoryId'))-1000;return Response.json({historyId:String(1000+changes.length),...(changes.length>from?{history:changes.slice(from).map((threadId,i)=>({id:String(1001+from+i),messages:[{id:'x',threadId}]}))}:{})})}
  let match
  if(match=path.match(/^\/threads\/(.+)$/)){const all=mails.filter(mail=>mail.thread===match[1]);return all.length?Response.json({messages:all.map(mail=>message(mail,'metadata'))}):new Response(null,{status:404})}
  if(match=path.match(/^\/messages\/g(\d+)$/))return Response.json(message(mails.find(mail=>mail.uid===Number(match[1])),'full'))
  return new Response(null,{status:404})
 }
 return {address,asked,mails,
  arrives:mail=>put('INBOX',mail),
  /** A person answers in the mail program: the answer lies among the sent mail. */
  answers:(mail,text,{from=address,...more}={})=>put(sent,{from,to:'customer@else.example',subject:'Re: ',text,answers:mail,...more}),
  flag:(mail,flag)=>{mail.flags.add(flag);changes.push(mail.thread)},
  archives:mail=>{mail.folder='Archive';mail.labels=['ARCHIVED'];changes.push(mail.thread)},
  changesPassword:()=>{kept.password=randomUUID()},
  async answersRequest(request){
   const url=new URL(request.url)
   if(url.hostname!=='synthetic-mail-edge.example'){if(url.searchParams.get('scope'))kept.scopes=url.searchParams.get('scope');return google(request,url)}
   const body=await request.json()
   if(body.open){asked.push(`CONNECT ${body.address.hostname}:${body.address.port}`);sessions.set(body.id,{});return new Response('* OK ready\r\n')}
   this_=sessions.get(body.id);return new Response(imap(Buffer.from(body.data).toString()))
  }}
}
/** The first days beside a mailbox that people go on answering from: who waits is listed, and the mailbox is only read. */
export async function mailboxFollowJourney(provider){
 const hour=3600_000,day=24*hour,ago=ms=>Date.now()-ms,box=playedMailbox({sent:provider==='gmail'?'[Gmail]/Sent Mail':'Gesendet'})
 const old=box.arrives({from:'Ola <ola@else.example>',subject:'Two seats',text:'Can I add two seats?',at:ago(40*day)});box.answers(old,'Yes, under Billing.',{at:ago(39*day)})
 const first=box.arrives({from:'Tess <tess@else.example>',subject:'Export stops',text:'The export stops at row 500.',at:ago(9*day)}),asked=box.answers(first,'Which browser is it?',{at:ago(8*day)}),again=box.arrives({from:'Tess <tess@else.example>',subject:'Re: Export stops',text:'Firefox.',at:ago(7*day),answers:asked})
 const hugo=box.arrives({from:'=?utf-8?q?Hugo_M=C3=BCller?= <hugo@third.example>',subject:'Invoice',text:'Please send it again.',at:ago(hour)})
 const done=box.arrives({from:'Dora <dora@else.example>',subject:'Thanks',text:'How do I sign in?',at:ago(3*day)});box.answers(done,'With the link.',{from:'kim@desk.example',at:ago(2*day)})
 const phone=box.arrives({from:'Pia <pia@else.example>',subject:'Call me',text:'Please call.',at:ago(2*day)});if(provider==='imap')box.flag(phone,'Answered');else box.answers(phone,'We called.',{at:ago(day)})
 box.arrives({from:'News <news@letters.example>',subject:'Our news',text:'Buy.',at:ago(hour),headers:{'List-Unsubscribe':'<https://letters.example/u>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}})
 box.arrives({from:'Away <away@else.example>',subject:'Out of office',text:'Back on Monday.',at:ago(hour),headers:{'Auto-Submitted':'auto-replied'}})
 const f=await followInstallation({socketModule:mailEdge,bindings:{GOOGLE_MAIL_CLIENT_ID:'synthetic',GOOGLE_MAIL_CLIENT_SECRET:'synthetic'},outbound:request=>box.answersRequest(request)}),{app,call}=f,token=f.owner.token,boxes=`/api/management/projects/${f.owner.projectId}/mailboxes`
 const look=async()=>{const {id}=(await app.ok(boxes,{token})).data[0];await app.ok(`${boxes}/${id}/poll`,{token,body:{}});await f.settle();const last=await app.ok(`${boxes}/${id}/poll`,{token,body:{}});await f.settle();return last}
 const list=async()=>{const page=await call('conversations.list',{needs_reply:true,oldest_first:true});assert.equal(page.refused,undefined,JSON.stringify(page));return {...page,names:page.conversations.map(row=>row.subject)}}
 try{
  if(provider==='gmail'){
   const auth=new URL((await app.ok(boxes+'/connect',{token,body:{provider,mode:'follow'}})).url);assert.equal(auth.searchParams.get('scope'),'https://www.googleapis.com/auth/gmail.readonly')
   await app.call(`/api/management/mailboxes/oauth/gmail/callback?state=${auth.searchParams.get('state')}&code=synthetic`,{token,status:302})
  }else{
   // No server has to be allowed first: this road opens no way to send.
   const body={mode:'follow',address:box.address,username:box.address,imapHost:'imap.example.com',password:'app-password'}
   assert.equal((await app.call(boxes+'/imap',{token,body:{...body,password:'wrong'}})).status,502)
   assert.equal((await app.call(boxes+'/imap',{token,body:{...body,imapHost:'localhost'}})).status,400)
   await app.ok(boxes+'/imap',{token,body})
  }
  const [connected]=(await app.ok(boxes,{token})).data;assert.equal(connected.mode,'follow');assert.equal(connected.addresses.some(row=>row.can_send),false)
  assert.equal((await list()).followed_mailboxes[0].state,'reading')
  // The scheduled minute reads it, without anybody asking.
  await app.scheduled();await f.settle();await app.scheduled();await f.settle()
  const page=await list();assert.deepEqual(page.names,['Export stops','Invoice']);assert.deepEqual([page.followed_mailboxes[0].state,page.followed_mailboxes[0].left_out],['up_to_date',2])
  const [tess,invoice]=page.conversations;assert.equal(tess.other_desk.source,'mailbox');assert.ok(Math.abs(tess.waiting_since-again.at)<1000);assert.equal(invoice.requester.name,'Hugo Müller')
  assert.deepEqual((await call('conversations.read',{id:tess.id})).messages.map(message=>message.content),['The export stops at row 500.','Which browser is it?','Firefox.'])
  const draft={id:tess.id,content:'Please try Firefox 140.',draft_id:null,revision:tess.revision,last_message_id:tess.last_message_id};assert.equal((await call('conversations.draft',draft)).refused,undefined)
  const sending=await call('conversations.reply',{id:tess.id,content:'Hello',revision:tess.revision,last_message_id:tess.last_message_id});assert.ok(sending.refused,JSON.stringify(sending))
  // A person answers there, and another conversation is put away without an answer.
  box.answers(again,'It is fixed.');box.archives(hugo);const zoe=box.arrives({from:'Zoe <zoe@else.example>',subject:'New here',text:'Do you have an API?',at:ago(60_000)})
  await look();assert.deepEqual((await list()).names,['New here'])
  box.arrives({from:'Tess <tess@else.example>',subject:'Re: Export stops',text:'It stops again.',answers:again});await look()
  const back=await list();assert.deepEqual(back.names,['New here','Export stops']);assert.equal(back.conversations[1].id,tess.id,'the same person goes on in the same ticket')
  const runs=async()=>(await app.first("SELECT count(*) n FROM move_in_runs WHERE vendor='mailbox'")).n,before=await runs();await look();assert.equal(await runs(),before,'a look with nothing new leaves nothing behind')
  if(provider==='imap'){
   box.changesPassword();box.answers(zoe,'Yes.');assert.equal((await app.call(`${boxes}/${connected.id}/poll`,{token,body:{}})).status,502);assert.equal((await list()).followed_mailboxes[0].state,'sign_in_ended')
  }
  await app.ok(`${boxes}/${connected.id}`,{token,method:'DELETE'});const count=box.asked.length;await app.scheduled();await f.settle();assert.equal(box.asked.length,count,'nothing is read after Disconnect');assert.equal((await list()).followed_mailboxes[0].state,'disconnected')
  // What the mailbox itself was asked is the proof that nothing there changed.
  const only=provider==='gmail'?/^(GET \/(profile|threads|history|messages)|POST \/token$)/:/^(CONNECT imap\.example\.com:993|LOGIN|LIST|EXAMINE|UID SEARCH|UID FETCH [\d,]+ \(UID (INTERNALDATE )?BODY\.PEEK)/
  assert.deepEqual(box.asked.filter(line=>!only.test(line)),[]);assert.deepEqual(app.requests.filter(({url})=>!/^https:\/\/(synthetic-mail-edge\.example|oauth2\.googleapis\.com|gmail\.googleapis\.com)\//.test(url)),[],'nothing left for anywhere else')
  for(const table of ['email_deliveries','conversation_outbox','workflow_events','operator_notifications','ai_generations'])assert.equal((await app.first(`SELECT count(*) n FROM ${table}`)).n,0,table)
 }finally{await app.close()}
}
