import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {followInstallation} from '../../move-in/follow-installation.mjs'
import {startBuiltApp} from '../support-week/built-app.mjs'
import {playedMailbox} from './mailbox-history.mjs'

async function teammate({app,owner,stopped}){
 const email='rene@example.test',password=randomUUID(),sub=randomUUID(),name='Rene'
 const invitation=(await app.ok('/api/management/projects/'+owner.projectId+'/agents',{token:owner.token,body:{email}})).data
 await app.ok('/api/identity/accept-token',{body:{token:new URL(invitation.invitationUrl).searchParams.get('token'),name,password}})
 const {token,actor}=await app.ok('/api/identity/login',{body:{email,password}})
 await stopped({team:[{id:sub,email,name,role:'member',invite:1}]},2)
 return {token,id:actor.id,as:{sub,email,act:{sub:randomUUID(),name:'Rene helper',specialist:'support agent'}}}
}

async function mailbox(){
 const box=playedMailbox({sent:'[Gmail]/Sent Mail'}),pending=[]
 box.arrives({from:'Alex <alex@else.example>',subject:'Collection',text:'Can I collect on Tuesday?',at:Date.now()-3600000})
 const f=await followInstallation({startWith:startBuiltApp,bindings:{GOOGLE_MAIL_CLIENT_ID:'synthetic',GOOGLE_MAIL_CLIENT_SECRET:'synthetic'},async outbound(request){
  if(new URL(request.url).pathname.endsWith('/history')&&pending.length){
   const barrier=pending.shift()
   barrier.enter.resolve()
   await barrier.leave.promise
  }
  return box.answersRequest(request)
 }})
 const {app,owner,call}=f,token=owner.token,boxes='/api/management/projects/'+owner.projectId+'/mailboxes'
 try{
  const member=await teammate(f)
  const auth=new URL((await app.ok(boxes+'/connect',{token,body:{provider:'gmail',mode:'follow'}})).url)
  await app.call('/api/management/mailboxes/oauth/gmail/callback?state='+auth.searchParams.get('state')+'&code=synthetic',{token,status:302})
  const [connected]=(await app.ok(boxes,{token})).data
  for(let i=0;i<120;i++){
   const result=await app.ok(boxes+'/'+connected.id+'/poll',{token,body:{}})
   if(result.state==='up_to_date'||result.data?.state==='up_to_date')break
   if(i===119)throw Error('Gmail did not settle: '+JSON.stringify(Object.keys(result)))
   await delay(100)
  }
  const {conversations:[ticket]}=await call('conversations.list',{needs_reply:true})
  assert.equal(ticket.subject,'Collection')
  assert.equal(ticket.other_desk.source,'mailbox')
  const {id}=ticket,path='/api/dashboard/projects/'+owner.projectId+'/conversations/'+id
  // Pause one signed call at Gmail. Another HTTP request can now commit before it returns.
  const pause=async run=>{
   const enter=Promise.withResolvers(),leave=Promise.withResolvers()
   pending.push({enter,leave})
   const done=run()
   try{
    await Promise.race([enter.promise,done.then(result=>{throw Error('No Gmail check: '+JSON.stringify(result.refused))}),delay(5000,null,{ref:false}).then(()=>{throw Error('Gmail check timed out')})])
    return ()=>{leave.resolve();return done}
   }catch(error){leave.resolve();throw error}
  }
  return {...f,id,path,member,pause,box}
 }catch(error){await app.close();throw error}
}

// Refusal audits are expected. Native receipts, successful decisions and downstream effects are not.
async function effects(app){
 const tables=['conversation_notes','conversation_note_mentions','conversation_note_media','h2h_agent_operations',
  'notification_inbox','email_deliveries','messages','conversation_outbox','workflow_events','local_jobs']
 return {
  counts:await app.first('SELECT '+tables.map(table=>'(SELECT count(*) FROM '+table+') '+table).join(',')+`,
   (SELECT count(*) FROM audit_events WHERE action='conversation.note_created') created,
   (SELECT count(*) FROM agent_door_calls WHERE state='done' AND json_extract(outcome,'$.result.operation') IS NOT NULL) successes,
   (SELECT count(*) FROM agent_door_events WHERE event LIKE '%conversation.changed%') changes`),
  drafts:await app.sql('SELECT actor_id,draft_id,content FROM macro_drafts ORDER BY actor_id')
 }
}

function conflict(result){
 assert.equal(result.refused?.code,'revision_conflict',JSON.stringify(result.refused))
 assert.match(JSON.stringify(result.refused),/notes_revision/)
 assert.equal(result.operation,undefined)
}

export async function privateHandoff(){
 const {app,id,path,owner,member,call,pause,box}=await mailbox()
 try{
  const read=async as=>(await call('conversations.read',{id},undefined,as)).ticket
  const notes=cursor=>call('notes.read',{id,cursor})
  const slot=async as=>(await call('drafts.read',{id},undefined,as)).draft
  const human=async content=>(await app.ok(path+'/notes',{token:member.token,body:{content}})).data
  const note=(content,replaces,notes_revision)=>({id,content,replaces,notes_revision})
  const draft=({revision,last_message_id,notes_revision},content,draft_id=null)=>({id,revision,last_message_id,notes_revision,content,draft_id})
  const write=(args,as,key)=>call('conversations.'+('draft_id' in args?'draft':'note'),args,key,as)
  const other={act:{sub:randomUUID(),name:'Second job',specialist:'support agent'}}
  const original=await effects(app),network=box.asked.length
  const first=await write(note('Tuesday'))
  const before=await read(),seen=await notes()
  assert.equal(before.notes_revision,seen.notes_revision)
  assert.match(before.notes_revision,/^[a-f0-9]{64}$/)
  // Both signed requests have passed admission and reached Gmail before a teammate corrects them.
  // Neither completion order may create a receipt, a mention, an activity event or a draft.
  const corrections=[]
  for(const draftFirst of [true,false]){
   const ticket=await read(),d=await pause(()=>write(draft(ticket,'Yes on Tuesday')))
   const n=await pause(()=>write(note(`@[Rene](user:${member.id}) Tuesday confirmed`,first.note.id,ticket.notes_revision),other))
   corrections.push(await human(draftFirst?'Wednesday only':'Wednesday after noon'))
   const after=await read()
   assert.deepEqual([after.revision,after.ticket_version],[before.revision,before.ticket_version])
   assert.notEqual(after.notes_revision,ticket.notes_revision)
   const saved=await effects(app)
   for(const finish of draftFirst?[d,n]:[n,d])conflict(await finish())
   assert.deepEqual(await effects(app),saved)
  }
  conflict(await write(draft(before,'Stale on arrival')))
  conflict(await write(note('Stale on arrival',first.note.id,seen.notes_revision)))
  conflict(await write(draft({...before,notes_revision:undefined},'Missing revision')))
  conflict(await write(note('Missing revision',first.note.id)))
  assert.equal(await slot(),null)
  // A sponsor with no grant for note text can check the revision without learning the correction.
  const limited={scope:'happytohelp.conversations.read happytohelp.conversations.draft'}
  const limitedRead=await call('conversations.read',{id},undefined,limited),fresh=limitedRead.ticket
  assert.doesNotMatch(JSON.stringify(limitedRead),/Wednesday/)
  assert.equal((await call('notes.read',{id},undefined,limited)).refused.code,'insufficient_scope')
  const {notes:checked,notes_revision}=await notes()
  assert.equal(notes_revision,fresh.notes_revision)
  assert.equal(checked[0].content,'Wednesday after noon')
  const draftKey=randomUUID(),initialDraft=draft(fresh,'Wednesday after noon')
  const initial=await write(initialDraft,limited,draftKey)
  assert.equal((await slot()).usage_id,initial.draft.id)
  const replaceKey=randomUUID(),replacement=note('Wednesday after noon',first.note.id,notes_revision)
  const reconciled=await write(replacement,undefined,replaceKey)
  assert.ok(reconciled.operation)
  // A fresh revision cannot revive an already replaced note, nor transfer authorship.
  const current=await read(),theirs=await read(member.as)
  conflict(await write(note('Fork',first.note.id,current.notes_revision)))
  conflict(await write(draft(current,'Wrong sponsor'),member.as))
  assert.equal((await write(note('Not mine',reconciled.note.id,theirs.notes_revision),member.as)).refused.code,'invalid_arguments')
  assert.equal((await write(note('Human note',corrections[0].id,current.notes_revision))).refused.code,'invalid_arguments')
  const separate=await write(draft(theirs,'Rene draft'),member.as)
  assert.equal((await slot(member.as)).usage_id,separate.draft.id)
  assert.equal((await slot()).usage_id,initial.draft.id)

  // Both agents read one predecessor and one composer. Reverse which job commits first.
  let head=reconciled.note.id,version=initial.draft.id
  const history=[first.note.id],winners=[]
  for(const winner of [0,1]){
   const ticket=await read(),drafts=[],successors=[]
   for(const [index,as] of [undefined,other].entries()){
    drafts.push(await pause(()=>write(draft(ticket,'Draft '+index,version),as)))
    successors.push(await pause(()=>write(note('Job '+index,head,ticket.notes_revision),as)))
   }
   const won=await drafts[winner]()
   const drafted=await effects(app)
   conflict(await drafts[1-winner]())
   assert.deepEqual(await effects(app),drafted)
   const next=await successors[winner]()
   assert.ok(won.operation&&next.operation)
   const saved=await effects(app)
   conflict(await successors[1-winner]())
   assert.deepEqual(await effects(app),saved)
   history.push(head)
   head=next.note.id
   version=won.draft.id
   winners.push(won.operation,next.operation)
   const rows=(await notes()).notes
   assert.deepEqual(rows.filter(row=>row.content.startsWith('Job')&&!row.replaced).map(row=>row.id),[head])
  }
  // A note that commits first stales even a draft whose own slot has not changed.
  const earlier=await read(),late=await pause(()=>write(draft(earlier,'Late',version)))
  const independent=await write(note('Separate matter'))
  conflict(await late())
  const afterAgent=await human('Later correction')
  const unchanged=await effects(app)
  assert.equal(unchanged.counts.h2h_agent_operations,9)
  await app.configure({})
  assert.deepEqual(await effects(app),unchanged)
  const expected=[...corrections.map(row=>row.id),head,independent.note.id,afterAgent.id].sort()
  const replay=await write(replacement,undefined,replaceKey)
  assert.equal(replay.operation,reconciled.operation)
  assert.equal((await write(initialDraft,limited,draftKey)).operation,initial.operation)
  assert.equal((await slot()).usage_id,version)
  assert.equal((await slot(member.as)).usage_id,separate.draft.id)
  const native=async suffix=>(await app.ok(path+suffix,{token:owner.token})).data
  assert.equal((await native('/macro-draft')).content,'Draft 1')
  for(const rows of [(await notes()).notes,(await native('/buckets/'+id)).events.filter(row=>row.type==='INTERNAL_NOTE')]){
   assert.deepEqual(rows.filter(row=>!row.replaced).map(row=>row.id).sort(),expected)
   assert.deepEqual(rows.filter(row=>row.replaced).map(row=>row.id).sort(),[...history].sort())
  }
  const receipts=await app.sql('SELECT id,result_json FROM h2h_agent_operations WHERE target_id=? ORDER BY id',id)
  const replacements=receipts.map(row=>JSON.parse(row.result_json)).filter(row=>row.replaces)
  assert.equal(replacements.length,history.length)
  for(const [index,predecessor] of history.entries()){
   assert.deepEqual(replacements.find(row=>row.replaces===predecessor),{note_id:history[index+1]??head,replaces:predecessor})
  }
  const {counts}=await effects(app)
  assert.equal(counts.successes,receipts.length)
  assert.equal(counts.changes,receipts.length)
  assert.deepEqual(receipts.map(row=>row.id),[first.operation,initial.operation,reconciled.operation,separate.operation,...winners,independent.operation].sort())
  await olderNotes({app,owner,id,head,version,read,notes,note,draft,write,pause,human,slot})
  const final=await effects(app)
  for(const table of ['messages','email_deliveries','workflow_events','conversation_outbox','local_jobs','conversation_note_mentions','conversation_note_media'])assert.equal(final.counts[table],original.counts[table],table)
  assert.ok(box.asked.slice(network).every(request=>request.startsWith('GET ')))
  console.log('Signed Gmail handoff: stale draft and replacement refused in both orders, two single-successor races, two sponsor slots and exact receipt replay after restart')
 }finally{await app.close()}
}

// Seed old rows through D1 only to vary hidden history, keeping count, timestamp and newest page identical.
async function olderNotes({app,owner,id,head,version,read,notes,note,draft,write,pause,human,slot}){
 await app.db.batch([
  app.db.prepare("INSERT INTO api_notes SELECT 'old-'||key,?,'api','API',value,1 FROM json_each(?)").bind(id,JSON.stringify(Array(201).fill('Archive '.repeat(260)))),
  app.db.prepare("INSERT INTO move_in_notes(id,project_id,conversation_id,author_json,content,created_at,source_time) VALUES('legacy',?,?,'{}','Before',0,'old')").bind(owner.projectId,id)
 ])
 const restart=async cursor=>{
  const result=await notes(cursor)
  assert.equal(result.refused?.code,'queue_restart_required')
  assert.equal(result.notes_revision,undefined)
  assert.equal(result.notes,undefined)
 }
 for(const [table,key,content] of [['move_in_notes','legacy','Check ID before collection'],['api_notes','old-99','Use the side entrance']]){
  const before=await notes(),ticket=await read()
  assert.equal(before.more,true)
  assert.equal(before.notes.length,100)
  const d=await pause(()=>write(draft(ticket,'Hidden change',version)))
  const n=await pause(()=>write(note('Hidden change',head,before.notes_revision)))
  await app.db.prepare('UPDATE '+table+' SET content=? WHERE id=?').bind(content,key).run()
  await restart(before.next_cursor)
  const after=await notes()
  assert.deepEqual(after.notes,before.notes)
  assert.notEqual(after.notes_revision,before.notes_revision)
  const saved=await effects(app)
  conflict(await n())
  conflict(await d())
  assert.deepEqual(await effects(app),saved)
 }
 // Three signed pages including a Worker restart. A caller must reach the
 // imported instruction at the very end under the ticket's original revision.
 const pass=async(reboot=false)=>{
  const ticket=await read(),first=await notes()
  if(reboot)await app.configure({})
  const middle=await notes(first.next_cursor),last=await notes(middle.next_cursor)
  for(const page of [first,middle,last])assert.equal(page.notes_revision,ticket.notes_revision)
  assert.deepEqual([first.more,middle.more,last.more,last.next_cursor],[true,true,false,null])
  const rows=[...first.notes,...middle.notes,...last.notes]
  assert.equal(new Set(rows.map(n=>n.origin+'/'+n.id)).size,rows.length)
  assert.equal(rows.filter(n=>n.origin==='api').length,201)
  assert.equal(rows.find(n=>n.id==='old-99').content,'Use the side entrance')
  assert.deepEqual(rows.at(-1),{id:'legacy',origin:'move_in',content:'Check ID before collection',created_at:0,author:null})
  return {ticket,first}
 }
 // Only the name on a sponsored note changes during the provider check.
 // The draft and the replacement must compare attribution inside their INSERTs.
 const prior=await read(),seen=await notes()
 const edit=await pause(()=>write(draft(prior,'Before attribution change',version)))
 const replace=await pause(()=>write(note('Before attribution change',head,seen.notes_revision)))
 await app.sql("UPDATE h2h_agent_operations SET agent_name='Revised attribution' WHERE json_extract(result_json,'$.note_id')=?",head)
 const unchanged=await effects(app)
 conflict(await edit())
 conflict(await replace())
 await restart(seen.next_cursor)
 assert.deepEqual(await effects(app),unchanged)

 const {ticket,first}=await pass(true)
 assert.match(first.notes.find(n=>n.id===head).author,/^Revised attribution for /)
 const partial=await notes()
 assert.deepEqual(partial,first)
 const staleDraft=draft(ticket,'Earlier advice',version),staleNote=note('Earlier advice',head,ticket.notes_revision)
 const d=await pause(()=>write(staleDraft)),n=await pause(()=>write(staleNote))
 const correction=await human('Collection postponed to Friday')
 const saved=await effects(app)
 conflict(await d())
 conflict(await n())
 await restart(partial.next_cursor)
 conflict(await write(staleDraft))
 conflict(await write(staleNote))
 assert.deepEqual(await effects(app),saved)
 const fresh=await pass()
 assert.equal(fresh.first.notes[0].id,correction.id)
 assert.equal(fresh.first.notes[0].content,'Collection postponed to Friday')
 assert.notEqual(fresh.ticket.notes_revision,ticket.notes_revision)
 assert.equal(fresh.ticket.revision,ticket.revision)
 const args=draft(fresh.ticket,'Collect Friday at the side entrance. Please bring ID.',version),key=randomUUID()
 const result=await write(args,undefined,key)
 assert.ok(result.operation)
 assert.equal((await slot()).usage_id,result.draft.id)
 assert.equal((await write(args,undefined,key)).operation,result.operation)
 const final=await effects(app)
 for(const field of ['h2h_agent_operations','successes','changes'])assert.equal(final.counts[field],saved.counts[field]+1)
 assert.equal(final.counts.conversation_notes,saved.counts.conversation_notes)
 console.log('Three signed note pages across restart, correction above cursor, stale writes refused and one reconciled draft receipt')
}
