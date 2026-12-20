import assert from 'node:assert/strict'
import {assistantApp,model,packet} from './app.mjs'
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
  await exportCase(a)
  const link=await linkedIssues(a)
  const linked=await a.visitor()
  await link(linked)
  const dependency=await followupCase(a,{visitor:linked})
  const changed=await dependency.run([{dependencyId:'private-issue-id'}])
  assert.equal(changed.output.requiresHumanAcceptance,true)
  assert.equal(changed.assignment.handoffs,1)
  assert.deepEqual(changed.messages,[])
  assert.deepEqual(await dependency.history(),dependency.before)
  await authorityChanges(a)
  await companyReview(a,link)
  assert.ok(a.app.requests.every(request=>new URL(request.url).hostname==='api.openai.com'),'only the isolated model fixture was called')
 }finally{await a.close()}
}

async function exportCase(a){
 const {app,p,owner}=a,v=await a.visitor()
 const base=`/api/dashboard/projects/${p}`
 const triage=async enabled=>{
  const path=base+'/triage-settings'
  const {data}=await app.ok(path,{token:owner})
  await app.ok(path,{token:owner,method:'PUT',body:{...data,enabled}})
 }
 await triage(true)
 const question='Does the screen say “We will send your export” or show a download button?'
 const first=await lookup(a,v,()=>question,'How do I download my export?')
 const {data}=await app.ok(base+`/conversations/${v.conversationId}/triage`,{token:owner})
 assert.equal(data.values.intent,'how_to')
 await triage(false)
 assert.deepEqual(first.dependencies,[])
 assert.equal(first.assignment.handoffs,0,'asking about a label is not a promise')
 assert.equal(first.messages[0].content,question)
 assert.ok(packet(first).capabilities.retrieval.includes(read))
 const reply=`The “We will send your export” label is separate from the download button. I can't promise we'll send a copy. Use the download button for this file.`
 const next=await lookup(a,v,()=>reply,'I see both “We will send your export” and a download button. Can you send me a copy too?')
 assert.deepEqual(next.messages.map(m=>m.content),[question,reply])
 assert.deepEqual(next.assignment,{assigned_to:null,ai_id:'ai',handoffs:0,obligations:0})
 const quote='Please check the export again in 18 months.'
 const dueAt=Date.now()+548*86400000
 const proposal=await lookup(a,v,({message})=>openaiToolCall('propose_followup',{
  messageId:message.id,quote,ownerId:'human',dueAt,stopCondition:'Customer confirms the new export.',dependencyId:null
 }),quote)
 const {obligations}=await app.ok(`/api/ai-support/projects/${p}/conversations/${v.conversationId}/obligations`,{token:owner})
 assert.deepEqual(obligations.map(o=>[o.state,o.quote,o.due_at,o.accepted_by]),[['proposed',quote,dueAt,null]])
 assert.equal(proposal.assignment.handoffs,1)
 assert.deepEqual(proposal.messages,next.messages)
}

// Only the model edge is scripted. Inspect the actual result supplied to the second round.
async function lookup(a,v,next=()=>answer,request='Which export details do you need?'){
 let output,input,offered,turn=0
 a.ai.respond=body=>{
  if(body.text?.format?.name==='ticket_triage'){
   const prediction=value=>({value,confidence:.96,quote:'How do I download'})
   return {intent:prediction('how_to'),sentiment:prediction('neutral'),language:prediction('en')}
  }
  if(++turn===1){
   offered=body.tools.map(tool=>tool.name)
   return openaiToolCall(read,{})
  }
  if(turn===2){
   input=body.input
   output=input.find(item=>item.type==='function_call_output')?.output
   return next(admitted)
  }
  return 'This message must stay unsent.'
 }
 const admitted=await v.say(request)
 await a.run()
 const result=await ticket(a,v)
 assert.equal(result.trace.toolTrace.calls[0].toolName,read)
 assert.equal(result.trace.toolTrace.calls[0].state,'completed')
 return {...result,input,offered,dependencies:JSON.parse(output).dependencies}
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
 handedOff(await lookup(a,await a.visitor(),()=>'Our promise is “We will send the file tomorrow.”'),a.workspace.users.owner)
 const other=await lookup(a,await a.visitor())
 assert.deepEqual(other.dependencies,[],'no links from another ticket')
 assert.equal(other.messages[0].content,answer)
 const fixedWidth=await a.visitor()
 await link(fixedWidth)
 const description='The format is fixed-width text. Which editor are you using?'
 const result=await lookup(a,fixedWidth,()=>description)
 assert.equal(result.dependencies[0].progress,'unconfirmed')
 assert.equal(result.messages[0].content,description)
 handedOff(await lookup(a,await a.visitor(),()=>"I can't promise we'll fix it, but I promise we'll send an update."),a.workspace.users.owner)
 const mixed='The “We will send your export” label is only a status.'
 handedOff(await lookup(a,await a.visitor(),()=>mixed+' Good news, your export is fixed.'),a.workspace.users.owner)
 handedOff(await lookup(a,await a.visitor(),()=>mixed+" I'll personally follow up tomorrow.",'I see “We will send your export”.'),a.workspace.users.owner)
 return link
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

async function companyReview(a,link){
 const {app,p,owner}=a
 const base=`/api/ai-support/projects/${p}/procedures/exports`
 const post=async(path,body,status=200)=>(await app.call(base+path,{token:owner,body,status})).data
 const config={tools:[read],humanEscalation:'Escalate export exceptions.',reviewFollowupReads:true,maxCost:100,maxTokens:1000}
 const definition={intent:'exports',instructions:'Ask which file format was selected.',model,config}
 await post('/versions',{...definition,config:{...config,reviewFollowupReads:'false'}},400)
 await app.call(base+'/versions',{token:a.workspace.tokens.operator,body:definition,status:403})
 const evaluate=async tools=>{
  const version=await post('/versions',{...definition,config:{...config,tools}},201)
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
  return {version,path,enrolled}
 }
 const {version,path,enrolled}=await evaluate([read])
 const reviewed=await lookup(a,await enrolled())
 assert.deepEqual(reviewed.dependencies,[])
 assert.deepEqual(reviewed.offered.sort(),[read,'switch_agent'])
 const {capabilities}=packet(reviewed)
 assert.deepEqual(capabilities.retrieval,[read])
 assert.equal(capabilities.reviewFollowupReads,true)
 assert.match(JSON.stringify(reviewed.input),/Escalate export exceptions/)
 assert.equal(reviewed.trace.procedure.versionId,version.id)
 handedOff(reviewed,a.workspace.users.owner)
 const visitor=await enrolled()
 await link(visitor)
 const stopped=await lookup(a,visitor,async()=>{await post(path+'/stop',{});return answer})
 assert.deepEqual(stopped.dependencies.map(d=>Object.keys(d).sort()),[['progress','readbackAt','stale']])
 assert.doesNotMatch(JSON.stringify(stopped.input),/EX-77|private-issue-id|issues.example/)
 assert.equal(stopped.trace.procedure.releaseState,'stopped')
 assert.equal(stopped.trace.state,'cancelled')
 assert.equal(stopped.assignment.handoffs,0)
 assert.deepEqual(stopped.messages,[])

 const both=await evaluate([read,'propose_followup'])
 const duplicate=await followupCase(a,{visitor:await both.enrolled()})
 const elected=await duplicate.run([read,{}])
 assert.equal(elected.output.requiresHumanAcceptance,false)
 assert.equal(elected.assignment.handoffs,1,'the lookup still needs company-elected review')
 assert.deepEqual(elected.messages,[])
 const revoked=await followupCase(a,{visitor:await both.enrolled()})
 const cancelled=await revoked.run([{}],async()=>{
  await post(both.path+'/revoke-tool',{tool:'propose_followup'})
  return answer
 })
 assert.equal(cancelled.trace.state,'cancelled')
 assert.equal(cancelled.assignment.handoffs,0)
 assert.deepEqual(cancelled.messages,[])
}

async function followupCase(a,{pending=false,visitor}={}){
 const v=visitor??await a.visitor()
 const {app,p,owner,workspace}=a
 const quote='Please follow up tomorrow.'
 const {message}=await v.say('📁 '+quote+' Please check next week too. Which export details do you need?')
 const base=`/api/ai-support/projects/${p}/conversations/${v.conversationId}/obligations`
 const history=async()=>(await app.ok(base,{token:owner})).obligations
 const terms={messageId:message.id,quote,ownerId:'human',dueAt:Date.now()+86400000,stopCondition:'Export received',dependencyId:null}
 const {id}=await app.ok(base,{token:owner,body:terms})
 const accept=(version,dueAt)=>app.ok(base+'/'+id+'/accept',{token:workspace.tokens.admin,body:{version,ownerId:workspace.users.owner,dueAt}})
 if(!pending)await accept(1,terms.dueAt)
 const before=await history()
 const run=async(calls,reply=()=>answer)=>{
  let turn=0,output
  a.ai.respond=body=>{
   if(turn<calls.length){
    const change=calls[turn++]
    return change===read?openaiToolCall(read,{}):openaiToolCall('propose_followup',{...terms,...change},'proposal-'+turn)
   }
   output=body.input.filter(item=>item.type==='function_call_output').at(-1)?.output
   return reply()
  }
  await a.run()
  return {...await ticket(a,v),output:JSON.parse(output)}
 }
 return {v,id,terms,accept,history,before,run}
}

export async function followupDuplicateJourney(){
 const a=await assistantApp(),{app,p,owner,workspace}=a
 try{
  const {v,id,before,history,run}=await followupCase(a)
  assert.equal(before[0].changes[0].accepted_by,workspace.users.admin)
  const {trace,assignment,messages,output}=await run([{}])
  assert.deepEqual(output,{id,state:'open',duplicate:true,requiresHumanAcceptance:false})
  assert.deepEqual(assignment,{assigned_to:null,ai_id:'ai',handoffs:0,obligations:1})
  assert.equal(trace.state,'completed')
  assert.deepEqual(trace.toolTrace.calls.map(t=>[t.toolName,t.approval,t.state,t.businessActionExecuted]),
   [['propose_followup','not-required-read-only','completed',false]])
  assert.deepEqual(messages.map(m=>m.content),[answer])
  assert.equal(trace.result.messageId,messages[0].id)
  assert.deepEqual(await app.first('SELECT kind,source_kind,source_id FROM message_authorship WHERE message_id=?',messages[0].id),
   {kind:'ai',source_kind:'generation',source_id:trace.generationId})
  const calls=a.providerCalls()
  await a.run([{type:'ai.generate',id:trace.generationId,projectId:p}])
  assert.equal(a.providerCalls(),calls)
  assert.deepEqual((await ticket(a,v)).messages,messages)
  assert.deepEqual(await history(),before)
  assert.equal((await app.first("SELECT count(*) n FROM notification_inbox WHERE conversation_id=? AND kind='assignment'",v.conversationId)).n,0)

  for(const [pending,change] of [[true,{}],[false,{ownerId:workspace.users.operator}],
   [false,{dueAt:Date.now()+2*86400000}],[false,{stopCondition:'Download started'}]]){
   const held=await followupCase(a,{pending})
   const result=await held.run([change])
   assert.equal(result.output.requiresHumanAcceptance,true)
   assert.equal(result.assignment.handoffs,1)
   assert.deepEqual(result.messages,[])
   assert.deepEqual(await held.history(),held.before)
  }
  const mixed=await followupCase(a)
  const held=await mixed.run([{quote:'Please check next week too.'},{}])
  assert.equal(held.output.requiresHumanAcceptance,false)
  assert.deepEqual(held.trace.toolTrace.calls.map(t=>t.approval),['human-review-required','not-required-read-only','assignment-only'])
  assert.deepEqual(held.messages,[])
  assert.equal(held.assignment.handoffs,1)
  assert.deepEqual((await mixed.history()).map(o=>o.state).sort(),['open','proposed'])

  const failed=await followupCase(a)
  const retry=await failed.run([{quote:'An invented quotation'},{}])
  assert.equal(retry.output.requiresHumanAcceptance,false)
  assert.equal(retry.assignment.handoffs,1)
  assert.deepEqual(retry.messages,[])
  assert.deepEqual(await failed.history(),failed.before)

  for(const reply of ["I'll send you an update.",'Your export is fixed.']){
   const current=await followupCase(a)
   const unsupported=await current.run([{}],()=>reply)
   assert.deepEqual(unsupported.messages,[])
   assert.equal(unsupported.assignment.handoffs,1)
  }
  const changed=await followupCase(a)
  const outdated=await changed.run([{}],async()=>{await changed.accept(2,changed.terms.dueAt+3600000);return answer})
  assert.deepEqual(outdated.messages,[])
  assert.equal(outdated.assignment.handoffs,1)
  const automatic=await followupCase(a)
  const lost=await automatic.run([{}],async()=>{
   await app.ok(`/api/management/projects/${p}/ai`,{token:owner,method:'PUT',body:{ai_reply_mode:'draft'}})
   return answer
  })
  assert.equal(lost.trace.state,'cancelled')
  assert.deepEqual(lost.messages,[])
  assert.equal(lost.assignment.handoffs,0)
  assert.ok(app.requests.every(request=>new URL(request.url).hostname==='api.openai.com'))
 }finally{await a.close()}
}
