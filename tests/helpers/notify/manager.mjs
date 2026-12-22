import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from '../agent-door/sponsor-binding-fixture.mjs'
import {resultOf,errorCode} from '../agent-door/effect-workflow-assertions.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {door} from './automatic.mjs'

export async function managerJourney(){
 const attempts=[],unexpected=[]
 const f=await sponsorBindingFixture({withTicket:false,outbound:async request=>{
  if(request.url.startsWith('https://cloudflare-dns.com/dns-query?'))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})
  if(request.url!=='https://api.resend.com/emails'){unexpected.push(request.url);return new Response(null,{status:403})}
  const body=await request.json()
  attempts.push(body)
  return body.text==='Private reminder'&&[].concat(body.to).includes('copy@sender.example.test')?
   new Response(null,{status:422}):Response.json({id:randomUUID()})
 }})
 const {app,native,owner}=f,project_id=owner.projectId,desk='/api/dashboard/projects/'+project_id,base='/api/management/projects/'+project_id
 const status='happytohelp.conversations.status',name=(family,action)=>'happytohelp.notices.'+(family?family+'.':'')+action
 const names=['','workflow','survey'].flatMap(k=>[name(k,'hold'),name(k,'restore')])
 try{
  await f.connect();await f.adopt()
  const {done,call,inspect}=await door(f,[...names,name('','read'),status])
  const write=(revision)=>({project_id,revision,idempotency_key:randomUUID()})
  const inbox='in@desk.example.test',sender='staff@desk.example.test'
  await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic',EMAIL_FROM:sender,INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
  await native(base+'/email-settings',{method:'PUT',body:{from_name:'Desk',from_address:sender,inbound_address:inbox,is_enabled:true}})
  const receive=async(label,subject='Delivery',cc=[])=>{
   const result=await app.ok('/api/integrations/email/inbound',{token:'synthetic-inbound',body:{from:label+'@sender.example.test',to:inbox,cc,
    messageId:randomUUID(),subject,text:'Where is my order?'}})
   await app.scheduled()
   return result.conversationId
  }
  const args=async id=>({id,status_id:'solved',version:(await native(desk+'/conversations/'+id+'/ticket')).data.ticket_version,idempotency_key:randomUUID()})
  const state=await inspect()
  const old=await f.bearer([name('','hold')])
  for(const key of ['workflow','survey'])assert.equal(errorCode(await call(name(key,'hold'),write(state[key].revision),old)),'insufficient_scope')
  const [workflow,survey]=await Promise.all(['workflow','survey'].map(key=>done(name(key,'hold'),write(state[key].revision))))
  const first=await receive('autonomous')
  await done(status,await args(first))
  assert.equal(attempts.length,2)
  const automatic=await done(name('','hold'),write(state.revision))
  const rules=desk+'/workflow-rules'
  const publish=async body=>{
   const {rule}=await native(rules,{body})
   await native(rules+'/'+rule.id+'/publish',{body:{}})
   return rule.id
  }
  const timer=await publish({kind:'time',name:'Private timer',time:{field:'created_at',hours:0},
   conditions:{all:[{field:'subject',op:'eq',value:'Private timer'}]},actions:[{type:'status',status_id:'solved'}]})
  const tick=async label=>{
   const id=await receive(label,'Private timer')
   await app.scheduled({'x-test-clock':'advance'},{after:label==='held-timer'?3600000:7200000})
   assert.equal((await native(desk+'/conversations/'+id+'/ticket')).data.status_category,'solved')
  }
  const report=await inspect()
  assert.ok(report.workflow.held&&report.survey.held&&report.held)
  assert.equal(report.workflow.rules.find(r=>r.id===timer).actions[0].may_trigger_ticket_solved,false)
  assert.doesNotMatch(JSON.stringify(report),/Private|@/)
  await tick('held-timer')
  await done(status,await args(await receive('held-auto')))
  await f.advanceRevision({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'approval',approver:['sponsor'],wait:'PT1H'}]})
  const approved=await receive('approved')
  const pending=resultOf(await call(status,await args(approved)))
  const path='/agents/api/approvals/'+pending._meta['com.runeditrun/approval'].id
  const person=(route,body)=>app.ok(route,{body,headers:{Origin:app.origin,Cookie:'h2h_session='+owner.token}})
  const {approval:{revision,summary_sha256,yes}}=await person(path)
  await person(path+'/approve',{revision,summary_sha256,yes})
  assert.equal((await native(desk+'/conversations/'+approved+'/ticket')).data.status_category,'solved')
  assert.equal(attempts.length,2)
  await f.advanceRevision(autonomousPolicy())
  assert.equal(errorCode(await call(name('workflow','restore'),write(survey.revision))),'revision_conflict')
  await done(name('survey','restore'),write(survey.revision))
  assert.ok((await inspect()).workflow.held)
  await done(name('workflow','restore'),write(workflow.revision))
  await app.db.prepare("INSERT INTO contacts(id,project_id,email,external_id,is_verified,metadata_json,created_at) VALUES('proven',?,'copy@sender.example.test','copy@sender.example.test',1,'{}',1)").bind(project_id).run()
  await publish({kind:'event',name:'Private reminder',event_kind:'customer_reply',conditions:{all:[{field:'subject',op:'eq',value:'Follow-up'}]},
   actions:[{type:'notify',kind:'customer_update',message:'Private reminder'}]})
  const failed=await receive('partial','Follow-up',['copy@sender.example.test','unknown@sender.example.test'])
  const summary=await inspect()
  assert.doesNotMatch(JSON.stringify(summary),/Private|@/)
  const workflowAttempts=attempts.filter(m=>m.text==='Private reminder')
  assert.equal(workflowAttempts.length,2)
  const copies=attempts.filter(m=>m.text.includes('Where is my order?'))
  assert.equal(copies.length,1)
  assert.equal(attempts.length,5)
  assert.equal(summary.workflow.claims.length,1)
  const batch=summary.workflow.claims[0]
  assert.deepEqual([batch.state,batch.total,batch.recorded_recipients,batch.accepted,batch.failed],['failed',1,2,1,1])
  const contact=(await native('/api/conversations/'+failed)).contact_id
  await native(base+'/contacts/'+contact+'/erase',{body:{}})
  const erased=await inspect()
  assert.equal(erased.workflow.claims[0].missing_audience,1)
  assert.ok(erased.workflow.missing_customer_records>0)
  await done(name('','restore'),write(automatic.revision))
  await app.configure({})
  await tick('fresh-timer')
  assert.equal(attempts.length,7)
  assert.deepEqual(unexpected,[])
  console.log('Manager automatic, approved and timer solves, partial workflow and erasure',batch,'intercepted requests',attempts.length,'including participant copies',copies.length)
 }finally{await app.close()}
}
