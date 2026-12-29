import {queueHistory} from './queue-history.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'

const list='happytohelp.conversations.list',read='happytohelp.conversations.read'
const version='2026-07-28',subject='Same synthetic issue',at=Date.UTC(2026,10,1)
const ids=prefix=>Array.from({length:101},(_,i)=>prefix+String(i+1).padStart(3,'0'))
const sequence='WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<101) '
const restart='queue_restart_required'

export async function waitingQueueJourney(){
 const f=await sponsorBindingFixture({withTicket:false}),{app,owner,native,bearer}=f
 try{
  await f.connect()
  await f.adopt()
  const p=owner.projectId,P='/api/management/projects/'+p
  const contact=async name=>(await native(P+'/contacts',{body:{name}})).data.id
  const requester=await contact('Synthetic requester'),author=await contact('Separate inbound author')
  const rpc=async(method,params={},token,headers)=>app.call('/mcp',{token:token??await bearer([list,read],{consent:randomUUID()}),
   headers:{'Mcp-Method':method,...(params.name?{'Mcp-Name':params.name}:{}),Accept:'application/json, text/event-stream','MCP-Protocol-Version':version,...headers},
   body:{jsonrpc:'2.0',id:randomUUID(),method,params:{...params,_meta:{'io.modelcontextprotocol/protocolVersion':version}}}})
  const call=(name,args,token,headers)=>rpc('tools/call',{name,arguments:args},token,headers)
  const ok=async(name,args,token)=>{
   const {status,data}=await call(name,args,token)
   assert.equal(status,200)
   assert.ok(data.result?.structuredContent,JSON.stringify(data.error??data.result?._meta?.['com.runeditrun/error']))
   return data.result.structuredContent
  }
  const refused=async(name,args,code,token)=>{
   const {data}=await call(name,args,token)
   assert.equal(data.result?.structuredContent,undefined)
   assert.equal(data.result?._meta?.['com.runeditrun/error']?.code??data.error?.data?.code,code)
  }
  const tools=(await rpc('tools/list')).data.result.tools
  const discover=name=>tools.find(tool=>tool.name===name)
  assert.ok(discover(list).inputSchema.properties.cursor)
  assert.ok(discover(list).outputSchema.properties.next_cursor)
  assert.ok(discover(read).inputSchema.properties.needs_reply_message_id)
  const insert=async(prefix,time,answered=false)=>{
   await app.db.batch([
    app.db.prepare(sequence+`INSERT INTO conversations(id,project_id,contact_id,subject,status_id,status_category,revision,last_message_id,created_at,updated_at)
     SELECT printf('%s%03d',?,i),?,CASE WHEN ?='T' AND i=1 THEN ? ELSE ? END,?,'open','open',?,printf('%s%03d-%s',?,i,?),?,? FROM seq`)
     .bind(prefix,p,prefix,author,requester,subject,answered?2:1,prefix,answered?'answer':'question',time,time),
    app.db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
     SELECT id||'-question',project_id,id,id||'-question',contact_id,'contact','Synthetic inbound '||id,1,created_at FROM conversations WHERE project_id=? AND id GLOB ?`)
     .bind(p,prefix+'[0-9][0-9][0-9]'),
    ...(answered?[app.db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
     SELECT last_message_id,project_id,id,last_message_id,?,'owner','Later public answer',2,updated_at FROM conversations WHERE project_id=? AND id GLOB ?`)
     .bind(owner.userId,p,prefix+'[0-9][0-9][0-9]')]:[]),
   ])
  }
  const waiting={q:'sYnThEtIc IsSuE',needs_reply:true}
  const page=args=>ok(list,args)
  const scan=async args=>{
   const found=[]
   let cursor
   do{
    const result=await page({...args,...(cursor?{cursor}:{})})
    found.push(...result.conversations.map(row=>row.id))
    assert.equal(new Set(found).size,found.length)
    cursor=result.next_cursor
    if(cursor!==null)assert.ok(cursor&&result.conversations.length===(args.limit??100))
   }while(cursor!==null)
   return found
  }
  const effects=async()=>Promise.all(['conversation_reads','macro_drafts','notification_inbox','operator_notifications','email_deliveries','conversation_notes','contacts'].map(table=>app.sql('SELECT * FROM '+table+' ORDER BY rowid')))
  await insert('T',at)
  const before=await effects()
  const first=await page(waiting),cursor=first.next_cursor
  assert.deepEqual(first,await page(waiting))
  assert.deepEqual(first.conversations.map(r=>r.id),ids('T').slice(0,100))
  assert.equal(first.conversations[0].waiting_since,at)
  assert.equal(first.conversations[0].needs_reply_message_revision,1)
  assert.ok(cursor)
  assert.deepEqual(await scan(waiting),ids('T'))
  assert.deepEqual(await scan({needs_reply:true}),ids('T'))
  assert.deepEqual(await scan({}),ids('T'))
  assert.deepEqual(await effects(),before)
  for(const args of [{...waiting,q:'Same',cursor},{q:waiting.q,cursor},{...waiting,cursor,limit:50},{...waiting,cursor:cursor+'x'}])await refused(list,args,restart)
  for(const token of [await bearer([list]),await bearer([list,read],{act:{sub:randomUUID(),name:'Other manager'}}),await bearer([list,read],{client_id:'another-client'})])
   await refused(list,{...waiting,cursor},restart,token)
  await refused(list,{...waiting,cursor:cursor.replace('.100.','.999999999999900.')},restart)
  const bound=()=>f.boundBearer([list],randomUUID())
  const start=await ok(list,waiting,await bound())
  const more={...waiting,cursor:start.next_cursor}
  const end=await ok(list,more,await bound())
  assert.deepEqual(end.conversations.map(r=>r.id),['T101'])
  assert.equal(end.next_cursor,null)
  await insert('A',at+1000,true)
  assert.deepEqual(await scan(waiting),ids('T'))
  assert.deepEqual(await scan({q:waiting.q}),[...ids('A'),...ids('T')])
  assert.deepEqual((await page({...waiting,cursor})).conversations.map(r=>r.id),['T101'])
  await insert('W',at+2000)
  await refused(list,{...waiting,cursor},restart)
  assert.deepEqual(await scan(waiting),[...ids('W'),...ids('T')])
  assert.deepEqual(await scan({needs_reply:true,limit:2,q:'missing'}),[])
  const tie=await page(waiting)
  const patch=async(id,changes)=>native('/api/dashboard/projects/'+p+'/conversations/'+id+'/ticket',{method:'PATCH',
   body:{expected_version:(await app.first('SELECT ticket_version FROM conversations WHERE id=?',id)).ticket_version,...changes}})
  await patch('T101',{priority:'urgent'})
  await refused(list,{...waiting,cursor:tie.next_cursor},restart)
  const reordered=['T101',...ids('W'),...ids('T').slice(0,-1)]
  assert.deepEqual(await scan(waiting),reordered)
  assert.deepEqual(await scan({...waiting,limit:50}),reordered)
  await patch('T101',{subject:'Different issue'})
  assert.deepEqual(await scan(waiting),reordered.slice(1))
  assert.deepEqual(await scan({q:'Different',needs_reply:true,limit:1}),['T101'])
  const id='T001',message=id+'-question',exact={id,needs_reply_message_id:message,q:waiting.q}
  assert.equal((await ok(read,exact)).ticket.requester_id,author)
  await app.db.batch([
   app.db.prepare("INSERT INTO workspace_tags(id,project_id,name,normalized_name) VALUES('shipping',?,'Shipping','shipping')").bind(p),
   app.db.prepare("INSERT INTO conversation_tags(project_id,conversation_id,tag_id) VALUES(?,?,'shipping')").bind(p,id),
   app.db.prepare('UPDATE messages SET content=? WHERE id=?').bind('Original issue 321-54-6789 password="synthetic-private-text"',message),
   app.db.prepare(`WITH RECURSIVE seq(i) AS (VALUES(2) UNION ALL SELECT i+1 FROM seq WHERE i<1001)
    INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
    SELECT 'notice-'||i,?,?,'notice-'||i,'system','system','System notice',i,?+i FROM seq`).bind(p,id,at),
   app.db.prepare("UPDATE conversations SET revision=1001,last_message_id='notice-1001' WHERE id=?").bind(id),
  ])
  await patch(id,{assigned_to:owner.userId,priority:'high',requester_id:requester})
  const effectsBeforeRead=await effects(),network=app.requests.length
  await app.takeJobs()
  const row=(await page(waiting)).conversations.find(r=>r.id===id)
  assert.equal(row.needs_reply_message_id,message)
  assert.equal(row.waiting_since,at)
  assert.equal(row.revision,1001)
  assert.equal(row.assigned_to,owner.userId)
  assert.equal(row.requester_id,requester)
  assert.equal(row.priority,'high')
  assert.ok(!JSON.stringify(row).includes('Original issue'))
  const transcript=await ok(read,{id})
  assert.equal(transcript.messages.length,1000)
  assert.ok(transcript.messages.every(m=>m.actor_role==='system'))
  const result=await call(read,exact)
  assert.deepEqual(result.data.result._meta['com.runeditrun/decision'].classes.map(c=>c.class).sort(),['sensitive','standard'])
  const turn=result.data.result.structuredContent
  assert.match(turn.ticket.original_requester.ref,/^[a-f0-9]{32}$/)
  assert.deepEqual(turn.ticket.original_requester,transcript.ticket.original_requester)
  assert.deepEqual(turn.messages,[{author:{kind:'contact',ref:turn.ticket.original_requester.ref},customer_turn:{origin:'unknown'},id:message,revision:1,actor_id:author,actor_role:'contact',created_at:at,created_at_iso:new Date(at).toISOString(),content:'Original issue 321-54-6789 password="[REDACTED]"'}])
  assert.deepEqual(turn.ticket.tag_names,['Shipping'])
  assert.equal(turn.ticket.assigned_to,owner.userId)
  assert.equal(turn.ticket.requester_id,requester)
  assert.doesNotMatch(JSON.stringify(turn),/synthetic-private-text|System notice|recipient|billing|@/)
  for(const args of [{...exact,q:'Different'},{...exact,id:'T002'},{...exact,needs_reply_message_id:'notice-1001'},
   {id:'A001',needs_reply_message_id:'A001-question'},{id:'A001',needs_reply_message_id:'A001-answer'}])await refused(read,args,'not_found')
  await refused(read,exact,'insufficient_scope',await bearer([list]))
  assert.deepEqual(await effects(),effectsBeforeRead)
  assert.deepEqual(await app.takeJobs(),[])
  assert.equal(app.requests.length,network)
  await app.db.prepare('UPDATE messages SET content=? WHERE id=?').bind('Edited question',message).run()
  assert.equal((await ok(read,exact)).messages[0].content,'Edited question')
  const beforeErase=await page(waiting)
  await native(P+'/contacts/'+author+'/erase',{body:{}})
  await refused(list,{...waiting,cursor:beforeErase.next_cursor},restart)
  await refused(read,exact,'not_found')
  assert.ok(!(await scan(waiting)).includes(id))
  // An automatic inbound is transparent. A later answer ends the wait.
  const next={id:'T002',needs_reply_message_id:'T002-question'}
  const addTurn=async(role,actor,revision)=>{
   const key='turn-'+revision
   await app.db.batch([
    app.db.prepare('INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
     .bind(key,p,next.id,key,actor,role,'Later message '+revision,revision,at+revision),
    app.db.prepare('UPDATE conversations SET revision=?,last_message_id=? WHERE id=?').bind(revision,key,next.id),
   ])
  }
  await addTurn('contact',requester,2)
  await app.db.prepare("INSERT INTO inbound_emails(id,project_id,conversation_id,intent_hash,state,created_at,automatic,message_id,local_id) VALUES('auto',?,?,'fixture','complete',?,1,'turn-2','turn-2')").bind(p,next.id,at+2).run()
  assert.equal((await ok(read,next)).messages[0].id,next.needs_reply_message_id)
  await refused(read,{...next,needs_reply_message_id:'turn-2'},'not_found')
  await addTurn('owner',owner.userId,3)
  await refused(read,next,'not_found')
  assert.ok(!(await scan(waiting)).includes(next.id))
  const last=await page(waiting)
  assert.ok(last.next_cursor)
  await f.revokeConsent(f.context.consent)
  for(const [tool,args] of [[list,{...waiting,cursor:last.next_cursor}],[read,{id:'T003',needs_reply_message_id:'T003-question'}]]){
   const denied=await call(tool,args,await bearer([list,read]))
   assert.ok(denied.status===401||denied.status===403||denied.data.result?.isError)
   assert.equal(denied.data.result?.structuredContent,undefined)
  }
  await busyQueue(app.db,owner,requester,call)
  await queueHistory(f,{page,ok,refused,call,list,read,requester,at})
  await mergedQuestions(f,requester,page)
  console.log('Signed queue passed: 101 tied, 101 newer answered, 101 newer waiting, restart and rescan, exact turn behind 1000 notices, reassignment, erasure and revocation')
 }finally{await app.close()}
}

// A merge answers nobody: the question of the merged ticket waits on the surviving one until a public reply there.
async function mergedQuestions({app,owner,native},requester,page){
 const p=owner.projectId,q='Merged collection',desk=`/api/dashboard/projects/${p}/conversations/`
 const turn=(id,n,role,time)=>app.db.batch([
  app.db.prepare('INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(`${id}-${n}`,p,id,`${id}-${n}`,role==='contact'?requester:owner.userId,role,'Synthetic turn',n,time),
  app.db.prepare('UPDATE conversations SET revision=?,last_message_id=?,updated_at=? WHERE id=?').bind(n,`${id}-${n}`,time,id)])
 const ticket=async(id,time,...roles)=>{
  await app.db.prepare("INSERT INTO conversations(id,project_id,contact_id,subject,status_id,status_category,created_at,updated_at) VALUES(?,?,?,?,'open','open',?,?)").bind(id,p,requester,q,time,time).run()
  for(const [index,role] of roles.entries())await turn(id,index+1,role,time+index*1000)
 }
 const version=async id=>(await native(desk+id+'/ticket')).data.ticket_version,rows=async()=>(await page({q,needs_reply:true,oldest_first:true})).conversations
 const merge=async(source,target)=>(await native(desk+target+'/merge',{body:{source_id:source,source_version:await version(source),target_version:await version(target)}})).data
 await ticket('merged-a',at,'contact','owner');await ticket('merged-b',at+600_000,'contact','contact')
 for(const last of [false,true]){
  const merged=await merge('merged-b','merged-a'),[row,...more]=await rows()
  assert.deepEqual([row.id,more.length,row.needs_reply_message_id,row.reply_state,row.continuous_wait_since],['merged-a',0,null,'unanswered',at+600_000])
  assert.deepEqual([row.merged_waiting.ticket_id,row.merged_waiting.message_id,row.merged_waiting.reply_here_reaches],['merged-b','merged-b-1',true])
  if(last)break
  await native(`${desk}merged-a/merges/${merged.id}/undo`,{body:{}})
  assert.deepEqual((await rows()).map(row=>[row.id,row.merged_waiting]),[['merged-b',undefined]],'Undo gives the question back to its own ticket')
 }
 await turn('merged-a',3,'owner',Date.now());assert.deepEqual(await rows(),[],'a public reply on the surviving ticket ends the wait')
 await ticket('merged-c',at,'contact','owner');await merge('merged-c','merged-a');assert.deepEqual(await rows(),[],'two answered tickets leave nobody waiting')
}

// Latest questions arrive in the opposite order from the waits. Count the
// whole signed call, including the recheck of every ticket already returned.
async function busyQueue(db,{projectId:project,userId},requester,call){
 const q='Collection reminders'
 await db.batch([
  db.prepare(`WITH RECURSIVE tickets(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM tickets WHERE i<203)
   INSERT INTO conversations(id,project_id,contact_id,subject,status_id,status_category,revision,last_message_id,created_at,updated_at)
   SELECT 'reminder-'||i,?,?,?,'open','open',16,'reminder-'||i||'-16',?+i*1000,?-i*1000 FROM tickets`)
   .bind(project,requester,q,at,at+500000),
  db.prepare(`WITH RECURSIVE turns(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM turns WHERE n<16)
   INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
   SELECT id||'-'||n,project_id,id,id||'-'||n,contact_id,'contact','Reminder '||n,n,
    CASE WHEN n=16 THEN updated_at ELSE created_at+n-1 END FROM conversations CROSS JOIN turns WHERE project_id=? AND subject=?`)
   .bind(project,q),
  db.prepare(`INSERT INTO api_notes(id,conversation_id,user_id,name,content,created_at)
   SELECT 'check-'||id,id,?,'Staff','Private collection check',updated_at FROM conversations
   WHERE project_id=? AND subject=? AND created_at%2000=0`).bind(userId,project,q),
 ])
 let cursor,seen=0
 const reads=[]
 for(const size of [100,100,3]){
  const {data,headers}=await call(list,{q,needs_reply:true,oldest_first:true,cursor},undefined,{'x-test-meter-d1':'1'})
  const result=data.result.structuredContent
  assert.equal(result.conversations.length,size)
  assert.doesNotMatch(JSON.stringify(result),/Private collection check/)
  for(const row of result.conversations){
   const id='reminder-'+(++seen)
   assert.deepEqual([row.id,row.continuous_wait_since,row.needs_reply_message_id],[id,at+seen*1000,id+'-16'])
   assert.equal(row.note_count,seen%2===0?1:0)
  }
  cursor=result.next_cursor
  reads.push(Number(headers.get('x-test-d1-rows-read')))
 }
 assert.equal(cursor,null)
 assert.ok(reads.every(n=>n>0&&n<35_000),`D1 rows per oldest-first page: ${reads}`)
}
