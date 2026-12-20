import assert from 'node:assert/strict'
import {assistantApp,model} from './app.mjs'
import {openaiToolCall} from '../openai-stream.mjs'

const read='list_followup_dependencies'
const answer='Which file format did you select?'

async function ticket(a,v){
 const {app,p,owner}=a
 const {traces}=(await app.call(`/api/ai-support/projects/${p}/conversations/${v.conversationId}/trace`,{token:owner,status:200})).data
 const assignment=await app.first(`SELECT c.assigned_to,ca.ai_id,
  (SELECT count(*) FROM ai_handoff_receipts WHERE conversation_id=c.id) handoffs,
  (SELECT count(*) FROM followup_obligations WHERE conversation_id=c.id) obligations
  FROM conversations c LEFT JOIN conversation_ai ca ON ca.conversation_id=c.id WHERE c.id=?`,v.conversationId)
 const messages=(await v.transcript()).messages.filter(m=>m.actor_role==='ai')
 return {trace:traces.at(-1),assignment,messages}
}

export async function followupReadJourney(){
 const a=await assistantApp({bindings:{TRAINING_PRICE_CEILINGS:JSON.stringify({[model]:{inputPerMillion:5,outputPerMillion:20}})}})
 try{
  const v=await a.visitor()
  let turn=0,output
  a.ai.respond=body=>{
   if(++turn===1)return openaiToolCall(read,{})
   output=body.input.find(item=>item.type==='function_call_output')?.output
   return answer
  }
  await v.say('Can you help me export a file?')
  await a.run()
  assert.deepEqual(JSON.parse(output).dependencies,[])
  const {trace,assignment,messages}=await ticket(a,v)
  assert.deepEqual({state:trace.state,assignment,replies:messages.map(m=>m.content),tools:trace.toolTrace.calls.map(t=>[t.toolName,t.state,t.approval])},{
   state:'completed',assignment:{assigned_to:null,ai_id:'ai',handoffs:0,obligations:0},replies:[answer],tools:[[read,'completed','not-required-read-only']]
  })
  assert.equal(trace.result.messageId,messages[0].id)
  await a.run([{type:'ai.generate',id:trace.generationId,projectId:a.p}])
  assert.equal(turn,2,'job replay never calls the provider twice')
  assert.equal((await ticket(a,v)).messages.length,1)
  await linkedIssues(a)
  await authorityChanges(a)
  await companyReview(a)
  assert.ok(a.app.requests.every(request=>new URL(request.url).hostname==='api.openai.com'),'only the isolated model fixture was called')
 }finally{await a.close()}
}

// Only the model edge is scripted. Inspect the actual result supplied to the second round.
async function lookup(a,v,next=()=>answer){
 let output,input,turn=0
 a.ai.respond=body=>{
  if(++turn===1)return openaiToolCall(read,{})
  if(turn===2){
   input=body.input
   output=input.find(item=>item.type==='function_call_output')?.output
   return next()
  }
  return 'This message must stay unsent.'
 }
 await v.say('Which export details do you need?')
 await a.run()
 const result=await ticket(a,v)
 assert.equal(result.trace.toolTrace.calls[0].toolName,read)
 assert.equal(result.trace.toolTrace.calls[0].state,'completed')
 return {...result,input,dependencies:JSON.parse(output).dependencies}
}

function handedOff(result,agent){
 const {trace,messages,assignment}=result
 assert.equal(trace.result.customerMessageCommitted,false)
 assert.deepEqual(messages,[])
 assert.deepEqual(assignment,{assigned_to:agent,ai_id:null,handoffs:1,obligations:0})
 assert.deepEqual(trace.toolTrace.calls.map(t=>[t.toolName,t.state]),[[read,'completed'],['switch_agent','handoff']])
 assert.equal(trace.toolTrace.calls[1].responsibleHumanId,agent)
}

async function linkedIssues(a){
 const {app,p,owner}=a
 const note='Private export investigation marker'
 const v=await a.visitor()
 const link=async visitor=>{
  await app.call(`/api/dashboard/projects/${p}/conversations/${visitor.conversationId}/notes`,{token:owner,body:{content:note},status:201})
  await app.db.prepare("INSERT INTO escalation_links(id,project_id,conversation_id,issue_id,recovery,observation,created_at) VALUES(?,?,?,'private-issue-id','observed','internal observation',1)").bind(crypto.randomUUID(),p,visitor.conversationId).run()
 }
 await app.db.batch([
  app.db.prepare("INSERT INTO escalation_connections(id,project_id,provider,target,updated_at) VALUES('con',?,'github','example/test',1)").bind(p),
  app.db.prepare("INSERT INTO escalation_issues VALUES('private-issue-id',?,'con','github','7','EX-77','https://issues.example.test/7','secret workflow step',NULL,1,1)").bind(p),
  app.db.prepare("INSERT INTO escalation_deliveries VALUES('con','receipt','private-issue-id',1,?)").bind(Date.now())
 ])
 await link(v)
 const uncertain="I can't confirm the export is fixed. Which file format did you select?"
 for(const [stale,progress] of [[false,'recovery observed'],[true,'unconfirmed']]){
  if(stale)await app.db.prepare("UPDATE escalation_deliveries SET received_at=? WHERE issue_id='private-issue-id'").bind(Date.now()-2*86400000).run()
  const reply=stale?uncertain:answer
  const {dependencies,trace,assignment,messages,input}=await lookup(a,v,()=>reply)
  assert.equal(dependencies.length,1)
  assert.equal(dependencies[0].stale,stale)
  assert.equal(dependencies[0].progress,progress)
  assert.match(JSON.stringify(input),/Private export investigation marker/)
  assert.doesNotMatch(JSON.stringify(dependencies),/issues.example|secret workflow step|internal observation/)
  assert.equal(trace.state,'completed')
  assert.equal(messages.at(-1).content,reply)
  assert.equal(messages.at(-1).id,trace.result.messageId)
  assert.deepEqual(JSON.parse(messages.at(-1).citations_json),[])
  assert.deepEqual(assignment,{assigned_to:null,ai_id:'ai',handoffs:0,obligations:0})
  assert.doesNotMatch(JSON.stringify([trace,await v.transcript()]),/EX-77|private-issue-id|issues.example|Private export|internal observation/)
 }
 for(const copied of ['EX-77','private-issue-id','https://issues.example.test/7',note]){
  const visitor=await a.visitor()
  await link(visitor)
  handedOff(await lookup(a,visitor,()=>`Details: ${copied}`),a.workspace.users.owner)
 }
 const claim=await lookup(a,v,()=>'Your export is fixed.')
 assert.equal(claim.trace.result.customerMessageCommitted,false,'stale recovery is unconfirmed')
 assert.equal(claim.assignment.handoffs,1)
 assert.deepEqual(claim.messages.map(m=>m.content),[answer,uncertain])
 handedOff(await lookup(a,await a.visitor(),()=>"I'll follow up tomorrow."),a.workspace.users.owner)
 const other=await lookup(a,await a.visitor())
 assert.deepEqual(other.dependencies,[],'no links from another ticket')
 assert.equal(other.messages[0].content,answer)
}

async function authorityChanges(a){
 const {app,p,owner,workspace}=a
 const explicit=await lookup(a,await a.visitor(),()=>openaiToolCall('switch_agent',{agent_id:workspace.users.operator}))
 handedOff(explicit,workspace.users.operator)
 const denied=await lookup(a,await a.visitor(),()=>openaiToolCall('switch_agent',{agent_id:'unknown'}))
 assert.equal(denied.trace.toolTrace.calls.at(-1).state,'denied')
 assert.deepEqual(denied.messages,[],'a denied explicit transfer does not authorize a reply')
 const v=await a.visitor()
 const assigned=await lookup(a,v,async()=>{
  await app.call(`/api/dashboard/projects/${p}/conversations/${v.conversationId}`,{token:owner,method:'PUT',body:{agent_id:workspace.users.admin},status:200})
  return answer
 })
 assert.deepEqual(assigned.messages,[])
 assert.equal(assigned.assignment.assigned_to,workspace.users.admin)
 assert.equal(assigned.assignment.handoffs,0)
 const mode=value=>app.call(`/api/management/projects/${p}/ai`,{token:owner,method:'PUT',body:{ai_reply_mode:value},status:200})
 const lost=await lookup(a,await a.visitor(),async()=>{await mode('draft');return answer})
 assert.equal(lost.trace.state,'cancelled')
 assert.deepEqual(lost.messages,[])
 assert.equal(lost.assignment.handoffs,0)
 await mode('auto')
}

async function companyReview(a){
 const {app,p,owner}=a
 const base=`/api/ai-support/projects/${p}/procedures/exports`
 const post=async(path,body,status=200)=>(await app.call(base+path,{token:owner,body,status})).data
 const config={tools:[read],humanEscalation:'Escalate export exceptions.',reviewFollowupReads:true,maxCost:100,maxTokens:1000}
 const definition={intent:'exports',instructions:'Ask which file format was selected.',model,config}
 await post('/versions',{...definition,config:{...config,reviewFollowupReads:'false'}},400)
 await app.call(base+'/versions',{token:a.workspace.tokens.operator,body:definition,status:403})
 const version=await post('/versions',definition,201)
 a.ai.respond=()=>answer
 const run=(await app.call(`/api/training/projects/${p}/runs`,{token:owner,status:201,body:{
  request_id:crypto.randomUUID(),kind:'simulation',procedureVersionId:version.id,models:[model],variants:['prototype'],max_cost:100,max_tokens:500,
  cases:[{id:'export',family:'customer_reply',messages:[{role:'contact',content:'Help with export'}],expected:{must_include_all:['file format']}}]
 }})).data.data
 await a.run()
 const release=await post('/releases',{versionId:version.id,evaluationId:run.id,cohortLimit:2},201)
 const path='/releases/'+release.id
 const enrolled=async()=>{
  const v=await a.visitor()
  await post(path+'/cohort',{conversationId:v.conversationId})
  return v
 }
 const reviewed=await lookup(a,await enrolled())
 assert.deepEqual(reviewed.dependencies,[])
 assert.match(JSON.stringify(reviewed.input),/Escalate export exceptions/)
 assert.equal(reviewed.trace.procedure.versionId,version.id)
 handedOff(reviewed,a.workspace.users.owner)
 const stopped=await lookup(a,await enrolled(),async()=>{await post(path+'/stop',{});return answer})
 assert.equal(stopped.trace.procedure.releaseState,'stopped')
 assert.equal(stopped.trace.state,'cancelled')
 assert.equal(stopped.assignment.handoffs,0)
 assert.deepEqual(stopped.messages,[])
}
