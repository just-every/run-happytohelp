import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {accessToken} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

// A manager closes a conversation, groups tickets about one problem and sets the workspace's
// public details through the door. All are internal writes: no message, job or outbound request results.
export async function agentStepsJourney({app,call,rpc,context,owner,memberCall,create}){
 const status='happytohelp.conversations.status',update='happytohelp.settings.update'
 const tools=(await rpc('tools/list')).data.result.tools
 for(const name of [status,update,'happytohelp.conversations.link']){const tool=tools.find(t=>t.name===name);assert.ok(tool,name);assert.equal(tool._meta['com.runeditrun/scope'],name);assert.equal(tool.annotations.readOnlyHint,false)}
 await app.takeJobs();const networkAt=app.requests.length,messagesBefore=await app.sql('SELECT id FROM messages ORDER BY id')
 const state=id=>app.first('SELECT status_id,status_category,resolved_at FROM conversations WHERE id=?',id)

 const {ticket}=await create('status')
 const read=async()=>(await call('happytohelp.conversations.read',{id:ticket.id})).result.ticket
 const first=await read()
 const refusedStatus=await call(status,{id:ticket.id,version:first.ticket_version,status_id:'no-such-status',idempotency_key:randomUUID()})
 assert.equal(refusedStatus.code,'invalid_arguments');assert.equal((await state(ticket.id)).status_id,first.status_id)
 const solved=await call(status,{id:ticket.id,version:first.ticket_version,status_id:'solved',idempotency_key:randomUUID()})
 assert.equal(solved.outcome,'done',JSON.stringify(solved));assert.equal((await state(ticket.id)).status_category,'solved');assert.ok((await state(ticket.id)).resolved_at)
 assert.equal((await call(status,{id:ticket.id,version:first.ticket_version,status_id:'open',idempotency_key:randomUUID()})).code,'revision_conflict','a stale version is refused')
 const reopened=await call(status,{id:ticket.id,version:solved.result.ticket.ticket_version,status_id:'open',idempotency_key:randomUUID()})
 assert.equal(reopened.outcome,'done',JSON.stringify(reopened));assert.equal((await state(ticket.id)).status_category,'open')
 const readOnly=await accessToken(context,{scope:'happytohelp.conversations.read happytohelp.settings.read'})
 const denied=await rpc('tools/call',{name:status,arguments:{id:ticket.id,version:reopened.result.ticket.ticket_version,status_id:'closed',idempotency_key:randomUUID()}},readOnly)
 assert.equal(denied.status,403);assert.equal(denied.data.error.data.code,'insufficient_scope');assert.equal((await state(ticket.id)).status_category,'open','a read-only caller closes nothing')
 const closed=await call(status,{id:ticket.id,version:reopened.result.ticket.ticket_version,status_id:'closed',idempotency_key:randomUUID()})
 assert.equal(closed.outcome,'done',JSON.stringify(closed));assert.equal((await state(ticket.id)).status_category,'closed')
 assert.equal((await call(status,{id:ticket.id,version:closed.result.ticket.ticket_version,status_id:'open',idempotency_key:randomUUID()})).outcome,'refused','a closed ticket is final')
 assert.equal((await state(ticket.id)).status_category,'closed')
 for(const operation of [solved,reopened,closed].map(r=>r.result.operation)){
  assert.deepEqual(await app.first('SELECT agent_id,sponsor_id,tool FROM h2h_agent_operations WHERE id=?',operation),{agent_id:context.agentId,sponsor_id:owner.userId,tool:status})
 }

 // Several customers report one fault: the agent groups their tickets, and a later session finds exactly those.
 const link='happytohelp.conversations.link',list='happytohelp.conversations.list'
 const made=await Promise.all(['one','two','three','other'].map(name=>create('outage-'+name))),[tracking,second,third,unrelated]=made.map(({ticket})=>ticket.id)
 const listed=async(args={})=>(await call(list,args)).result.conversations
 const row=async id=>(await listed()).find(r=>r.id===id)
 const put=async(id,problem_id,extra={})=>call(link,{id,version:(await row(id)).ticket_version,problem_id,idempotency_key:randomUUID(),...extra})
 const group=async(args={})=>(await listed({problem_id:tracking,...args})).map(r=>r.id).sort()
 assert.equal((await put(second,tracking)).code,'not_a_problem')
 assert.equal((await call(list,{problem_id:tracking})).code,'not_a_problem','an unknown group is never an empty one')
 const links=[]
 for(const id of [tracking,second,third]){const done=await put(id,tracking);assert.equal(done.outcome,'done',JSON.stringify(done));links.push(done.result.operation)}
 assert.deepEqual(await group(),[tracking,second,third].sort())
 // Every filter narrows the same page, and a cursor belongs to all of them.
 const {id:requester_id,email}=made[1].contact
 assert.deepEqual(await group({requester_id,email,q:''}),[second]);assert.deepEqual(await group({requester_id,email:made[2].contact.email}),[])
 const {next_cursor:cursor}=(await call(list,{problem_id:tracking,limit:1})).result
 assert.equal((await call(list,{problem_id:tracking,limit:1,cursor})).outcome,'done')
 for(const other of [{limit:1},{problem_id:tracking,limit:1,email},{problem_id:tracking,limit:1,requester_id}])assert.equal((await call(list,{...other,cursor})).code,'queue_restart_required')
 assert.deepEqual([(await row(tracking)).problem_id,(await row(third)).problem_id,(await row(unrelated)).problem_id],[tracking,tracking,null])
 for(const operation of links)assert.deepEqual(await app.first('SELECT agent_id,sponsor_id,tool FROM h2h_agent_operations WHERE id=?',operation),{agent_id:context.agentId,sponsor_id:owner.userId,tool:link})
 const history=(await call('happytohelp.conversations.read',{id:second,include_history:true})).result.ticket.history[0]
 assert.deepEqual([history.changes,history.source,history.prepared_by.sponsor],[{problem_id:tracking,action:'link'},'api',(await app.first('SELECT name FROM users WHERE id=?',owner.userId)).name])
 assert.equal((await put(second,tracking)).code,'problem_unchanged')
 assert.equal((await put(second,unrelated)).code,'already_linked')
 assert.equal((await put(tracking,null)).code,'problem_has_linked_tickets')
 assert.equal((await put(unrelated,tracking,{version:99})).code,'revision_conflict')
 const unlinkDenied=await rpc('tools/call',{name:link,arguments:{id:second,version:(await row(second)).ticket_version,problem_id:null,idempotency_key:randomUUID()}},readOnly)
 assert.equal(unlinkDenied.data.error.data.code,'insufficient_scope')
 // Solved tickets stay in the group, a wrong link comes out, and the native Problem agrees.
 assert.equal((await call(status,{id:third,version:(await row(third)).ticket_version,status_id:'solved',idempotency_key:randomUUID()})).outcome,'done')
 assert.equal((await put(second,null)).outcome,'done')
 assert.deepEqual(await group(),[tracking,third].sort())
 const problem=(await app.ok(`/api/dashboard/projects/${owner.projectId}/conversations/${tracking}/ticket/problem`,{token:owner.token})).data
 assert.deepEqual([problem.is_problem,problem.incidents.map(r=>r.id)],[true,[third]])
 assert.equal((await put(third,null)).outcome,'done');assert.equal((await put(tracking,null)).outcome,'done')
 assert.equal((await row(tracking)).problem_id,null)

 const before=(await app.first('SELECT settings_json FROM project_settings WHERE project_id=?',owner.projectId)).settings_json
 const patch={support_hours:'Mon-Fri 9:00-17:00 Brisbane time',support_email:'help@example.test',primary_color:'#1f6f5b'}
 const saved=await call(update,{...patch,idempotency_key:randomUUID()})
 assert.equal(saved.outcome,'done',JSON.stringify(saved));assert.deepEqual(saved.result.settings.updated.sort(),Object.keys(patch).sort())
 const stored=JSON.parse((await app.first('SELECT settings_json FROM project_settings WHERE project_id=?',owner.projectId)).settings_json)
 for(const [key,value] of Object.entries(patch))assert.equal(stored[key],value)
 const old=JSON.parse(before);for(const key of Object.keys(old))if(!(key in patch)&&key!=='derived')assert.deepEqual(stored[key],old[key],key+' untouched')
 const readBack=(await call('happytohelp.settings.read',{project_id:owner.projectId})).result.settings
 for(const [key,value] of Object.entries(patch))assert.equal(readBack[key],value)
 assert.equal((await app.first('SELECT tool,target_type FROM h2h_agent_operations WHERE id=?',saved.result.operation)).target_type,'settings')
 assert.equal((await call('happytohelp.operations.read',{id:saved.result.operation})).outcome,'done')
 for(const bad of [{support_email:'not an address'},{primary_color:'green'},{welcome_message:'Hello! 20% off for you today.',money:'decides'},{welcome_message:'Hello! Our plan costs €29 now.',money:'none'},{money:'none'},{}])assert.equal((await call(update,{...bad,idempotency_key:randomUUID()})).code,'invalid_arguments',JSON.stringify(bad))
 // Words that look like money make the tool ask once. The second answer decides.
 const welcome={welcome_message:'Hello! Ask us how you give your customers a refund.',money:'none'},looks=await call(update,{...welcome,idempotency_key:randomUUID()})
 assert.equal(looks.code,'money_look_again',JSON.stringify(looks))
 assert.equal((await call(update,{...welcome,idempotency_key:randomUUID()})).outcome,'done')
 const log=(await app.sql("SELECT action,detail_json FROM audit_events WHERE action LIKE 'agent.money_%' ORDER BY rowid")).slice(-2).map(row=>{const {said,first,tool}=JSON.parse(row.detail_json);return [row.action,said,first,tool]})
 assert.deepEqual(log,[['agent.money_asked','none',undefined,update],['agent.money_said','none','none',update]])
 assert.equal((await memberCall(update,{support_hours:'Member must not set this',idempotency_key:randomUUID()})).outcome,'refused','native Settings authority applies to the sponsor')
 const settingsDenied=await rpc('tools/call',{name:update,arguments:{support_hours:'Read-only',idempotency_key:randomUUID()}},readOnly)
 assert.equal(settingsDenied.status,403);assert.equal(settingsDenied.data.error.data.code,'insufficient_scope')
 assert.equal(JSON.parse((await app.first('SELECT settings_json FROM project_settings WHERE project_id=?',owner.projectId)).settings_json).support_hours,patch.support_hours)
 const sent=(await app.sql('SELECT id FROM messages ORDER BY id')).filter(row=>!messagesBefore.some(prior=>prior.id===row.id))
 assert.deepEqual(sent,[]);assert.deepEqual(await app.takeJobs(),[]);assert.equal(app.requests.length,networkAt)
 console.log('PROBE S7: /mcp conversations.status solved/reopen/closed (stale, unknown and closed-final refused) + settings.update hours/email/colour (invalid and non-settings sponsor refused); read-only scopes refused; attributed; no message, job or network')
}

// A support agent works a mailed-in queue: who wrote, their other tickets, a named
// teammate, and spam closed without a word to its sender. Mail is counted at the provider.
export async function queueStepsJourney({app,native,call,rpc,context,owner}){
 const project=owner.projectId,inbound='queue@inbound.example.test',sender='queue@desk.example.test'
 const prior=await app.first('SELECT * FROM email_settings WHERE project_id=?',project)
 await app.takeJobs()
 await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:sender,INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
 await native(`/api/management/projects/${project}/email-settings`,{method:'PUT',body:{from_name:'Support',from_address:sender,inbound_address:inbound,is_enabled:true}})
 try{
  const mailIn=async(name,email,subject,text)=>{
   const domain=email.split('@')[1],result=await app.email(`From: ${name} <${email}>\r\nTo: ${inbound}\r\nSubject: ${subject}\r\nMessage-ID: <${randomUUID()}@${domain}>\r\nAuthentication-Results: mx.cloudflare.net; dkim=pass header.d=${domain}; dmarc=pass header.from=${domain}\r\nMIME-Version: 1.0\r\nContent-Type: text/plain\r\n\r\n${text}`,{from:email,to:inbound})
   assert.equal(result.status,200,JSON.stringify(result))
   return app.first('SELECT c.id,c.contact_id FROM conversations c JOIN contacts ct ON ct.id=c.contact_id WHERE ct.email=? AND c.subject=?',email,subject)
  }
  const mailTo=email=>app.requests.filter(request=>request.url==='https://api.resend.com/emails'&&request.body.includes(email)).length
  const greg=await mailIn('Greg Malone','greg@malones.example.test','Third time asking','My order has not arrived. '+'Please look into it. '.repeat(30))
  const spam=await mailIn('Rank Boost','hello@rankboost.example.test','Get to page one','Reply now for a better rank.')
  const secret=await mailIn('Sam Patient','sam@patients.example.test','My record','Words before it. '.repeat(20)+'My number is 321-54-6789.')
  // A gateway that passes the From header on whole names its sender too, however the name was written. A name it states itself comes first.
  const gateway=[['"Malone, Wendy" <wendy@gateway.example.test>','Malone, Wendy'],['=?UTF-8?Q?Zo=C3=AB_Wren?= <zoe@gateway.example.test>','Zoë Wren'],['=?UTF-8?B?0JDQvdC90LA=?= <anna@gateway.example.test>','Анна'],
   ['Shop <ines@gateway.example.test>','Ines Moss','Ines Moss'],['bare@gateway.example.test',null],['"vip@other.example.test" <vip@gateway.example.test>',null]]
  for(const [index,[from,,fromName]] of gateway.entries())await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},
   body:{from,to:inbound,messageId:`<${randomUUID()}@gateway.example.test>`,subject:'Gateway '+index,text:'Where is my order?',...(fromName&&{fromName})}})
  // Send whatever intake owes first, so later counts are only what the agent's own steps cause.
  const settle=async()=>{await app.drainJobs();await app.scheduled();await app.drainJobs()}
  await settle()
  const list='happytohelp.conversations.list',read='happytohelp.conversations.read'
  const rows=async(args,credential)=>{const result=await call(list,args,credential);assert.equal(result.outcome,'done',JSON.stringify(result));return result.result.conversations}
  const row=(await rows({q:'Third time asking'}))[0]
  assert.deepEqual(row.requester,{id:greg.contact_id,name:'Greg Malone',email:'greg@malones.example.test'},'a raw email names its sender')
  for(const [index,[from,name]] of gateway.entries()){
   const [{id}]=await rows({q:'Gateway '+index})
   assert.equal((await call(read,{id})).result.ticket.requester.name,name,from)
  }
  assert.ok(row.excerpt.startsWith('My order has not arrived.')&&row.excerpt.length<=200);assert.equal(row.excerpt_message_id,row.last_message_id)
  assert.equal((await rows({q:'My record'}))[0].excerpt,null,'protected content past the cut is held back, so the queue stays readable')
  for(const filter of [{email:'GREG@malones.example.test'},{requester_id:greg.contact_id}])assert.deepEqual((await rows(filter)).map(r=>r.id),[greg.id])
  assert.deepEqual(await rows({email:'malones.example.test'}),[],'only an exact address matches')

  // Without the people grant, no name or address, and no way to search by one.
  const noPeople=await accessToken(context,{scope:`${list} ${read}`}),listOnly=await accessToken(context,{scope:list})
  const plain=(await rows({q:'Third time asking'},noPeople))[0]
  assert.ok(!('requester' in plain)&&plain.excerpt);assert.ok(!JSON.stringify((await call(read,{id:greg.id},noPeople)).result).includes('greg@malones.example.test'))
  assert.equal((await call(list,{email:'greg@malones.example.test'},noPeople)).code,'insufficient_scope')
  assert.ok(!('excerpt' in (await rows({q:'Third time asking'},listOnly))[0]),'message text needs the transcript grant')

  const brief=(await call(read,{id:greg.id})).result.ticket,full=(await call(read,{id:greg.id,include_history:true})).result.ticket
  assert.equal(brief.requester.name,'Greg Malone');assert.ok(!('history' in brief));assert.equal(brief.history_count,full.history.length);assert.ok(full.history.length>0)

  const team=await call('happytohelp.teammates.list',{id:greg.id});assert.equal(team.outcome,'done',JSON.stringify(team))
  const jordan=team.result.teammates.find(person=>person.name==='Jordan Support');assert.deepEqual(Object.keys(jordan).sort(),['id','name'])
  const assigned=await call('happytohelp.conversations.assign',{id:greg.id,version:full.ticket_version,user_id:jordan.id,idempotency_key:randomUUID()})
  assert.equal(assigned.result.ticket.assigned_to,jordan.id,JSON.stringify(assigned))
  assert.equal((await rpc('tools/call',{name:'happytohelp.teammates.list',arguments:{}},noPeople)).status,403,'teammate names need their own grant')

  const before=[mailTo('rankboost.example.test'),mailTo('greg@malones.example.test')],version=(await call(read,{id:spam.id})).result.ticket.ticket_version
  const closed=await call('happytohelp.conversations.spam',{id:spam.id,version,idempotency_key:randomUUID()})
  assert.equal(closed.outcome,'done',JSON.stringify(closed));assert.equal(closed.result.ticket.status_category,'solved')
  const blocked=()=>app.first("SELECT json_extract(metadata_json,'$.is_blocked') blocked FROM contacts WHERE id=?",spam.contact_id)
  assert.equal((await blocked()).blocked,1)
  // An ordinary solve still tells its customer, so the silence above is the spam close and not a mail fault.
  await call('happytohelp.conversations.status',{id:greg.id,version:assigned.result.ticket.ticket_version,status_id:'solved',idempotency_key:randomUUID()})
  await settle()
  assert.equal(mailTo('rankboost.example.test'),before[0],'the spammer hears nothing');assert.equal(mailTo('greg@malones.example.test'),before[1]+1)
  assert.equal((await call('happytohelp.conversations.spam',{id:secret.id,version:9999,idempotency_key:randomUUID()})).code,'revision_conflict')
  assert.equal((await app.first("SELECT json_extract(metadata_json,'$.is_blocked') blocked FROM contacts WHERE id=?",secret.contact_id)).blocked,null,'a refused close blocks nobody')

  const report='happytohelp.reports.read',day=new Date().toISOString().slice(0,10)
  assert.equal((await call(report,{start:day})).outcome,'done')
  const empty=(await rpc('tools/call',{name:report,arguments:{start:day,end:day}})).data.result._meta['com.runeditrun/error']
  assert.equal(empty.code,'invalid_arguments');assert.ok(JSON.stringify(empty).includes('reason'))
 }finally{
  await app.takeJobs()
  await app.db.prepare('DELETE FROM email_settings WHERE project_id=?').bind(project).run()
  if(prior)await app.db.prepare(`INSERT INTO email_settings(${Object.keys(prior).join(',')}) VALUES(${Object.keys(prior).map(()=>'?').join(',')})`).bind(...Object.values(prior)).run()
  await app.configure({EMAIL_PROVIDER:undefined,EMAIL_API_KEY:undefined,EMAIL_FROM:undefined,INBOUND_EMAIL_TOKEN:undefined})
 }
}
