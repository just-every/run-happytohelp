import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from '../agent-door/sponsor-binding-fixture.mjs'

export async function workflowJourney(){
 const attempts=[],unexpected=[]
 const {app,native,owner,email}=await sponsorBindingFixture({withTicket:false,outbound:async request=>{
  if(request.url.startsWith('https://cloudflare-dns.com/dns-query?'))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})
  if(request.url!=='https://api.resend.com/emails'){unexpected.push(request.url);return new Response(null,{status:403})}
  attempts.push(await request.json())
  return Response.json({id:randomUUID()})
 }})
 const management='/api/management/projects/'+owner.projectId,desk='/api/dashboard/projects/'+owner.projectId
 const notices=management+'/automatic-notices',rules=desk+'/workflow-rules'
 const inspect=async()=>(await native(notices)).workflow
 const change=async action=>native(notices,{method:'PUT',body:{family:'workflow',action,revision:(await inspect()).revision}})
 const ticket=id=>desk+'/conversations/'+id+'/ticket'
 const run=async(id,rule)=>(await native(desk+'/workflow-runs?conversation_id='+id)).runs.find(row=>row.rule_id===rule)
 const publish=async body=>{
  const {rule}=await native(rules,{body})
  await native(rules+'/'+rule.id+'/publish',{body:{}})
  return rule.id
 }
 const inbox='intake@desk.example.test',sender='staff@desk.example.test'
 const incoming=async(label,subject='Support request')=>(await app.ok('/api/integrations/email/inbound',{token:'synthetic-inbound',
  body:{from:label+'@sender.example.test',to:inbox,messageId:'<'+label+'@sender.example.test>',subject,text:'Please review.'}})).conversationId
 const trigger=(id,headers)=>app.call(ticket(id),{token:owner.token,method:'PATCH',body:{priority:'high'},headers})
 const sent=marker=>attempts.filter(entry=>entry.text.startsWith(marker)).flatMap(entry=>entry.to)
 const customer='Requester follow-up',staff='Review assigned request',timer='Due follow-up'
 try{
  await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic',EMAIL_FROM:sender,INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
  await native(management+'/email-settings',{method:'PUT',body:{from_name:'Support',from_address:sender,inbound_address:inbox,is_enabled:true}})
  await native(desk+'/routing-operators',{method:'PUT',body:{operators:[{user_id:owner.userId,available:true,capacity:20,skills:[]}]}})
  const conditions={all:[{field:'priority',op:'eq',value:'high'}]}
  await publish({name:'High priority routing',kind:'routing',conditions,routing:{strategy:'named',user_id:owner.userId}})
  const mixed=await publish({name:'Notify then route',kind:'event',event_kind:'changed',conditions,actions:[
   {type:'notify',kind:'customer_update',message:customer},{type:'route'},
   {type:'notify',kind:'assignee',message:staff},{type:'priority',priority:'urgent'}]})
  const before=await incoming('before'),pending=await incoming('pending'),delayed=await incoming('delayed'),during=await incoming('during')
  await app.scheduled()
  assert.equal((await trigger(before)).status,200)
  assert.deepEqual(sent(customer),['before@sender.example.test'])
  assert.deepEqual(sent(staff),[email])
  const interrupt=statement=>({'x-test-fault':'db-interrupt','x-test-statement':statement})
  await trigger(pending,interrupt('INSERT OR IGNORE INTO workflow_notifications'))
  const receipt=id=>app.first("SELECT state,detail FROM workflow_notifications WHERE conversation_id=? AND kind='customer_update'",id)
  assert.equal((await receipt(pending)).state,'pending')
  await change('hold')
  await app.configure({})
  const held=await inspect()
  assert.equal(held.held,true)
  const published=held.rules.find(row=>row.id===mixed)
  assert.equal(published.actions[0].effective,false)
  assert.equal(published.actions[2].audience,'assignee')
  assert.ok(held.notifications.some(row=>row.customer&&row.state==='pending'&&row.total===1))
  assert.ok(!JSON.stringify(held).includes(customer))
  assert.equal((await trigger(during)).status,200)
  const checkHeld=async id=>{
   const result=await run(id,mixed)
   assert.equal(result.state,'complete',result.reason)
   assert.equal(result.cursor,result.actions.length)
   const row=await receipt(id)
   assert.equal(row.state,'not_delivered')
   assert.ok(row.detail&&row.detail===result.reason)
   const {data}=await native(ticket(id))
   assert.equal(data.assigned_to,owner.userId)
   assert.equal(data.priority,'urgent')
  }
  await checkHeld(during)
  assert.equal(sent(staff).length,2)
  assert.deepEqual(sent(customer),['before@sender.example.test'])
  // Lose the invocation after the journal lease, before planning any run.
  await trigger(delayed,interrupt('UPDATE workflow_events SET lease_token='))
  assert.equal(await run(delayed,mixed),undefined)
  const timed=await publish({name:'Due customer update',kind:'time',time:{field:'created_at',hours:0},
   conditions:{all:[{field:'subject',op:'eq',value:'Timed request'}]},actions:[{type:'notify',kind:'request_received',message:timer}]})
  const overdue=await incoming('overdue','Timed request')
  assert.equal(await run(overdue,timed),undefined)
  await change('restore')
  await app.configure({})
  const tick=()=>app.scheduled({'x-test-clock':'advance'},{after:180000})
  await tick()
  await tick()
  await checkHeld(pending)
  await checkHeld(delayed)
  assert.equal((await app.first("SELECT state FROM workflow_notifications WHERE conversation_id=? AND kind='request_received'",overdue)).state,'not_delivered')
  assert.deepEqual(sent(timer),[])
  assert.deepEqual(sent(customer),['before@sender.example.test'])
  assert.equal(sent(staff).length,4)
  const fresh=await incoming('fresh','Timed request')
  await app.scheduled({'x-test-clock':'advance'},{after:7200000})
  assert.equal((await trigger(fresh)).status,200)
  assert.deepEqual(sent(customer),['before@sender.example.test','fresh@sender.example.test'])
  assert.deepEqual(sent(timer),['fresh@sender.example.test'])
  assert.deepEqual(sent(staff),Array(5).fill(email))
  // A hold wins the recipient claim even after the workflow took its lease.
  const race=await incoming('race')
  await app.scheduled()
  await trigger(race,{'x-test-statement':'INSERT OR IGNORE INTO notification_trigger_claims',
   'x-test-before-statement':`UPDATE project_settings SET settings_json=json_set(settings_json,'$.workflow_notices.held',json('true')) WHERE project_id='${owner.projectId}'`})
  await checkHeld(race)
  assert.deepEqual(sent(customer),['before@sender.example.test','fresh@sender.example.test'])
  assert.deepEqual(sent(staff),Array(6).fill(email))
  assert.deepEqual(unexpected,[])
  console.log('Intercepted workflow attempts', {customer:sent(customer).length,staff:sent(staff).length,timer:sent(timer).length})
 }finally{await app.close()}
}
