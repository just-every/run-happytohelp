import assert from 'node:assert/strict'
import {followInstallation} from './follow-installation.mjs'
import {correctedFile} from './corrected-file.mjs'

const A=correctedFile(false),B=correctedFile(true)
const content=rows=>rows.map(row=>row.content)
const localNote='Local work after recovery'
const api=(f,path,options)=>f.app.ok('/api/dashboard/projects/'+f.owner.projectId+path,{token:f.owner.token,...options})
const exported=f=>api(f,'/reports?format=transcripts.json')

/** Read each surface independently. Neither a plan nor an excerpt proves the
 * current conversation, and the agent export omits untouched imported history. */
async function check(f,version,{later=false}={}){
 const owner=await exported(f)
 assert.equal(owner.scope,'all_workspace_conversations')
 assert.equal(owner.conversations.length,version?2:0)
 const result={}
 for(const number of ['7312','73120012']){
  const inbox=(await api(f,'/conversations?q=%23'+number)).data
  const agent=(await f.call('conversations.list',{source_ticket_id:'#'+number})).conversations
  assert.equal(inbox.length,version?1:0,'Inbox #'+number)
  assert.equal(agent.length,inbox.length,'agent #'+number)
  if(!version)continue
  const {id}=inbox[0],detail=(await api(f,'/conversations/'+id)).data
  assert.equal(detail.imported.source_id,number)
  assert.equal(detail.imported.vendor,'zendesk')
  assert.equal(agent[0].id,id)
  result[number]=id
  const messages=number==='73120012'?['Elm']:['Please advise',version==='recovered'?'Cedar':'Pine',...version==='original'?[]:['Ready for collection']]
  const notes=number==='73120012'?['Control team only']:version==='original'?[]:['Check inventory privately',...later?[localNote]:[]]
  const buckets=(await api(f,`/conversations/${id}/buckets`)).data
  assert.deepEqual(content(buckets.flatMap(b=>b.messages)),messages)
  assert.deepEqual(content(buckets.flatMap(b=>b.events).filter(e=>e.type==='INTERNAL_NOTE')).sort(),notes)
  const read=await f.call('conversations.read',{id}),privateRead=await f.call('notes.read',{id})
  assert.deepEqual(content(read.messages),messages)
  assert.equal(agent[0].note_count,notes.length)
  assert.deepEqual(content(privateRead.notes).sort(),notes)
  const row=owner.conversations.find(c=>c.id===id)
  assert.deepEqual(content(row.messages),messages)
  assert.deepEqual(content(row.privateNotes).sort(),notes)
  for(const n of row.privateNotes)assert.equal(n.source,n.content===localNote?'native':'imported')
  for(const note of notes)assert.ok(!JSON.stringify(read.messages).includes(note))
 }
 const taken=await f.call('conversations.export')
 assert.deepEqual(taken.conversations.map(t=>t.id),later?[result['7312']]:[])
 return {ids:result,owner}
}

function ownerActions({app,owner,asOwner}){
 const root='/api/move-in/projects/'+owner.projectId+'/imports'
 const get=id=>asOwner('/imports/'+id)
 const upload=(bytes,filename,status)=>app.call(root+'?vendor=zendesk',{token:owner.token,raw:true,headers:{'X-Import-Filename':filename,'Content-Type':'application/octet-stream'},body:bytes,status}).then(r=>r.data)
 const ready=async run=>{
  await app.drainJobs()
  const view=await get(run.id)
  assert.equal(view.state,'ready',view.error)
  return view
 }
 const act=async(run,step)=>{
  const started=await asOwner(`/imports/${run.id}/${step}`,{body:{fingerprint:run.plan.fingerprint}})
  await app.drainJobs()
  return get(started.id)
 }
 return {root,get,upload,ready,act}
}

export async function correctedOwnerJourney(){
 const f=await followInstallation(),{app,owner,asOwner}=f
 const {root,get,upload,ready,act}=ownerActions(f)
 // A and B came from the same export tool, with the same filename.
 const filename='tickets.ndjson'
 try{
  const a=await act(await ready((await upload(A,filename,201)).data),'apply')
  assert.equal(a.state,'completed')
  assert.deepEqual(a.undoScope,{changes:4,conversations:2})
  const saved=await check(f,'original')
  const b=await ready((await upload(B,filename,201)).data)
  assert.notEqual(a.id,b.id)
  assert.deepEqual(b.plan.decisions.filter(d=>d.rejection).map(d=>[d.sourceId,d.rejection]),[['7312','source_changed_conflict']])
  assert.deepEqual(b.ticketCheck.tickets.map(t=>t.importId),[a.id,a.id])
  const completed=await act(b,'apply')
  assert.equal(completed.state,'completed')
  assert.deepEqual(completed.undoScope,{changes:0,conversations:0})
  const stillHeld=await act(completed,'review-again')
  assert.equal(stillHeld.state,'ready')
  assert.equal(stillHeld.plan.decisions.find(d=>d.sourceId==='7312').rejection,'source_changed_conflict')
  await asOwner(`/imports/${stillHeld.id}/discard`,{body:{}})
  await check(f,'original')
  const undone=await act(a,'undo')
  assert.equal(undone.state,'undone')
  assert.equal(undone.report.removed,4)
  const repeated=await upload(B,filename,200)
  assert.deepEqual([repeated.data.id,repeated.alreadyImported,repeated.writes],[b.id,false,0])
  assert.deepEqual(repeated.data.ticketCheck.tickets.map(t=>[t.sourceId,t.conversationId]),[['7312',null],['73120012',null]])
  assert.equal(await app.drainJobs(),0)
  await app.configure({})
  await check(f,null)
  const fresh=await act(await get(b.id),'review-again')
  assert.equal(fresh.state,'ready',fresh.error)
  assert.equal(fresh.reviewNumber,2)
  assert.notEqual(fresh.id,b.id)
  assert.notEqual(fresh.plan.fingerprint,b.plan.fingerprint)
  assert.equal(fresh.plan.counts.rejected,0)
  assert.deepEqual(fresh.plan.decisions.filter(d=>d.kind==='ticket').map(d=>[d.sourceId,d.targets[0].transcript.comments,d.targets[0].transcript.notes]),[['7312',3,1],['73120012',1,1]])
  assert.equal((await get(b.id)).latestReviewId,fresh.id)
  await app.call(`${root}/${fresh.id}/apply`,{token:owner.token,body:{fingerprint:b.plan.fingerprint},status:409})
  await app.call(`${root}/${b.id}/review-again`,{token:owner.token,body:{fingerprint:b.plan.fingerprint},status:409})
  assert.equal((await upload(B,filename,200)).data.id,fresh.id)
  await check(f,null)
  const restored=await act(fresh,'apply')
  assert.equal(restored.state,'completed',restored.error)
  assert.equal(restored.undoScope.conversations,2)
  await app.configure({})
  const now=await check(f,'recovered')
  assert.deepEqual(now.ids,saved.ids)
  assert.deepEqual(content(saved.owner.conversations.find(c=>c.id===now.ids['7312']).messages),['Please advise','Pine'],'a saved download is unchanged')
  assert.equal((await get(b.id)).ticketCheck.transcriptChecked,false,'reused IDs alone never prove a transcript')
  const same=await upload(B,'renamed.ndjson',200)
  assert.deepEqual([same.data.id,same.alreadyImported,same.writes],[fresh.id,true,0])
  await api(f,`/conversations/${now.ids['7312']}/notes`,{body:{content:localNote}})
  await check(f,'recovered',{later:true})
  assert.equal((await upload(B,filename,200)).writes,0)
  const afterEdit=await act(restored,'review-again')
  assert.equal(afterEdit.reviewNumber,3)
  const disputed=afterEdit.plan.decisions.find(d=>d.kind==='ticket'&&d.sourceId==='7312')
  assert.equal(disputed.rejection,'native_target_conflict')
  assert.ok(disputed.omissions.some(o=>o.reason==='previously_imported_source_retained_native_edit'))
  const retained=await act(afterEdit,'apply')
  assert.equal(retained.state,'completed')
  assert.deepEqual(retained.undoScope,{changes:0,conversations:0})
  const reopened=await upload(B,filename,200)
  assert.deepEqual([reopened.data.id,reopened.alreadyImported,reopened.writes],[retained.id,false,0])
  await check(f,'recovered',{later:true})
  const stopped=await act(restored,'undo')
  assert.equal(stopped.error,'NATIVE_EDIT_CONFLICT')
  assert.equal(stopped.report.removed,0)
  assert.deepEqual(stopped.ticketCheck.tickets.map(t=>t.conversationId),[now.ids['7312'],now.ids['73120012']])
  assert.ok(stopped.report.undoConflicts.total>0)
  await app.configure({})
  assert.equal((await get(fresh.id)).error,'NATIVE_EDIT_CONFLICT')
  await check(f,'recovered',{later:true})
  assert.equal(f.left().length,0)
 }finally{await app.close()}
}

export async function correctedAgentJourney(){
 for(const ownerFirst of [false,true])await agentCorrection(ownerFirst)
}

async function agentCorrection(ownerFirst){
 const f=await followInstallation()
 const {upload,ready,act}=ownerActions(f)
 try{
  const original=ownerFirst?await act(await ready((await upload(A,'A.ndjson',201)).data),'apply'):(await f.upload(A)).job
  assert.equal(original.state,'completed')
  await check(f,'original')
  const {plan,job}=await f.upload(B)
  assert.equal(job.state,'completed')
  assert.deepEqual(plan.tickets.list,[{sourceId:'7312',replies:1,notes:1,refusedComments:[{sourceId:'81002',reason:'source_changed_conflict'}]}])
  assert.deepEqual(plan.rejected.map(d=>d.sourceId),['81002'])
  const status=await f.call('import.status',{vendor:'zendesk',planId:plan.planId})
  assert.equal(status.arrived.records,status.arrived.same)
  if(ownerFirst)assert.equal(status.arrived.same,4)
  assert.equal(status.arrived.public_messages,1)
  assert.equal(status.arrived.private_notes,1)
  assert.ok(status.reviewWarning)
  assert.equal(status.reviewWarning,plan.reviewWarning)
  assert.doesNotMatch(JSON.stringify([plan,status]),/Pine|Cedar|Check inventory privately|Control team only/)
  await check(f,'agent')
  await f.app.configure({})
  const repeated=await f.upload(B)
  assert.equal(repeated.plan.planId,plan.planId)
  assert.deepEqual(repeated.plan.tickets,plan.tickets)
  assert.equal(repeated.plan.reviewWarning,plan.reviewWarning)
  await check(f,'agent')
  if(ownerFirst){
   const stopped=await act(original,'undo')
   assert.equal(stopped.error,'NATIVE_EDIT_CONFLICT')
   assert.equal(stopped.report.removed,0)
   await check(f,'agent')
  }
  assert.equal(f.left().length,0)
 }finally{await f.app.close()}
}
