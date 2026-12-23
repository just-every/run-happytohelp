import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {mailApp,message,recipients,replyTo} from './app.mjs'

// Published workflow decisions use the same proven-address and durable-delivery
// doors as native triggers. Capture only at the provider edge.
export async function workflowNotices(m){
 const {app,mail}=m,base='/api/dashboard/projects/p',rules=base+'/workflow-rules'
 const owner={headers:m.operator},request=async(path,body)=>app.ok(path,{...owner,...(body===undefined?{}:{body})})
 const deliveries=marker=>mail.sent.filter(entry=>entry.body.text?.startsWith(marker))
 for(const mode of ['confirmed','refused','uncertain']){
  const marker=`Workflow ${mode}:`,subject=`Workflow notice ${mode}`
  const definition={name:subject,kind:'event',event_kind:'customer_reply',conditions:{all:[{field:'subject',op:'eq',value:subject}]},actions:[{type:'assign',user_id:'op'},{type:'notify',kind:'assignee',message:marker+' {{ticket.id}}'},...(mode==='confirmed'?[{type:'notify',kind:'customer_update',message:'Customer '+marker+' {{ticket.id}}'}]:[]),{type:'priority',priority:'high'},...(mode==='confirmed'?[{type:'status',status_id:'pending'}]:[])]}
  const {rule}=await request(rules,definition),before=mail.attempts
  assert.equal((await request(`${rules}/${rule.id}/preview`,{})).side_effects,false)
  assert.equal(mail.attempts,before,'workflow previews have no network effects')
  await request(`${rules}/${rule.id}/publish`,{})
  mail.respond=entry=>{if(!entry.body.text?.startsWith(marker))return undefined;if(mode==='uncertain')throw new Error('response lost after acceptance');if(mode==='refused')return new Response('refused',{status:422})}
  const messageId=`synthetic-happytohelp-workflow-${mode}`,from=`workflow-${mode}@example.com`
  assert.equal((await m.gateway({messageId,to:'inbound@example.com',from,cc:['cc@example.com','unproven@example.net'],subject,text:'Please review this order'})).status,201)
  await app.scheduled();await app.scheduled()
  const id=(await m.claim(messageId)).conversation_id,runs=async()=>(await request(`${base}/workflow-runs?conversation_id=${id}`)).runs.filter(run=>run.rule_id===rule.id)
  const run=(await runs())[0];assert.ok(run)
  assert.equal(run.state,mode==='confirmed'?'complete':mode==='refused'?'failed':'uncertain',run.reason)
  assert.deepEqual(deliveries(marker).map(entry=>recipients(entry.body)),[['op@example.com']],'only the current assignee receives the teammate action')
  for(const entry of deliveries(marker))assert.equal(entry.body.headers['X-Auto-Response-Suppress'],'All')
  if(mode==='confirmed')assert.deepEqual(deliveries('Customer '+marker).flatMap(entry=>recipients(entry.body)).sort(),['cc@example.com',from].sort(),'customer actions reach the requester and independently proven CC only')
  assert.equal((await app.first('SELECT priority FROM conversations WHERE id=?',id)).priority,mode==='confirmed'?'high':'normal','later actions require a confirmed delivery')
  if(mode==='confirmed')assert.equal((await app.first('SELECT status_category FROM conversations WHERE id=?',id)).status_category,'pending','the published event rule applies its status action after confirmed notices')
  const counts=[deliveries(marker).length,deliveries('Customer '+marker).length]
  await app.configure({});await app.scheduled();await app.scheduled()
  assert.deepEqual([deliveries(marker).length,deliveries('Customer '+marker).length],counts,'restart never repeats a terminal or uncertain notification')
  assert.equal((await runs()).length,1)
  if(mode==='uncertain'){
   const current=(await runs())[0],review={expected_updated_at:current.updated_at,note:'Reviewed the provider receipt; the external outcome is still unknown. Close remaining work.',reference:'synthetic-happytohelp-5'},path=`${base}/workflow-runs/${current.id}/reconcile`,beforeReview=mail.attempts
   assert.equal((await app.call(path,{headers:{Authorization:'Bearer watch-token'},body:review})).status,403)
   assert.equal((await app.call(path,{...owner,body:{...review,expected_updated_at:current.updated_at-1}})).status,409)
   const foreign=await app.seedWorkspace('workflow-review-foreign')
   assert.equal((await app.call(`/api/dashboard/projects/${foreign.projectId}/workflow-runs/${current.id}/reconcile`,{token:foreign.tokens.owner,body:review})).status,404)
   const reconciled=await request(path,review);assert.equal(reconciled.state,'cancelled');assert.equal(reconciled.provider_outcome,'unchanged')
   assert.equal((await app.call(path,{...owner,body:review})).status,409,'review cannot be repeated against an obsolete frontier')
   assert.equal((await runs())[0].state,'cancelled')
   const audit=await app.first("SELECT detail_json FROM audit_events WHERE project_id='p' AND action='workflow.run.reconciled' AND target_id=?",current.id)
   assert.deepEqual(JSON.parse(audit.detail_json),{run_id:current.id,previous_state:'uncertain',cursor:current.cursor,note:review.note,reference:review.reference,disposition:'remaining_actions_cancelled',provider_outcome:'unchanged'})
   await app.configure({});await app.scheduled();assert.equal(mail.attempts,beforeReview,'manual reconciliation and restart never send or resume remaining actions')
   assert.equal((await app.first('SELECT priority FROM conversations WHERE id=?',id)).priority,'normal')
   assert.equal((await app.first("SELECT count(*) n FROM workflow_notifications WHERE conversation_id=? AND state='uncertain'",id)).n,1,'the uncertain provider record remains uncertain')
  }
  await request(`${rules}/${rule.id}/pause`,{})
  await m.gateway({messageId:messageId+'-paused',to:'inbound@example.com',from,subject,text:'Another matching request'})
  await app.scheduled();assert.deepEqual([deliveries(marker).length,deliveries('Customer '+marker).length],counts,'pause prevents subsequent effects')
  mail.respond=null
 }
}

// The team hears of every ticket on which a person waits, also when the subject reads like a payment notice or an
// absence notice came to the same ticket. A customer who writes such a subject is answered like any other. A program's
// receipt with the same words, which its return path gives away, and a ticket with an absence notice get nothing.
export async function workflowReceiptNotices(m){
 const {app,mail}=m,base='/api/dashboard/projects/p',request=(path,body)=>app.ok(base+path,{headers:m.operator,...(body===undefined?{}:{body})})
 const cases={person:['bill@example.com','Invoice from Quillmoor has the wrong name'],words:['eve@example.com','Delivery status'],receipt:['billing@example.com','Invoice from Paper Supplier'],mixed:['dee@example.com','Where is my parcel'],machine:['cal@example.com','A machine writes']}
 const publish=async definition=>{const {rule}=await request('/workflow-rules',definition);await request(`/workflow-rules/${rule.id}/publish`,{});return rule}
 const subjects=Object.values(cases).map(([,subject])=>({field:'subject',op:'eq',value:subject})),notify=(kind,message)=>({type:'notify',kind,message:message+' {{ticket.id}}'})
 const waiting=await publish({name:'Receipt words',kind:'event',event_kind:'customer_reply',conditions:{all:[],any:subjects},actions:[{type:'assign',user_id:'op'},notify('assignee','Somebody waits:'),notify('customer_update','Dear customer:')]})
 const answered=await publish({name:'Answered by a machine',kind:'event',event_kind:'operator_reply',conditions:{all:[],any:subjects},actions:[notify('assignee','Answered:')]})
 const before=mail.sent.length,automatic={'Auto-Submitted':'auto-replied'},ids={}
 for(const [key,[from,subject]] of Object.entries(cases)){
  const messageId='receipt-words-'+key;assert.equal((await m.gateway({messageId,to:'inbound@example.com',from,subject,text:'Please have a look.',...(key==='machine'?{headers:automatic}:{}),envelopeFrom:key==='receipt'?'bounces+12-inbound=example.com@mail.example.com':key==='person'?'SRS0=Hk2=AB=example.com=bill@forward.example':from})).status,201)
  ids[key]=(await m.claim(messageId)).conversation_id
 }
 for(const [key,reasons] of [['person',[]],['words',[]],['receipt',['receipt-or-notice']]])assert.deepEqual(JSON.parse((await m.claim('receipt-words-'+key)).evidence_json).reasons,reasons,key)
 for(const [key,text,headers] of [['away','I am away.',automatic],['back','Any news about it?',{}]]){
  assert.equal((await m.gateway({messageId:'receipt-words-'+key,to:'inbound@example.com',from:'dee@example.com',subject:'Re: Where is my parcel',text,headers:{...headers,References:'<receipt-words-mixed>'}})).status,201)
  const claim=await m.claim('receipt-words-'+key);assert.deepEqual([claim.conversation_id,claim.automatic],[ids.mixed,key==='away'?1:0])
 }
 await app.scheduled();await app.scheduled()
 const told=marker=>mail.sent.slice(before).filter(entry=>entry.body.text?.startsWith(marker)),reference=id=>id.slice(0,8).toUpperCase()
 assert.deepEqual(told('Somebody waits:').map(entry=>[recipients(entry.body)[0],entry.body.text.match(/[0-9A-F]{8}/)?.[0]]).sort(),['person','words','receipt','mixed'].map(key=>['op@example.com',reference(ids[key])]).sort())
 // The teammate is away as well: that answer reaches no rule, so nobody is told again.
 for(const [index,entry] of told('Somebody waits:').entries())await m.gateway({messageId:'receipt-words-staff-'+index,to:replyTo(entry.body),from:'op@example.com',subject:'Automatic reply: '+entry.body.subject,text:'I am away.',headers:automatic})
 await app.scheduled();await app.scheduled()
 assert.deepEqual(told('Answered:'),[]);assert.equal(told('Somebody waits:').length,4)
 const customers=Object.values(cases).map(([from])=>from),written=mail.sent.slice(before).flatMap(entry=>recipients(entry.body)).filter(address=>customers.includes(address))
 assert.deepEqual([...new Set(written)].sort(),['bill@example.com','eve@example.com'],'no program and no ticket with an absence notice gets automatic mail')
 assert.deepEqual(told('Dear customer:').flatMap(entry=>recipients(entry.body)).sort(),['bill@example.com','eve@example.com'])
 for(const rule of [waiting,answered])await request(`/workflow-rules/${rule.id}/pause`,{})
}

// Mail set aside on a ticket may be the answer it waits for. Its team hears of it once, nothing of the mail is
// repeated, and no reminder asks the customer again while it waits. Mail that names no ticket stays quiet.
export async function heldAnswerNotices(){
 const start=Date.now(),m=await mailApp({bindings:{H2H_LOCAL:'true',H2H_WORKFLOW_NOW:String(start)}}),{app,mail,DB}=m,base='/api/dashboard/projects/p',held='/api/management/projects/p/suspended'
 try{
  await DB.batch([DB.prepare("UPDATE memberships SET role='owner' WHERE user_id='op'"),DB.prepare("UPDATE sessions SET role='owner' WHERE actor_id='op'")])
  const request=(path,body,method)=>app.ok(path,{headers:m.operator,...(body===undefined?{}:{body}),...(method?{method}:{})}),later=async hours=>{await app.configure({H2H_WORKFLOW_NOW:String(start+hours*3600000)});await app.scheduled();await app.scheduled()}
  const patch=async(id,changes)=>request(`${base}/conversations/${id}/ticket`,{expected_version:(await request(`${base}/conversations/${id}/ticket`)).data.ticket_version,...changes},'PATCH')
  const nudge='We are waiting for your reply.',{rule}=await request(base+'/workflow-rules',{name:'Pending 48h nudge',kind:'time',position:10,conditions:{all:[{field:'status_category',op:'eq',value:'pending'}],any:[]},time:{field:'pending_at',hours:48},actions:[{type:'notify',kind:'customer_update',message:nudge}]})
  await request(`${base}/workflow-rules/${rule.id}/publish`,{});await request('/api/management/projects/p/sender-rules',{address:'@blocked.example',action:'block'})
  const ids={},receive=async(messageId,from,options={})=>{await m.email(message({id:messageId+'@example.com',to:'inbound@example.com',from,subject:'Boots '+messageId,text:'Where are my boots?',...options}),{from,to:'inbound@example.com',direct:true});return m.claim(messageId+'@example.com')}
  for(const key of ['colleague','spam','machine','quiet']){
   ids[key]=(await receive(key,key+'@example.com')).conversation_id
   await patch(ids[key],{status_id:'pending',...(key==='spam'?{}:{assigned_to:'op'})})
  }
  await DB.prepare("INSERT INTO user_project_preferences(project_id,user_id,is_notified_on_unassigned_activity) VALUES('p','op',1) ON CONFLICT(project_id,user_id) DO UPDATE SET is_notified_on_unassigned_activity=1").run()
  await app.scheduled();const before=mail.sent.length
  const answers=(key,extra='')=>({headers:`${extra}References: <${key}@example.com>\r\n`,text:'It is size 42.'}),spam='X-Spam-Score: 8\r\n'
  const set=async(...mailing)=>{const {state,error}=await receive(...mailing);assert.equal(state,'suspended');return error}
  assert.equal(await set('blocked-answer','thief@blocked.example',answers('colleague')),'blocked_sender')
  assert.equal(await set('colleague-answer','other@example.net',answers('colleague')),'thread_identity_mismatch')
  for(const index of [1,2,3])await set('more-'+index,`more${index}@example.net`,answers('colleague'))
  assert.equal(await set('spam-answer','spam@example.com',answers('spam',spam)),'spam')
  assert.equal(await set('machine-answer','away@example.net',answers('machine','Auto-Submitted: auto-replied\r\n')),'thread_identity_mismatch')
  assert.equal(await set('stranger','bulk@example.net',{headers:spam,text:'Buy now'}),'spam')
  await app.scheduled();await app.scheduled()
  const told=mail.sent.slice(before);assert.deepEqual(told.map(entry=>[recipients(entry.body),entry.body.subject]).sort(),['colleague','spam'].map(key=>[['op@example.com'],`Support ticket #${ids[key].slice(0,8).toUpperCase()}`]).sort(),'one notice for a ticket, however much mail waits on it')
  for(const entry of told){assert.match(entry.body.text,/waits in Suspended mail/);assert.ok(!/size 42|example\.net/.test(entry.body.text))}
  const inbox=(await request('/api/management/projects/p/notification-inbox')).data.filter(row=>row.kind==='held_mail')
  assert.deepEqual(inbox.map(row=>row.conversation_id).sort(),[ids.colleague,ids.spam].sort());assert.ok(inbox.every(row=>/waits in Suspended mail/.test(row.label)))
  const nudged=()=>mail.sent.filter(entry=>entry.body.text===nudge).flatMap(entry=>recipients(entry.body)).sort()
  await later(49);await later(50);assert.deepEqual(nudged(),['machine@example.com','quiet@example.com'],'no reminder while a possible answer waits')
  for(const row of (await request(held)).data)await request(`${held}/${row.id}`,undefined,'DELETE')
  await later(52);await later(53);assert.deepEqual(nudged(),['colleague@example.com','machine@example.com','quiet@example.com','spam@example.com'],'the reminder follows once nothing waits')
 }finally{await m.close()}
}

// The workflow editor's named-group option identifies a group, never a user.
// Both audiences retain their current membership and personal delivery choices.
export async function workflowGroupNotices(m){
 const {app,DB,mail}=m,base='/api/dashboard/projects/p',owner={headers:m.operator},req=(path,body,method)=>app.ok(base+path,{...owner,...(body===undefined?{}:{body}),...(method?{method}:{})})
 const group=(await req('/ticket-groups',{name:'Workflow review',members:['op','watch']})).data
 const incoming={messageId:'synthetic-happytohelp-30',to:'inbound@example.com',from:'group-workflow@example.com',subject:'Workflow group review',text:'Please review this order'}
 await m.gateway(incoming);const id=(await m.claim(incoming.messageId)).conversation_id
 await req(`/conversations/${id}/followers`,{user_ids:['op','watch']},'PUT')
 const definition={name:'Explicit group and follower workflow',kind:'event',event_kind:'customer_reply',conditions:{all:[{field:'subject',op:'eq',value:incoming.subject}]},actions:[{type:'assign',user_id:null,group_id:group.id},{type:'notify',kind:'group',recipient_id:group.id,message:'Group workflow: {{ticket.id}}'},{type:'notify',kind:'followers',message:'Follower workflow: {{ticket.id}}'}]}
 const {rule}=await req('/workflow-rules',definition)
 const foreign=await app.seedWorkspace('foreign-notify-group')
 const foreignGroup=(await app.ok(`/api/dashboard/projects/${foreign.projectId}/ticket-groups`,{token:foreign.tokens.owner,body:{name:'Foreign team',members:[]}})).data
 assert.equal((await app.call(base+'/workflow-rules',{...owner,body:{...definition,actions:[{type:'notify',kind:'group',recipient_id:foreignGroup.id}]}})).status,400,'a workflow cannot name another workspace group')
 assert.equal((await app.call(base+'/workflow-rules',{...owner,body:{...definition,actions:[{type:'notify',kind:'followers',recipient_id:'op'}]}})).status,400,'a follower action cannot redirect to a chosen member')
 assert.equal((await req(`/workflow-rules/${rule.id}/preview`,{})).side_effects,false)
 await req(`/workflow-rules/${rule.id}/publish`,{})
 const secret=(await DB.prepare("SELECT verification_secret FROM projects WHERE id='p'").first()).verification_secret
 const signed=(await app.ok('/api/identity/widget/session',{body:{widgetKey:'w',identifier:incoming.from,email:incoming.from,contact_hash:createHmac('sha256',secret).update(incoming.from).digest('hex')},headers:{Origin:'https://example.com'}}))
 const ticket=(await req(`/conversations/${id}/ticket`)).data
 await app.ok(`/api/conversations/${id}/messages`,{token:signed.token,body:{localId:'synthetic-happytohelp-31',content:'Here is the order reference',expectedRevision:ticket.revision,expectedLastMessageId:ticket.last_message_id}})
 await app.scheduled();await app.scheduled()
 const run=(await req(`/workflow-runs?conversation_id=${id}`)).runs.find(r=>r.rule_id===rule.id);assert.equal(run.state,'complete',run.reason)
 for(const marker of ['Group workflow:','Follower workflow:'])assert.deepEqual(mail.sent.filter(e=>e.body.text?.startsWith(marker)).flatMap(e=>recipients(e.body)),['op@example.com'],'watch opted out of email; only the current permitted recipient is emailed')
 const inbox=(await app.ok('/api/management/projects/p/notification-inbox',{headers:{Authorization:'Bearer watch-token'}})).data
 for(const kind of ['group','follower'])assert.ok(inbox.some(n=>n.conversation_id===id&&n.kind===kind),'watch retains the preferred inbox notice')
 const before=mail.attempts;await app.configure({});await app.scheduled();assert.equal(mail.attempts,before,'completed audience claims are not replayed after restart')
 await req(`/workflow-rules/${rule.id}/pause`,{})
}
