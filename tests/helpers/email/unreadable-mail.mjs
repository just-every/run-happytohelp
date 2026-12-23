import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'

const auth=provider=>provider==='gmail'?'mx.google.com; dkim=pass header.d=customer.example; dmarc=pass header.from=customer.example':
 'spf=pass smtp.mailfrom=customer.example; dkim=pass header.d=customer.example; dmarc=pass action=none header.from=customer.example; compauth=pass reason=100'
const mime=(provider,id,body)=>`From: Nora Field <nora@customer.example>\r\nTo: ${provider}@parcel.example\r\nMessage-ID: <${id}@customer.example>\r\nSubject: Help with my parcel\r\nAuthentication-Results: ${auth(provider)}\r\n${body}`
function nested(depth){
 let body='Content-Type: text/plain\r\n\r\nPlease replace my damaged parcel.\r\n'
 for(let index=depth-1;index>=0;index--)body=`Content-Type: multipart/mixed; boundary="part-${index}"\r\n\r\n--part-${index}\r\n${body}\r\n--part-${index}--\r\n`
 return body
}
export async function unreadableMailJourney(){
 const boxes={gmail:{messages:[],asked:[]},microsoft:{messages:[],asked:[]}},notices=[]
 const app=await startApp({captureQueue:true,bindings:{APP_ORIGIN:'https://app.example',INBOUND_EMAIL_TOKEN:'gateway-fixture',EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'mail-fixture',EMAIL_FROM:'support@example.test',INTEGRATION_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64'),GOOGLE_MAIL_CLIENT_ID:'google-fixture',GOOGLE_MAIL_CLIENT_SECRET:'google-fixture',MICROSOFT_MAIL_CLIENT_ID:'microsoft-fixture',MICROSOFT_MAIL_CLIENT_SECRET:'microsoft-fixture'},outbound:async request=>{
  const url=new URL(request.url),provider=url.hostname.includes('google')?'gmail':'microsoft',box=boxes[provider]
  if(url.hostname==='api.resend.com'){const body=await request.json();if(/not reached HappyToHelp|for hours/.test(body.subject))notices.push(body);return Response.json({id:crypto.randomUUID()})}
  if(url.hostname==='cloudflare-dns.com')return Response.json({Status:0,Answer:[{type:15,data:'10 mx.parcel.example.'}]})
  if(url.pathname.endsWith('/token'))return Response.json({access_token:provider+'-access',refresh_token:provider+'-refresh',expires_in:3600,token_type:'Bearer',scope:provider==='gmail'?'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.settings.basic':'Mail.Read Mail.Send User.Read'})
  if(url.pathname.endsWith('/settings/sendAs'))return Response.json({sendAs:[{sendAsEmail:'gmail@parcel.example',isPrimary:true,isDefault:true,verificationStatus:'accepted'}]})
  if(url.pathname.endsWith('/profile'))return Response.json({emailAddress:'gmail@parcel.example',historyId:String(box.messages.length+1)})
  if(url.pathname==='/v1.0/me')return Response.json({id:'parcel-microsoft',mail:'microsoft@parcel.example',proxyAddresses:['SMTP:microsoft@parcel.example']})
  if(box.down&&/\/(delta|history|messages)$/.test(url.pathname)){box.lists++;return new Response(null,{status:503})}
  if(url.pathname.endsWith('/sentitems/messages/delta'))return Response.json({value:[],'@odata.deltaLink':'https://graph.microsoft.com/v1.0/me/mailFolders/sentitems/messages/delta?$deltatoken=none'})
  if(url.pathname.endsWith('/messages/delta'))return Response.json({value:box.messages.slice(Number(url.searchParams.get('$deltatoken')||0)).map(message=>({id:message.id})),
   '@odata.deltaLink':`https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?$deltatoken=${box.messages.length}`})
  if(url.pathname.endsWith('/history'))return Response.json({history:box.messages.filter((message,index)=>index+2>Number(url.searchParams.get('startHistoryId'))).map((message,index)=>({id:String(index+2),messagesAdded:[{message:{id:message.id,labelIds:['INBOX']}}]})),historyId:String(box.messages.length+1)})
  if(url.pathname.endsWith('/messages'))return Response.json({messages:box.messages.map(message=>({id:message.id}))})
  const id=decodeURIComponent(url.pathname.match(/\/messages\/([^/]+)/)?.[1]||''),message=box.messages.find(message=>message.id===id)
  assert.ok(message,'unexpected provider edge '+url.pathname)
  box.asked.push(id)
  if(message.failure)return new Response(null,{status:message.failure})
  return provider==='gmail'?Response.json({id,raw:Buffer.from(message.raw).toString('base64url')}):new Response(message.raw,{headers:{'Content-Type':'message/rfc822'}})
 }})
 try{
  const workspace=await app.seedWorkspace('unreadable'),token=workspace.tokens.owner,base=`/api/management/projects/${workspace.projectId}`,poll=row=>app.call(`${base}/mailboxes/${row.id}/poll`,{token,body:{}})
  for(const provider of ['gmail','microsoft']){
   const started=await app.ok(base+'/mailboxes/connect',{token,body:{provider}}),state=new URL(started.url).searchParams.get('state')
   assert.equal((await app.call(`/api/management/mailboxes/oauth/${provider}/callback?state=${state}&code=fixture`,{token})).status,302)
   const row=(await app.ok(base+'/mailboxes',{token})).data.find(row=>row.provider===provider),box=boxes[provider]
   assert.equal((await poll(row)).status,200)
   for(const [kind,body] of [['nesting',nested(257)],['headers',`X-Long: ${'x'.repeat(2*1024*1024+256)}\r\nContent-Type: text/plain\r\n\r\nPlease help.`]]){
    const id=provider+'-'+kind,raw=mime(provider,id,body)
    box.messages.push({id,raw},{id:id+'-next',raw:mime(provider,id+'-next','Content-Type: text/plain\r\n\r\nWhere is my parcel?')})
    assert.equal((await poll(row)).status,200)
    const suspended=(await app.ok(base+'/suspended',{token})).data
    const held=suspended.find(mail=>mail.reason==='message_unreadable'&&!box.held?.includes(mail.id));assert.ok(held,provider+' '+kind+' visibly held')
    box.held=[...(box.held||[]),held.id]
    const detail=(await app.ok(base+'/suspended/'+held.id,{token})).data
    assert.equal(detail.attachments.length,1);assert.equal(detail.attachments[0].filename,'original.eml')
    assert.equal(detail.text.includes('Please help.'),false,'unreadable content never becomes the preview')
    assert.equal(JSON.parse(detail.auth_json).verified,false)
    const attachment=await app.ok(base+`/suspended/${held.id}/attachments/0`,{token});assert.equal(attachment.text,null)
    const stored=JSON.parse((await app.first('SELECT input_json FROM suspended_emails WHERE id=?',held.id)).input_json)
    assert.equal(await (await (await app.files).get(stored.attachments[0].objectKey)).text(),raw,'the original bytes are retained')
    assert.deepEqual(await app.first('SELECT state,error FROM inbound_emails WHERE id=?',detail.receipt_id),{state:'suspended',error:'message_unreadable'})
    assert.equal((await app.first('SELECT state FROM inbound_emails WHERE id=?',`<${id}-next@customer.example>`)).state,'delivered')
    assert.ok(await app.first('SELECT 1 FROM mailbox_sync_receipts WHERE mailbox_id=? AND provider_message_id=?',row.id,id))
    assert.deepEqual(await app.first('SELECT status,error_code FROM mailbox_connections WHERE id=?',row.id),{status:'connected',error_code:null})
   }
   // A listed message whose download fails does not hold up the mail after it, and is
   // asked for again until it comes, however often the provider fails.
   const id=provider+'-unavailable',late={id,failure:503,raw:mime(provider,id,`Content-Type: text/plain\r\n\r\nWhere is my ${provider} refund?`)},arrived=key=>app.first('SELECT state FROM inbound_emails WHERE id=?',`<${key}@customer.example>`)
   const asked=()=>box.asked.filter(key=>key===id).length,waiting=()=>app.first('SELECT attempts,reason FROM mailbox_message_attempts WHERE mailbox_id=? AND provider_message_id=?',row.id,id)
   box.messages.push(late,{id:id+'-next',raw:mime(provider,id+'-next','Content-Type: text/plain\r\n\r\nI still need a return label.')})
   assert.equal((await poll(row)).status,200)
   assert.equal((await arrived(id+'-next')).state,'delivered','the mail after it goes on')
   await app.configure({})
   for(const failure of [503,429,503,500]){late.failure=failure;assert.equal((await poll(row)).status,failure===429?502:200)}
   assert.equal(asked(),5);assert.equal((await waiting()).attempts,0,'a failing provider is no try at the mail')
   const suspended=async()=>(await app.ok(base+'/suspended',{token})).data.filter(mail=>mail.reason==='message_unprocessable')
   assert.equal((await suspended()).length,0,'no empty copy is kept')
   // By itself HappyToHelp asks with growing pauses.
   const due=JSON.parse((await waiting()).reason);assert.ok(due.next-Date.now()>50*60000&&due.next-Date.now()<=60*60000)
   await app.scheduled();assert.equal(asked(),5)
   const age=(field,at)=>app.db.prepare("UPDATE mailbox_message_attempts SET reason=json_set(reason,'$.'||?,?) WHERE mailbox_id=? AND provider_message_id=?").bind(field,at,row.id,id).run()
   // The owner hears of it once when it has waited long.
   notices.length=0;await age('since',Date.now()-5*3600000);await app.scheduled();await app.scheduled()
   assert.deepEqual(notices.map(body=>[[body.to].flat(),body.subject]),[[['owner-unreadable@example.test'],`A message in ${provider}@parcel.example has not reached HappyToHelp`]])
   assert.equal((await app.ok(base+'/mailboxes',{token})).data.find(mailbox=>mailbox.id===row.id).waiting,1)
   // So does a provider that answers nothing at all for hours, which is asked less often the longer it lasts.
   notices.length=0;box.down=true;box.lists=0
   const lastSync=Date.now()-5*3600000,since=minutes=>app.db.prepare('UPDATE mailbox_connections SET last_sync_at=?,updated_at=? WHERE id=?').bind(lastSync,Date.now()-minutes*60000,row.id).run()
   await since(0);await app.scheduled();assert.equal(box.lists,1);await app.scheduled()
   await since(10);await app.scheduled();assert.equal(box.lists,1,'five minutes are not enough after hours')
   await since(31);await app.scheduled();assert.equal(box.lists,2)
   assert.deepEqual(notices.map(body=>body.subject),[`No mail from ${provider}@parcel.example has reached HappyToHelp for hours`])
   box.down=false;assert.equal((await poll(row)).status,200)
   late.failure=0;await age('next',Date.now()-1);await app.scheduled()
   assert.equal((await arrived(id)).state,'delivered');assert.equal(await waiting(),null)
   assert.equal((await app.first('SELECT count(*) n FROM messages WHERE project_id=? AND content=?',workspace.projectId,`Where is my ${provider} refund?`)).n,1)

   // An earlier version kept an empty copy after three failed downloads. The mail itself is fetched now, and the copy goes.
   const lost={id:id+'-lost',raw:mime(provider,id+'-lost','Content-Type: text/plain\r\n\r\nIs my order lost?')},sha=value=>createHash('sha256').update(value).digest('hex')
   box.messages.push(lost);await app.db.prepare('INSERT INTO mailbox_sync_receipts VALUES(?,?,1)').bind(row.id,lost.id).run()
   await app.db.prepare("INSERT INTO mailbox_message_attempts VALUES(?,?,3,'message_unprocessable')").bind(row.id,lost.id).run()
   const identity=sha(row.id+':'+lost.id),receipt='refused-'+sha(`${workspace.projectId}:${identity}:${identity}`)
   await app.db.prepare("INSERT INTO inbound_emails(id,project_id,intent_hash,state,created_at,error) VALUES(?,?,?,'suspended',1,'message_unprocessable')").bind(receipt,workspace.projectId,identity).run()
   await app.db.prepare("INSERT INTO suspended_emails(id,project_id,receipt_id,from_address,to_json,subject,text,reason,auth_json,headers_json,input_json,created_at,expires_at) VALUES(?,?,?,'unknown@invalid.example','[]','','This message could not be processed.','message_unprocessable','{}','{}','{\"attachments\":[]}',?,?)").bind(crypto.randomUUID(),workspace.projectId,receipt,Date.now(),Date.now()+86400000).run()
   assert.equal((await suspended()).length,1)
   assert.equal((await poll(row)).data.received,1)
   assert.equal((await arrived(lost.id)).state,'delivered');assert.equal((await suspended()).length,0)
   assert.equal((await poll(row)).data.received,0,'it comes once')
  }
 }finally{await app.close()}
}
