import assert from 'node:assert/strict'
import {startApp} from '../../journeys/kit/app.mjs'
import {OfficeMailbox} from './office-mailbox.mjs'
import {fakeTlsConnect} from './imap-smtp.mjs'

const HOUR=3600000,DAY=24*HOUR
/** A workspace whose office mailbox is connected live. Everything it mails to anybody ends up in `mailed`. */
export async function officeDesk(provider,key='office-'+provider){
 const office=new OfficeMailbox(provider,'office@gable.example'),mailed=[]
 const app=await startApp({captureQueue:true,...(provider==='imap'?{socketModule:`export const connect=${fakeTlsConnect.toString()}`}:{}),bindings:{APP_ORIGIN:'https://app.example',EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'mail-fixture',EMAIL_FROM:'support@desk.example',INBOUND_EMAIL_TOKEN:'gateway-fixture',INTEGRATION_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64'),
  GOOGLE_MAIL_CLIENT_ID:'google-client',GOOGLE_MAIL_CLIENT_SECRET:'google-secret',MICROSOFT_MAIL_CLIENT_ID:'microsoft-client',MICROSOFT_MAIL_CLIENT_SECRET:'microsoft-secret',MAILBOX_SOCKET_HOSTS:'imap.office.example,smtp.office.example',MAILBOX_IMAP_AUTHSERV:'mx.office.example'},outbound:async request=>{
  const url=new URL(request.url)
  if(url.hostname==='api.resend.com'){const body=await request.json();mailed.push({to:[body.to].flat(),subject:body.subject,text:body.text});return Response.json({id:crypto.randomUUID()})}
  if(url.hostname==='cloudflare-dns.com')return Response.json({Status:0,Answer:[{type:15,data:'10 mx.gable.example.'}]})
  const response=await office.outbound(request);if(response)return response
  throw new Error('Unexpected network edge '+url)
 }})
 const workspace=await app.seedWorkspace(key),token=workspace.tokens.owner,boxes=`/api/management/projects/${workspace.projectId}/mailboxes`
 const connect=async()=>{
  if(provider==='imap')await app.ok(boxes+'/imap',{token,body:{address:office.address,imapHost:'imap.office.example',smtpHost:'smtp.office.example',username:'office',password:'a password'}})
  else{
   const {url}=await app.ok(boxes+'/connect',{token,body:{provider,displayName:'Gable'}})
   assert.equal((await app.call(`/api/management/mailboxes/oauth/${provider}/callback?state=${new URL(url).searchParams.get('state')}&code=office`,{token})).status,302)
  }
  return desk.box=(await app.ok(boxes,{token})).data[0]
 }
 const settle=async()=>{for(let i=0;i<3;i++){await app.drainJobs();await app.scheduled()}}
 const desk={app,office,mailed,workspace,token,boxes,connect,settle,
  poll:()=>app.ok(`${boxes}/${desk.box.id}/poll`,{token,body:{}}),
  /** Read until the mailbox has nothing more to give. */
  async read(){for(let i=0;i<40;i++)if(!(await desk.poll()).more)return;assert.fail('the mailbox never came to an end')},
  tickets:email=>app.sql('SELECT c.id,c.status_category,c.subject,c.assigned_to FROM conversations c JOIN contacts ct ON ct.id=c.contact_id WHERE c.project_id=? AND ct.email=? ORDER BY c.created_at,c.rowid',workspace.projectId,email),
  /** A ticket as [who, words] pairs. */
  told:async id=>(await app.sql('SELECT actor_role,content FROM messages WHERE conversation_id=? ORDER BY revision',id)).map(({actor_role,content})=>[actor_role==='contact'?'customer':'team',content.trim()]),
  async reply(id,content){
   const head=await app.first('SELECT revision,last_message_id FROM conversations WHERE id=?',id)
   return app.ok(`/api/conversations/${id}/messages`,{token,body:{localId:crypto.randomUUID(),content,expectedRevision:head.revision,expectedLastMessageId:head.last_message_id}})
  }}
 return desk
}

/** People answer in the mail program itself while the mailbox is connected. */
export async function mailboxAnswersJourney(only){
 for(const provider of typeof only==='string'?[only]:['gmail','microsoft','imap']){
  const desk=await officeDesk(provider),{app,office,mailed}=desk,now=Date.now()
  try{
   const one=async email=>{const all=await desk.tickets(email);assert.equal(all.length,1,`${provider}: one ticket for ${email}`);return {...all[0],told:await desk.told(all[0].id)}}
   // Before anything was connected: one answered, one answered who asks again, one who waits.
   office.put({id:'ann-1',from:'Ann <ann@reed.example>',subject:'The hinge',text:'Which hinge fits?',at:now-9*DAY})
   office.put({id:'ann-2',from:'Gable <office@gable.example>',to:'Ann <ann@reed.example>',answers:'ann-1',text:'The brass one fits.',at:now-8*DAY,folders:['SENT']})
   office.put({id:'ben-1',from:'Ben <ben@ford.example>',subject:'Opening hours',text:'Are you open on Friday?',at:now-7*DAY})
   office.put({id:'ben-2',from:'Gable <office@gable.example>',to:'Ben <ben@ford.example>',answers:'ben-1',text:'Yes, until six.',at:now-6*DAY,folders:['SENT']})
   office.put({id:'ben-3',from:'Ben <ben@ford.example>',answers:'ben-2',text:'And on Saturday?',at:now-5*DAY})
   office.put({id:'cleo-1',from:'Cleo <cleo@hall.example>',subject:'A quote',text:'What does a gate cost?',at:now-2*DAY})
   office.put({id:'friend-1',from:'Gable <office@gable.example>',to:'Mia <mia@friend.example>',subject:'Lunch',text:'Lunch on Sunday, just us?',at:now-DAY,folders:['SENT']})
   await desk.connect();await desk.read();await desk.settle()
   assert.deepEqual((await one('ann@reed.example')).told,[['customer','Which hinge fits?'],['team','The brass one fits.']],provider+' an answer from before stands in its ticket')
   assert.deepEqual((await one('ben@ford.example')).told,[['customer','Are you open on Friday?'],['team','Yes, until six.'],['customer','And on Saturday?']])
   assert.deepEqual((await one('cleo@hall.example')).told,[['customer','What does a gate cost?']])
   assert.deepEqual(mailed,[]);assert.deepEqual(office.sent,[])

   // While it is connected: asked here, answered in the mail program.
   office.put({id:'dana-1',from:'Dana <dana@moss.example>',subject:'The gate squeaks',text:'The gate squeaks.'})
   await desk.read();await desk.settle();mailed.length=0;office.sent.length=0
   office.put({id:'dana-2',from:'Gable <office@gable.example>',to:'Dana <dana@moss.example>',answers:'dana-1',text:'Oil the lower hinge.\r\n\r\nOn Monday Dana wrote:\r\n> The gate squeaks.',folders:['SENT']})
   await desk.read();await desk.settle()
   let dana=await one('dana@moss.example')
   assert.deepEqual(dana.told,[['customer','The gate squeaks.'],['team','Oil the lower hinge.']]);assert.equal(dana.assigned_to,null);assert.equal(dana.status_category,'open')
   assert.deepEqual([office.sent,mailed.filter(mail=>mail.to.includes('dana@moss.example'))],[[],[]],provider+' the answer is mailed to nobody again')
   const shown=await app.ok(`/api/dashboard/projects/${desk.workspace.projectId}/conversations/${dana.id}/buckets/${dana.id}`,{token:desk.token})
   assert.match(JSON.stringify(shown),/office@gable\.example/,'the ticket says which address answered')
   // Her thanks come back to the same ticket, and what HappyToHelp sends itself is not read as another answer.
   office.put({id:'dana-3',from:'Dana <dana@moss.example>',answers:'dana-2',text:'Thank you, and the lock?'})
   await desk.read();await desk.reply(dana.id,'The lock needs graphite.');await app.until(async()=>{await desk.settle();return office.sent.length},{message:provider+' reply goes out through the mailbox'})
   await desk.read();dana=await one('dana@moss.example')
   assert.deepEqual(dana.told.slice(2),[['customer','Thank you, and the lock?'],['team','The lock needs graphite.']]);assert.equal(office.sent.length,1)

   // The provider lists mail and does not hand it over for a while. Then the question comes first and its answer next.
   if(provider!=='imap'){
    const kim=office.put({id:'kim-1',from:'Kim <kim@berg.example>',subject:'Wrong colour',text:'My gate came in green.',at:Date.now()-3000});kim.failure=500
    await desk.poll();await desk.poll()
    const answer=office.put({id:'kim-2',from:'Gable <office@gable.example>',to:'Kim <kim@berg.example>',answers:'kim-1',text:'We collect it on Monday.',at:Date.now()-2000,folders:['SENT']});answer.failure=500
    await desk.poll()
    office.put({id:'kim-3',from:'Kim <kim@berg.example>',answers:'kim-2',text:'Monday is fine.',at:Date.now()-1000})
    // Only the answer is due by its own pause.
    await app.db.prepare("UPDATE mailbox_message_attempts SET reason=json_set(reason,'$.next',CASE provider_message_id WHEN 'kim-2' THEN 0 ELSE ? END) WHERE provider_message_id LIKE 'kim-%'").bind(Date.now()+600000).run()
    kim.failure=answer.failure=null;office.sent.length=0
    await desk.settle()
    assert.deepEqual((await one('kim@berg.example')).told,[['customer','My gate came in green.'],['team','We collect it on Monday.'],['customer','Monday is fine.']],provider+' no answer is lost')
    assert.deepEqual(office.sent,[],provider+' nobody is told "Request received" after an answer')
   }

   // Asked, answered and asked again between two looks.
   office.put({id:'eli-1',from:'Eli <eli@park.example>',subject:'Fence',text:'How high may it be?',at:Date.now()-3000})
   office.put({id:'eli-2',from:'Gable <office@gable.example>',to:'Eli <eli@park.example>',answers:'eli-1',text:'Two metres.',at:Date.now()-2000,folders:['SENT']})
   office.put({id:'eli-3',from:'Eli <eli@park.example>',answers:'eli-2',text:'Also by the road?',at:Date.now()-1000})
   await desk.read();assert.deepEqual((await one('eli@park.example')).told.map(([who])=>who),['customer','team','customer'],provider+' the last question still waits')

   // The answer is fetched only after the customer has written again: it takes its place by its own time, the last
   // question still waits, and nobody is mailed. A second late answer follows the first.
   const asked=Date.now()
   office.put({id:'vera-1',from:'Vera <vera@lane.example>',subject:'Delivery',text:'When does it arrive?',at:asked-9000})
   await desk.read();await desk.settle()
   office.put({id:'vera-3',from:'Vera <vera@lane.example>',answers:'vera-1',text:'And who carries it up?',at:asked-2000})
   await desk.read();await desk.settle();mailed.length=0;office.sent.length=0
   office.put({id:'vera-2',from:'Gable <office@gable.example>',to:'Vera <vera@lane.example>',answers:'vera-1',text:'On Thursday.',at:asked-6000,folders:['SENT']})
   await desk.read();await desk.settle()
   let vera=await one('vera@lane.example')
   assert.deepEqual(vera.told,[['customer','When does it arrive?'],['team','On Thursday.'],['customer','And who carries it up?']],provider+' a late answer stands where it was written')
   office.put({id:'vera-4',from:'Gable <office@gable.example>',to:'Vera <vera@lane.example>',answers:'vera-1',text:'Before noon.',at:asked-4000,folders:['SENT']})
   await desk.read();await desk.settle();vera=await one('vera@lane.example')
   assert.deepEqual(vera.told.map(([,words])=>words),['When does it arrive?','On Thursday.','Before noon.','And who carries it up?'])
   assert.deepEqual([office.sent,mailed],[[],[]],provider+' a late answer is mailed to nobody')
   const rows=await app.sql('SELECT m.id,m.actor_role,m.revision,m.created_at,c.revision head,c.last_message_id last FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.id=? ORDER BY m.revision',vera.id)
   assert.deepEqual([rows.map(row=>row.revision),rows[0].head,rows[0].last],[[1,2,3,4],4,rows[3].id],'the last question stays the head of its ticket')
   assert.deepEqual(rows.map(row=>row.created_at),rows.map(row=>row.created_at).sort((a,b)=>a-b))

   // What waits for the later question goes on: the rule still due, a teammate's draft and the reply they scheduled.
   const {projectId,users}=desk.workspace,manage=`/api/management/projects/${projectId}`,ask=(path,body)=>app.ok(manage+path,{token:desk.token,body})
   const {rule}=await ask('/workflow-rules',{name:'A customer wrote',kind:'event',event_kind:'customer_reply',position:0,conditions:{all:[]},actions:[{type:'priority',priority:'high'}]})
   await ask(`/workflow-rules/${rule.id}/publish`,{})
   office.put({id:'wes-1',from:'Wes <wes@quay.example>',subject:'Colour',text:'Is it blue?',at:asked-9000})
   await desk.read();await desk.settle();await app.db.prepare("UPDATE conversations SET priority='low' WHERE project_id=?").bind(projectId).run()
   office.put({id:'wes-3',from:'Wes <wes@quay.example>',answers:'wes-1',text:'And the handle?',at:asked-2000})
   await desk.read();const wes=await one('wes@quay.example'),priority=async()=>(await app.first('SELECT priority FROM conversations WHERE id=?',wes.id)).priority
   assert.notEqual(await priority(),'high','the rule for the later question is still due')
   await ask('/workflow-schedules',{conversation_id:wes.id,kind:'reply',due_at:Date.now()+3600000,timezone:'UTC',body:'The handle is brass.',owner_id:users.owner})
   await app.db.prepare("INSERT INTO macro_drafts(project_id,conversation_id,actor_id,draft_id,content,reply_type,unresolved_json,media_ids_json,updated_at) VALUES(?,?,?,'draft-wes','The handle','public','[]','[]',1)").bind(projectId,wes.id,users.owner).run()
   office.put({id:'wes-2',from:`Owner <${users.owner}@example.test>`,to:'Wes <wes@quay.example>',answers:'wes-1',text:'Dark blue.',at:asked-6000,folders:['SENT'],headers:`Sender: office@gable.example`})
   await desk.read();await desk.settle();office.sent.length=0
   assert.deepEqual((await one('wes@quay.example')).told.map(([,words])=>words),['Is it blue?','Dark blue.','And the handle?'])
   assert.deepEqual([await priority(),(await app.sql('SELECT content FROM macro_drafts WHERE conversation_id=?',wes.id)).length],['high',1],provider+' a late answer leaves the rule and the draft for the later question')
   await app.db.prepare('UPDATE workflow_schedules SET due_at=1 WHERE conversation_id=?').bind(wes.id).run();await app.until(async()=>{await desk.settle();return office.sent.length},{message:provider+' the scheduled reply goes out'})
   assert.deepEqual([(await app.first('SELECT state FROM workflow_schedules WHERE conversation_id=?',wes.id)).state,office.sent.length],['sent',1])

   // What the office says among itself, passes on or writes in private is no answer and is kept nowhere.
   office.put({id:'dana-4',from:'Gable <office@gable.example>',to:'Finn <finn@gable.example>',answers:'dana-3',text:'Finn, is this right?',folders:['SENT']})
   office.put({id:'dana-5',from:'Gable <office@gable.example>',to:'locks@maker.example',answers:'dana-3',text:'A customer asks about our margin.',folders:['SENT']})
   office.put({id:'dana-6',from:'Gable <office@gable.example>',to:'Dana <dana@moss.example>',answers:'dana-3',text:'We are closed until Monday.',headers:'Auto-Submitted: auto-replied',folders:['SENT']})
   office.put({id:'friend-2',from:'Gable <office@gable.example>',to:'Mia <mia@friend.example>',answers:'friend-1',text:'Bring your swimsuit.',folders:['SENT']})
   await desk.read();assert.equal((await one('dana@moss.example')).told.length,4)
   const kept=JSON.stringify([await app.sql('SELECT * FROM inbound_emails'),await app.sql('SELECT * FROM suspended_emails'),await app.sql('SELECT email FROM contacts')])
   assert.doesNotMatch(kept,/friend\.example|swimsuit|margin|Lunch/,'private mail is not kept');assert.equal((await app.sql('SELECT id FROM suspended_emails')).length,0)

   // A last word after the ticket was solved does not open it again. A Closed ticket stays as it is.
   await app.db.prepare("UPDATE conversations SET status_id='solved',status_category='solved',resolved_at=? WHERE id=?").bind(Date.now(),dana.id).run()
   office.put({id:'dana-7',from:'Gable <office@gable.example>',to:'Dana <dana@moss.example>',answers:'dana-3',text:'Enjoy the gate.',folders:['SENT']})
   await desk.read();dana=await one('dana@moss.example');assert.deepEqual([dana.told.at(-1),dana.status_category],[['team','Enjoy the gate.'],'solved'])
   await app.db.prepare("UPDATE conversations SET status_id='closed',status_category='closed' WHERE id=?").bind(dana.id).run()
   office.put({id:'dana-8',from:'Gable <office@gable.example>',to:'Dana <dana@moss.example>',answers:'dana-3',text:'One more thing.',folders:['SENT']})
   await desk.read();assert.equal((await one('dana@moss.example')).told.length,5)
   assert.equal((await app.ok(desk.boxes,{token:desk.token})).data[0].status,'connected')
  }finally{await app.close()}
 }
}
