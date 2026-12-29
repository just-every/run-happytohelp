import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {shop} from './ask-owner.mjs'

// Lose the first dispatch after committing the approved change, then resume on a
// cold worker. A new contact preference or participant must stop the whole notice.
export async function changeNoticeJourney(t){
 const {app,owner,call,context,write,view,f}=await shop(t)
 const {native}=f,project=owner.projectId,base='/api/dashboard/projects/'+project
 const text='Your order is ready for collection at the counter.'
 const notices=()=>app.requests.filter(r=>r.url==='https://api.resend.com/emails').map(r=>JSON.parse(r.body)).filter(m=>m.text.includes(text))
 const {rule}=await native(base+'/workflow-rules',{body:{kind:'event',name:'Ready for collection',event_kind:'changed',
  conditions:{all:[{field:'priority',op:'eq',value:'urgent'}]},actions:[{type:'notify',kind:'customer_update',message:text}]}})
 await native(base+'/workflow-rules/'+rule.id+'/publish',{body:{}})
 const update='happytohelp.conversations.update'
 const ask=async name=>{
  const id=await write(name),path=base+'/conversations/'+id+'/participants'
  if(name==='same')await native(path,{body:{email:'second@example.test'}})
  const ticket=await native('/api/conversations/'+id)
  const args={id,version:ticket.ticket_version,priority:'urgent',idempotency_key:randomUUID()}
  const {approval}=await call(update,args)
  assert.ok(approval)
  const {revision,summary_sha256,yes,summary}=await view(approval)
  assert.deepEqual(summary.recipients,[name+'@example.test',...name==='same'?['second@example.test']:[]])
  return {args,approval,ticket,body:{revision,summary_sha256,yes}}
 }
 const headers={Origin:app.origin,Cookie:'h2h_session='+owner.token}
 const stale=await ask('first')
 await native(base+'/conversations/'+stale.args.id+'/participants',{body:{email:'new@example.test'}})
 const refused=await app.ok('/agents/api/approvals/'+stale.approval+'/approve',{body:stale.body,headers})
 assert.equal(refused.approval.state,'refused')
 // A stale first yes must not leave standing permission for another change.
 const next=await ask('later')
 await app.ok('/agents/api/approvals/'+next.approval+'/reject',{body:next.body,headers})
 await f.advanceRevision({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'autonomous'},
  {id:'tickets',class:'standard',do:'approval',approver:['person:'+context.person.sub],wait:'PT1H'}]})
 const held=[]
 for(const name of ['changed','copied','same']){
  const {args,approval,ticket,body}=await ask(name)
  const id=args.id,path=base+'/conversations/'+id+'/participants'
  const decision=await app.ok('/agents/api/approvals/'+approval+'/approve',{body,headers:{...headers,
   'x-test-fault':'db-once','x-test-statement':'UPDATE workflow_runs SET lease_token=.+attempts=attempts'}})
  assert.equal(decision.approval.state,'executed')
  held.push({args,approval,name})
  if(name==='changed')await native('/api/management/projects/'+project+'/contacts/'+ticket.contact_id,{method:'PUT',body:{provided_email:'elsewhere@example.test'}})
  if(name==='copied')await native(path,{body:{email:'extra@example.test'}})
 }
 assert.equal(notices().length,0)
 await app.configure({})
 await app.scheduled()
 for(const {args,approval,name} of held){
  await call(update,args)
  assert.equal((await view(approval)).state,'executed')
  const {runs}=await native(base+'/workflow-runs?conversation_id='+args.id)
  assert.deepEqual(runs.map(r=>r.state),[name==='same'?'complete':'cancelled'])
 }
 await app.scheduled()
 assert.deepEqual(notices().flatMap(mail=>[...mail.to,...mail.cc??[],...mail.bcc??[]]).sort(),['same@example.test','second@example.test'])
}
