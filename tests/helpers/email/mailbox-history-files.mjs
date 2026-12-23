import assert from 'node:assert/strict'
import {Buffer} from 'node:buffer'
import {startApp} from '../../journeys/kit/app.mjs'

const file=({name,type='application/pdf',size=20})=>`--part\r\nContent-Type: ${type}; name="${name}"\r\nContent-Disposition: attachment; filename="${name}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.alloc(size,name).toString('base64').replace(/.{76}/g,'$&\r\n')}\r\n`
const mail=(n,text,files)=>Buffer.from(`From: Runa <runa@reed.example>\r\nTo: office@gable.example\r\nDate: Tue, 10 Nov 2026 12:0${n}:00 +0000\r\nMessage-ID: <runa-${n}@reed.example>\r\nSubject: The porch\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=part\r\n\r\n--part\r\nContent-Type: text/plain\r\n\r\n${text}\r\n${files.map(file).join('')}--part--\r\n`)

/** An old conversation keeps its words when one of its files cannot come along, and says which file stayed behind. */
export async function mailboxHistoryFilesJourney(){
 const limit=48*1024,raws=[
  mail(0,'Here is the plan.',[{name:'plan.pdf',size:limit+1},{name:'just.pdf',size:limit}]),
  mail(1,'And the drawing.',[{name:'porch.dwg',type:'image/vnd.dwg'},{name:'photo.png',type:'image/png'}]),
  mail(2,'All receipts.',Array.from({length:20},(_,i)=>({name:`receipt-${i+1}.pdf`}))),
 ]
 const app=await startApp({captureQueue:true,bindings:{APP_ORIGIN:'https://app.example',INTEGRATION_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64'),GOOGLE_MAIL_CLIENT_ID:'synthetic',GOOGLE_MAIL_CLIENT_SECRET:'synthetic'},outbound:async request=>{
  const {pathname}=new URL(request.url)
  if(pathname.endsWith('/token'))return Response.json({access_token:'synthetic',refresh_token:'synthetic',expires_in:3600,scope:'https://www.googleapis.com/auth/gmail.readonly'})
  if(pathname.endsWith('/profile'))return Response.json({emailAddress:'office@gable.example'})
  if(pathname.endsWith('/labels'))return Response.json({labels:[{id:'INBOX',name:'INBOX'}]})
  if(pathname.endsWith('/messages'))return Response.json({messages:raws.map((_,i)=>({id:'runa-'+i,threadId:'runa'}))})
  return Response.json({labelIds:['INBOX'],raw:raws[Number(pathname.at(-1))].toString('base64url')})
 }})
 try{
  const w=await app.seedWorkspace('history-files'),token=w.tokens.owner,boxes=`/api/management/projects/${w.projectId}/mailboxes`
  const auth=new URL((await app.ok(boxes+'/connect',{token,body:{provider:'gmail',mode:'history'}})).url)
  await app.call(`/api/management/mailboxes/oauth/gmail/callback?state=${auth.searchParams.get('state')}&code=synthetic`,{token,status:302})
  const [box]=(await app.ok(boxes,{token})).data,read=await app.ok(`${boxes}/${box.id}/history`,{token,body:{folders:['INBOX']}});await app.drainJobs()
  const path=`/api/move-in/projects/${w.projectId}/imports/${read.data.id}`,review=(await app.ok(path,{token})).data
  assert.equal(review.state,'ready');assert.equal(review.plan.counts.rejected,0,JSON.stringify(review.plan))
  const left=['plan.pdf','porch.dwg','receipt-19.pdf','receipt-20.pdf']
  assert.deepEqual(review.plan.decisions.find(d=>d.kind==='conversation').omissions?.map(o=>o.reason),left.map(name=>'mailbox_file_left_behind:'+name),'the review lists what stays in the mailbox')
  await app.ok(path+'/apply',{token,body:{fingerprint:review.plan.fingerprint}});await app.drainJobs()
  assert.equal((await app.ok(path,{token})).data.state,'completed')
  assert.deepEqual((await app.sql('SELECT content FROM messages WHERE project_id=? ORDER BY revision',w.projectId)).map(row=>row.content),[
   'Here is the plan.\n\n(Files in the mailbox, not copied here: plan.pdf)',
   'And the drawing.\n\n(Files in the mailbox, not copied here: porch.dwg)',
   'All receipts.\n\n(Files in the mailbox, not copied here: receipt-19.pdf, receipt-20.pdf)'])
  assert.deepEqual((await app.sql('SELECT filename FROM media WHERE project_id=?',w.projectId)).map(row=>row.filename).sort(),['just.pdf','photo.png',...Array.from({length:18},(_,i)=>`receipt-${i+1}.pdf`)].sort())
 }finally{await app.close()}
}
