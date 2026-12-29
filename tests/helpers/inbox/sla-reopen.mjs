import assert from 'node:assert/strict'
import {startApp} from '../../journeys/kit/app.mjs'

export async function slaReopenJourney(){
 const origin=Date.now()+60000,at=m=>origin+m*60000
 const app=await startApp({captureQueue:true,bindings:{H2H_LOCAL:'true',H2H_WORKFLOW_NOW:String(origin),APP_ORIGIN:'https://app.example'}})
 try{
  const {projectId,allowedOrigin,widgetKey,tokens}=await app.seedWorkspace('parcel')
  const desk=async(path,body,method)=>(await app.ok('/api/dashboard/projects/'+projectId+path,{token:tokens.owner,body,method})).data
  const calendar=await desk('/workflow-calendars',{name:'UTC',timezone:'UTC',weekly:Array.from({length:7},(_,day)=>({day,start:'00:00',end:'24:00'}))})
  await desk('/sla-policies',{name:'Parcel',calendar_id:calendar.id,first_response_minutes:30,next_response_minutes:15,unattended_minutes:20,resolution_minutes:120,approaching_minutes:5})
  const tickets=[]
  for(const staff of [true,false]){
   const visitor=await app.ok('/api/identity/widget/session',{headers:{Origin:allowedOrigin},body:{widgetKey,name:'Sam'}})
   const {id}=await app.ok('/api/conversations',{token:visitor.token,body:{projectId}})
   const path='/conversations/'+id
   const send=async(content,operator=false)=>{
    const token=operator?tokens.operator:visitor.token
    const head=await app.ok('/api'+path+'/messages',{token})
    const result=await app.ok('/api'+path+'/messages',{token,body:{content,localId:crypto.randomUUID(),expectedRevision:head.revision,expectedLastMessageId:head.lastMessageId,...(operator?{authoring:{kind:'human'},expectedConversationId:id}:{})}})
    assert.equal(result.accepted,true)
   }
   await send('Please check the delivery.')
   tickets.push({staff,send,sla:()=>desk(path+'/sla'),solve:async()=>desk(path+'/ticket',{expected_version:(await desk(path+'/ticket')).ticket_version,status_id:'solved'},'PATCH')})
  }
  const move=m=>app.configure({H2H_WORKFLOW_NOW:String(at(m))})
  await move(8)
  for(const t of tickets)await t.solve()
  // Solved ends the wait of both, and answers neither. The report counts neither as met.
  const report=async()=>(await app.ok(`/api/dashboard/projects/${projectId}/reports/team?period=custom&start=${day(-1)}&end=${day(1)}`,{token:tokens.owner})).sla.first_response
  const day=n=>new Date(origin+n*86400000).toISOString().slice(0,10)
  for(const t of tickets)assert.deepEqual((await t.sla()).clocks.filter(c=>c.metric==='first_response').map(c=>[c.completed_at,c.answered,c.outcome]),[[at(8),false,'ended_without_answer']])
  const closed=await report();assert.deepEqual([closed.met,closed.breached,closed.ended_without_answer,closed.rate],[0,0,2,null])
  await move(10)
  for(const t of tickets)await t.send(t.staff?'It arrives tomorrow.':'When will it arrive?',t.staff)
  const [reply,request]=tickets
  const opened=await reply.sla()
  assert.deepEqual(opened.clocks.filter(c=>!c.completed_at).map(c=>c.metric),['resolution'])
  assert.equal(opened.clocks.find(c=>c.metric==='next_response').completed_at,at(10))
  await move(30)
  for(const t of tickets)await t.send('Is the address correct?')
  const waits=async t=>(await t.sla()).clocks.filter(c=>!c.completed_at&&c.metric!=='resolution').map(c=>[c.metric,c.due_at,c.breached])
  assert.deepEqual(await waits(reply),[['next_response',at(45),false],['unattended',at(50),false]])
  assert.deepEqual(await waits(request),[['next_response',at(25),true],['unattended',at(30),true]])
  await move(32)
  for(const t of tickets){await t.send('Yes, the address matches.',true);await t.solve()}
  assert.deepEqual((await reply.sla()).alerts,[])
  assert.ok((await request.sla()).clocks.some(c=>c.metric==='next_response'&&c.completed_at===at(32)&&c.breached))
  const answered=(await reply.sla()).clocks.filter(c=>c.metric==='next_response'&&c.completed_at===at(32));assert.deepEqual(answered.map(c=>[c.answered,c.outcome]),[[true,'met']])
  // A customer asks again on a second ticket. Merged into the answered one, the question keeps its own deadline there.
  await move(40)
  const visitor=await app.ok('/api/identity/widget/session',{headers:{Origin:allowedOrigin},body:{widgetKey,name:'Mia'}})
  const start=async()=>{
   const {id}=await app.ok('/api/conversations',{token:visitor.token,body:{projectId}}),path='/conversations/'+id
   return {id,sla:()=>desk(path+'/sla'),version:async()=>(await desk(path+'/ticket')).ticket_version,desk:(tail,body)=>desk(path+tail,body),send:async(content,operator=false)=>{
    const token=operator?tokens.operator:visitor.token,head=await app.ok('/api'+path+'/messages',{token})
    await app.ok('/api'+path+'/messages',{token,body:{content,localId:crypto.randomUUID(),expectedRevision:head.revision,expectedLastMessageId:head.lastMessageId,...(operator?{authoring:{kind:'human'},expectedConversationId:id}:{})}})
   }}
  }
  const kept=await start();await kept.send('Is it here?');await kept.send('Yes, it is.',true)
  await move(42);const second=await start();await second.send('Can you hold it?')
  await move(44)
  const merge=async()=>kept.desk('/merge',{source_id:second.id,source_version:await second.version(),target_version:await kept.version()})
  const response=async t=>(await t.sla()).clocks.filter(c=>c.metric==='next_response').map(c=>[c.started_at,c.due_at,c.outcome])
  // The clock on this desk is set by the test, message times are not: compare with the question's own clock.
  const [asked]=(await second.sla()).clocks.filter(c=>c.metric==='first_response'),merged=await merge(),[carried]=await response(kept)
  assert.equal(carried[0],asked.started_at);assert.equal(carried[1],asked.started_at+15*60000);assert.equal(carried[2],'pending')
  await kept.desk(`/merges/${merged.id}/undo`,{});assert.deepEqual(await response(kept),[])
  await merge();await move(50);await kept.send('Yes, until tomorrow.',true)
  assert.deepEqual((await response(kept)).map(c=>c[2]),['met'])
  assert.equal(app.requests.length,0)
 }finally{await app.close()}
}
