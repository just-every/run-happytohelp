import assert from 'node:assert/strict'
import {startApp} from '../../journeys/kit/app.mjs'

// Provider HTTP response shapes from Gmail REST users/profile, settings/sendAs,
// messages/list+get and history/list, and Microsoft Graph /me, message/delta and
// MIME sendMail. Identifiers/addresses are synthetic; only the HTTP edge is fake.
// https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages
// https://learn.microsoft.com/en-us/graph/api/message-delta
// https://learn.microsoft.com/en-us/graph/api/user-sendmail
const b64=value=>Buffer.from(value).toString('base64url')
const mime=(provider,address,id)=>`From: Customer <customer@example.com>\r\nTo: ${address}\r\nSubject: Shipment arrives damaged\r\nMessage-ID: <${id}@example.com>\r\nAuthentication-Results: ${provider==='gmail'?'mx.google.com; dkim=pass header.d=example.com; dmarc=pass header.from=example.com':'spf=pass smtp.mailfrom=example.com; dkim=pass header.d=example.com; dmarc=pass action=none header.from=example.com; compauth=pass reason=100'}\r\nContent-Type: text/plain\r\n\r\nPlease replace the damaged shipment.`

export async function mailboxProviderJourney(){
 const sent=[],notices=[],receipts=[],stops=[],authorization=[],failures={gmail:false,microsoft:false},slowDown=[429,403,429,429],accounts=new Map(),polls=[]
 let noticeFailure=false,later=false,closed=false,away='',listed=0
 const addresses={gmail:'gmail.support@example.test',microsoft:'m365.support@example.test'}
 const app=await startApp({captureQueue:true,bindings:{APP_ORIGIN:'https://app.example',INBOUND_EMAIL_TOKEN:'gateway-fixture',EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'installation-fixture',EMAIL_FROM:'support@example.test',INTEGRATION_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64'),GOOGLE_MAIL_CLIENT_ID:'google-client-fixture',GOOGLE_MAIL_CLIENT_SECRET:'google-secret-fixture',MICROSOFT_MAIL_CLIENT_ID:'microsoft-client-fixture',MICROSOFT_MAIL_CLIENT_SECRET:'microsoft-secret-fixture'},outbound:async request=>{
  const url=new URL(request.url),provider=url.hostname.includes('google')?'gmail':'microsoft',base='https://gmail.googleapis.com/gmail/v1/users/me'
  if(url.hostname==='api.resend.com'){const body=await request.json();if(/^Not (delivered|added):/.test(body.subject)){notices.push(body);if(noticeFailure)return new Response(null,{status:503})}if(/has stopped bringing mail/.test(body.subject))stops.push(body);return Response.json({id:crypto.randomUUID()})}
  if(url.pathname.endsWith('/token')){const body=new URLSearchParams(await request.text());authorization.push(body);assert.ok(body.get('code_verifier')||body.get('grant_type')==='refresh_token');const account=accounts.get(body.get('code'));return Response.json({access_token:account?.code||provider+'-access-fixture',refresh_token:provider+'-refresh-fixture',expires_in:3600,token_type:'Bearer',scope:provider==='gmail'?'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.settings.basic':'Mail.Read Mail.Send User.Read'})}
  const account=accounts.get(request.headers.get('authorization')?.replace(/^Bearer /,''))
  if(account){
   if(url.pathname.endsWith('/settings/sendAs'))return Response.json({sendAs:[{sendAsEmail:account.address,isPrimary:true,isDefault:true,verificationStatus:'accepted'}]})
   if(url.pathname.endsWith('/profile')&&!account.failure)return Response.json({emailAddress:account.address,historyId:String(account.history)})
   polls.push(account.address)
   if(account.failure)return new Response(null,{status:account.failure})
   if(url.href.startsWith(base+'/messages?'))return Response.json({messages:account.messages.map(message=>({id:message.id})),resultSizeEstimate:account.messages.length})
   if(url.pathname.endsWith('/history'))return Response.json({history:account.messages.filter(message=>message.history>Number(url.searchParams.get('startHistoryId'))).map(message=>({id:String(message.history),messagesAdded:[{message:{id:message.id,labelIds:['INBOX']}}]})),historyId:String(account.history)})
   const id=url.pathname.match(/\/messages\/([^/]+)$/)?.[1],message=account.messages.find(message=>message.id===id)
   if(message?.oversized)return new Response('',{headers:{'content-length':String(40*1024*1024)}})
   if(message)return Response.json({id:message.id,labelIds:['INBOX'],historyId:String(message.history),raw:b64(message.raw)})
   throw new Error('Unexpected Gmail account edge '+url.pathname)
  }
  if(url.href===base+'/profile')return Response.json({emailAddress:addresses.gmail,messagesTotal:41,threadsTotal:22,historyId:'451'})
  if(url.pathname.endsWith('/settings/sendAs'))return Response.json({sendAs:[{sendAsEmail:addresses.gmail,displayName:'Parcel Support',isPrimary:true,isDefault:true,verificationStatus:'accepted'},{sendAsEmail:'returns@example.test',displayName:'Returns',verificationStatus:'accepted'}]})
  if(url.pathname==='/v1.0/me')return Response.json({id:'directory-user',mail:addresses.microsoft,userPrincipalName:addresses.microsoft,proxyAddresses:['SMTP:'+addresses.microsoft,'smtp:billing@example.test']})
  if(url.pathname.endsWith('/messages/send')){const raw=Buffer.from((await request.json()).raw,'base64url').toString();(/^Request \S+ received$/.test(Buffer.from(raw.match(/^Subject: =\?UTF-8\?B\?(.*)\?=/m)[1],'base64').toString())?receipts:sent).push({provider,raw});return Response.json({id:'sent-message-gmail',threadId:'thread-gmail',labelIds:['SENT']})}
  if(url.pathname.endsWith('/sendMail')){sent.push({provider,raw:Buffer.from(await request.text(),'base64').toString()});return new Response(null,{status:202})}
  if(failures[provider])return new Response(null,{status:401})
  if(url.pathname.endsWith('/sentitems/messages/delta'))return Response.json({value:[],'@odata.deltaLink':'https://graph.microsoft.com/v1.0/me/mailFolders/sentitems/messages/delta?$deltatoken=none'})
  if(url.pathname.endsWith('/messages/delta'))return Response.json({'@odata.context':'https://graph.microsoft.com/v1.0/$metadata#Collection(message)','@odata.deltaLink':"https://graph.microsoft.com/v1.0/me/mailfolders('inbox')/messages/delta?$deltatoken=opaque",value:[{id:'AAMk-message-001'}]})
  if(url.pathname.endsWith('/$value'))return new Response(mime('microsoft',addresses.microsoft,'graph-first'),{headers:{'Content-Type':'message/rfc822'}})
  // Two customers wrote while the mailbox was disconnected; the office archived one of them.
  if(url.pathname.endsWith('/history')&&away==='forgotten')return new Response(null,{status:404})
  if(url.pathname.endsWith('/history')&&away)return Response.json({history:['004','006'].map((id,at)=>({id:String(460+at),messagesAdded:[{message:{id:'18f-message-'+id,labelIds:['INBOX']}}]})),historyId:'461'})
  if(/18f-message-00[467]$/.test(url.pathname)){const id=url.pathname.slice(-3);return Response.json({id:'18f-message-'+id,threadId:'18f-thread-'+id,labelIds:id==='006'?[]:['INBOX'],historyId:'46'+id.at(-1),raw:b64(mime('gmail',addresses.gmail,'gmail-away-'+id).replace('<customer@example.com>',`<away-${id}@example.com>`))})}
  if(url.pathname.endsWith('/threads/18f-thread-001'))return Response.json({id:'18f-thread-001',messages:['','-later','-answer'].map((part,at)=>({id:'18f-message-001'+part,threadId:'18f-thread-001',labelIds:['INBOX'],internalDate:String(1700000000000+at)}))})
  if(url.href.startsWith(base+'/messages?')&&away){listed++;return Response.json({messages:['007','004','001'].map(id=>({id:'18f-message-'+id})),resultSizeEstimate:3})}
  if(url.href.startsWith(base+'/messages?'))return Response.json({messages:[{id:'18f-message-001-answer',threadId:'18f-thread-001'},{id:'18f-message-001-later',threadId:'18f-thread-001'},{id:'18f-message-001',threadId:'18f-thread-001'}],resultSizeEstimate:3})
  // A teammate answered long ago from their own address, and told only the office.
  if(url.pathname.endsWith('/messages/18f-message-001-answer'))return Response.json({id:'18f-message-001-answer',threadId:'18f-thread-001',labelIds:['INBOX'],historyId:'451',raw:b64(mime('gmail',addresses.gmail,'gmail-first-answer').replace('Customer <customer@example.com>','Owner <owner-mailboxes@example.test>').replaceAll('header.d=example.com','header.d=example.test').replaceAll('header.from=example.com','header.from=example.test').replace('Content-Type:','In-Reply-To: <gmail-first@example.com>\r\nContent-Type:').replace('Please replace the damaged shipment.','A new one leaves today.'))})
  if(url.pathname.endsWith('/messages/18f-message-001-later'))return Response.json({id:'18f-message-001-later',threadId:'18f-thread-001',labelIds:['INBOX'],historyId:'451',raw:b64(mime('gmail',addresses.gmail,'gmail-first-later').replace('Please replace the damaged shipment.','Any news?'))})
  if(url.pathname.endsWith('/messages/18f-message-001'))return Response.json({id:'18f-message-001',threadId:'18f-thread-001',labelIds:['INBOX'],historyId:'452',raw:b64(mime('gmail',addresses.gmail,'gmail-first'))})
  if(url.pathname.endsWith('/messages/18f-message-002')&&slowDown.length)return Response.json({error:{errors:[{domain:'usageLimits',reason:'rateLimitExceeded'}]}},{status:slowDown.shift()})
  if(url.pathname.endsWith('/messages/18f-message-002'))return Response.json({id:'18f-message-002',threadId:'18f-thread-002',labelIds:['INBOX'],historyId:'453',raw:b64(mime('gmail',addresses.gmail,'gmail-second').replace('<customer@example.com>','<second.customer@example.com>'))})
  if(url.pathname.endsWith('/messages/18f-message-005'))return Response.json({id:'18f-message-005',threadId:'18f-thread-001',labelIds:['INBOX'],historyId:'454',raw:b64(mime('gmail',addresses.gmail,'gmail-teammate-late').replace('Customer <customer@example.com>','Owner <owner-mailboxes@example.test>').replaceAll('header.d=example.com','header.d=example.test').replaceAll('header.from=example.com','header.from=example.test').replace('To: '+addresses.gmail,'To: customer@example.com\r\nCc: '+addresses.gmail).replace('Content-Type:','In-Reply-To: <gmail-first@example.com>\r\nContent-Type:').replace('Please replace the damaged shipment.','It arrived, thank you for waiting.'))})
  if(url.pathname.endsWith('/history')&&closed)return Response.json({history:[{id:'454',messagesAdded:[{message:{id:'18f-message-005',labelIds:['INBOX']}}]}],historyId:'454'})
  if(url.pathname.endsWith('/history'))return Response.json(later?{history:[{id:'453',messagesAdded:[{message:{id:'18f-message-002',labelIds:['INBOX']}}]}],historyId:'453'}:{history:[],historyId:'452'})
  if(url.hostname==='cloudflare-dns.com')return Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})
  throw new Error('Unexpected provider edge '+url)
 }})
 try{
  const workspace=await app.seedWorkspace('mailboxes'),base=`/api/management/projects/${workspace.projectId}/mailboxes`,token=workspace.tokens.owner
  const other=await app.seedWorkspace('mailboxes-other')
  for(const provider of ['gmail','microsoft']){
   const started=await app.ok(base+'/connect',{token,body:{provider,displayName:'Parcel Support'}}),url=new URL(started.url)
   assert.equal(url.searchParams.get('code_challenge_method'),'S256');assert.ok(url.searchParams.get('code_challenge'))
   const callback=`/api/management/mailboxes/oauth/${provider}/callback?state=${url.searchParams.get('state')}&code=provider-code-fixture`
   assert.equal((await app.call(callback,{token:other.tokens.owner})).status,403)
   assert.equal((await app.call(callback,{token})).status,302)
   assert.equal((await app.call(callback,{token})).status,403,'OAuth state is single use')
   const row=(await app.ok(base,{token})).data.find(row=>row.provider===provider)
   assert.equal(row.status,'connected');assert.equal(JSON.stringify(row).includes('access-fixture'),false)
   assert.equal((await app.first('SELECT credential_cipher FROM mailbox_connections WHERE id=?',row.id)).credential_cipher.includes('refresh-fixture'),false)
   await app.ok(`${base}/${row.id}/signatures/default`,{token,method:'PUT',body:{text:'Parcel Support team'}})
   await app.ok(`${base}/${row.id}/signatures/${workspace.users.owner}`,{token,method:'PUT',body:{text:'Alex | Parcel Support'}})
   const sync=await app.ok(`${base}/${row.id}/poll`,{token,body:{}});assert.equal(sync.received,provider==='gmail'?3:1)
   if(provider==='gmail'){
    const old=await app.sql('SELECT m.id,m.content,m.actor_role FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.mailbox_id=? ORDER BY m.revision',row.id)
    assert.deepEqual(old.map(message=>message.content),['Please replace the damaged shipment.','Any news?','A new one leaves today.'],'a page listed newest first is admitted in the order it was written')
    assert.equal(old[2].actor_role,'owner')
    await app.drainJobs();await app.scheduled();await app.drainJobs()
    assert.deepEqual([sent,(await app.first("SELECT disposition FROM notification_publications WHERE kind='message' AND work_id=?",old[2].id)).disposition],[[],'sent_directly'],'an old answer is mailed to nobody')
   }
   const message=await app.first('SELECT m.*,c.mailbox_id FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.mailbox_id=?',row.id)
   assert.ok(message,provider+' provider-authenticated mail becomes a ticket: '+JSON.stringify(await app.sql('SELECT state,error,conversation_id FROM inbound_emails')));assert.match(message.content,/damaged shipment/)
   assert.equal((await app.ok(`${base}/${row.id}/poll`,{token,body:{}})).received,0,'cursor redelivery creates no second message')
   await app.drainJobs()
   if(provider==='gmail'){
    later=true
    while(slowDown.length){
     await app.call(`${base}/${row.id}/poll`,{token,body:{}})
     assert.equal((await app.ok(base,{token})).data.find(m=>m.id===row.id).status,'connected','a request to slow down is no lost permission')
    }
    assert.equal((await app.ok(`${base}/${row.id}/poll`,{token,body:{}})).received,1)
    await app.until(async()=>{await app.drainJobs();await app.scheduled();return receipts.length},{message:'new mail is acknowledged'})
    // A teammate's own answer, with the office in copy, to a ticket that is Closed by now.
    await app.db.prepare("UPDATE conversations SET status_category='closed' WHERE id=?").bind(message.conversation_id).run()
    closed=true;assert.equal((await app.ok(`${base}/${row.id}/poll`,{token,body:{}})).failed,1);closed=false
    assert.equal(notices.length,1);assert.match(notices[0].text,/Your own mailbox sent it to customer@example\.com, so there is nothing to send again/)
   }
   const ticket=await app.ok(`/api/dashboard/projects/${workspace.projectId}/tickets`,{token,body:{kind:'email',localId:provider+'-operator-ticket',requesterEmail:'new.customer@example.com',subject:'Replacement shipment',content:'Your replacement ships today.',mailboxId:row.id,cc:['finance@example.com'],bcc:['archive@example.com']}})
   await app.until(()=>sent.some(wire=>wire.provider===provider),{message:provider+' send'})
   const wire=sent.find(wire=>wire.provider===provider);assert.match(wire.raw,/Cc: <finance@example.com>/i);assert.match(wire.raw,/Bcc: <archive@example.com>/i)
   const parts=wire.raw.split(/Content-Transfer-Encoding: base64\r\n\r\n/).slice(1).map(part=>Buffer.from(part.split('\r\n--')[0].replace(/\s/g,''),'base64').toString()).join('\n')
   assert.match(parts,/Alex \| Parcel Support/);assert.match(wire.raw,/Message-ID: <h2h\./i)
   const repeated=await app.ok(`/api/dashboard/projects/${workspace.projectId}/tickets`,{token,body:{kind:'email',localId:provider+'-operator-ticket',requesterEmail:'new.customer@example.com',subject:'Replacement shipment',content:'Your replacement ships today.',mailboxId:row.id,cc:['finance@example.com'],bcc:['archive@example.com']}})
   assert.equal(repeated.conversation.id,ticket.conversation.id);assert.equal(sent.filter(wire=>wire.provider===provider).length,1)
   failures[provider]=true;assert.equal((await app.call(`${base}/${row.id}/poll`,{token,body:{}})).status,502)
   assert.equal((await app.ok(base,{token})).data.find(m=>m.id===row.id).status,'reconnect_required')
   stops.length=0;await app.scheduled();await app.scheduled()
   assert.deepEqual(stops.map(body=>[[body.to].flat(),body.subject]),[[['owner-mailboxes@example.test'],addresses[provider]+' has stopped bringing mail into HappyToHelp']],'the owner hears once that mail has stopped')
   failures[provider]=false
   const receivingAlias=`${provider}+returns@example.test`
   await app.ok(`${base}/${row.id}/aliases`,{token,body:{address:receivingAlias}})
   const restart=await app.ok(`${base}/${row.id}/reconnect`,{token,body:{}}),state=new URL(restart.url).searchParams.get('state')
   assert.equal((await app.call(`/api/management/mailboxes/oauth/${provider}/callback?state=${state}&code=new-code`,{token})).status,302)
   assert.ok((await app.ok(base,{token})).data.find(mailbox=>mailbox.id===row.id).addresses.some(alias=>alias.address===receivingAlias&&!alias.can_send),'OAuth reconnect retains manually configured receiving aliases without granting send-as')
   assert.equal((await app.ok(`${base}/${row.id}/backfill`,{token,body:{}})).received,0,'backfill retains deduplication')
   await app.ok(`${base}/${row.id}`,{token,method:'DELETE'})
   assert.equal((await app.call(`${base}/${row.id}/poll`,{token,body:{}})).status,409)
   assert.equal((await app.first('SELECT credential_cipher FROM mailbox_connections WHERE id=?',row.id)).credential_cipher,null)
   if(provider==='gmail'){
    const again=async()=>{
     const {url}=await app.ok(`${base}/${row.id}/reconnect`,{token,body:{}})
     assert.equal((await app.call(`/api/management/mailboxes/oauth/gmail/callback?state=${new URL(url).searchParams.get('state')}&code=back-code`,{token})).status,302)
     return app.ok(`${base}/${row.id}/poll`,{token,body:{}})
    }
    const known=async()=>(await app.sql("SELECT email FROM contacts WHERE project_id=? AND email LIKE 'away-%' ORDER BY email",workspace.projectId)).map(contact=>contact.email)
    away='yes';assert.equal((await again()).received,1)
    assert.equal(listed,0,'the saved position is used and the whole Inbox is not read again')
    assert.deepEqual(await known(),['away-004@example.com'],'what the office archived meanwhile stays out')
    await app.ok(`${base}/${row.id}`,{token,method:'DELETE'})
    // A position the provider has forgotten starts over by itself.
    away='forgotten';assert.equal((await again()).received,1);assert.equal(listed,1)
    assert.deepEqual(await known(),['away-004@example.com','away-007@example.com'])
    assert.equal((await app.ok(base,{token})).data.find(mailbox=>mailbox.id===row.id).status,'connected')
    away='';await app.ok(`${base}/${row.id}`,{token,method:'DELETE'})
   }
  }
  assert.ok(authorization.length>0)
  await app.drainJobs();await app.scheduled();await app.drainJobs()
  assert.deepEqual(receipts.map(({raw})=>raw.match(/^To: <(.*)>$/m)[1]),['second.customer@example.com'],'mail that was in the Inbox before live mail is not acknowledged')
  assert.match(receipts[0].raw.match(/^Reply-To: <(.*)>$/m)[1],new RegExp('^'+addresses.gmail.replace('@','\\+r\\.\\w+@')+'$'),'an answer to an automatic message comes back to the mailbox the customer wrote to')
 }finally{await app.close()}
}
