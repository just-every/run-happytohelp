import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {validateSchema} from '../../../src/vendor/agent-base/modules/agent-door/json-schema.ts'
import {door} from '../notify/automatic.mjs'
import {errorCode} from './effect-workflow-assertions.mjs'

const read='happytohelp.notes.read',write='happytohelp.conversations.note',transcript='happytohelp.conversations.read',list='happytohelp.conversations.list'
const ids=page=>page.notes.map(note=>note.id)

export async function notePagesJourney(start){
 const f=await sponsorBindingFixture({start,fresh:true}),{app,owner,ticket:{id}}=f
 try{
  await f.connect();await f.adopt()
  const {call,done,rpc}=await door(f,[read])
  const page=async args=>done(read,{id,...args},await f.bearer([read]))
  const count=async()=>(await done(list,{},await f.bearer([list]))).conversations.find(row=>row.id===id).note_count
  const leave=async(content,replaces)=>(await done(write,{id,content,replaces,idempotency_key:randomUUID()},await f.bearer([write]))).note.id
  const old=await leave('Hold until inspection A'),active=await leave('Hold until inspection B')
  await f.native('/api/dashboard/projects/'+owner.projectId+'/conversations/'+id+'/notes',{body:{content:'Hold until inspection C'}})
  const release=await leave('Inspection A complete',old)
  const short=await page(),human=short.notes.find(n=>n.content==='Hold until inspection C')
  const {name}=await app.first('SELECT name FROM users WHERE id=?',owner.userId)
  const agent='Agent door conformance for '+name
  assert.equal(short.more,false)
  assert.deepEqual(short.notes.map(n=>[n.id,n.author,!!n.replaced]),[[release,agent,false],[human.id,name,false],[active,agent,false],[old,agent,true]])

  // 101 notes share one millisecond. The API and imported notes straddle the boundary.
  const at=Date.now()+1
  await app.sql(`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<99)
   INSERT INTO conversation_notes(id,conversation_id,user_id,content,created_at)
   SELECT printf('check-%02d',i),?,?,'Check '||i,? FROM seq`,id,owner.userId,at)
  await app.sql("INSERT INTO api_notes VALUES('desk',?,?,'Desk','Private API note',?)",id,owner.userId,at)
  await app.sql(`INSERT INTO move_in_notes(id,project_id,conversation_id,author_json,content,created_at,source_time)
   VALUES('import',?,?,'{"name":"Pat"}','Private imported note',?,?)`,owner.projectId,id,at,new Date(at).toISOString())
  await app.configure({})
  assert.equal(await count(),105)
  const first=await page(),cursor=first.next_cursor
  assert.deepEqual(ids(first),[...Array.from({length:99},(_,i)=>'check-'+String(i+1).padStart(2,'0')),'desk'])
  assert.equal(first.more,true)
  assert.equal(first.notes.at(-1).author,'Desk')
  assert.equal(typeof cursor,'string','105 persisted notes, newest 100 returned, more true but no next_cursor for the inspection holds')
  const tool=(await rpc('tools/list')).data.result.tools.find(t=>t.name===read)
  assert.ok(tool.inputSchema.properties.cursor)
  assert.equal(short.next_cursor,null)
  await app.configure({})
  const tail=await page({cursor})
  for(const result of [short,first,tail])assert.ok(validateSchema(tool.outputSchema,result))
  assert.deepEqual([tail.more,tail.next_cursor,tail.notes.length],[false,null,5])
  assert.deepEqual([tail.notes[0].origin,tail.notes[0].author,tail.notes[0].content],['move_in','Pat','Private imported note'])
  assert.deepEqual(tail.notes.slice(1),short.notes)
  assert.equal(new Set([...ids(first),...ids(tail)]).size,105)
  assert.deepEqual(await page({cursor}),tail)
  const refused=async(args,code,token)=>{
   const response=await call(read,{id,cursor,...args},token)
   assert.equal(response.data.result?.structuredContent,undefined)
   assert.equal(errorCode(response),code)
  }
  const restart='queue_restart_required'
  await refused({cursor:cursor.slice(0,-1)+(cursor.endsWith('0')?'1':'0')},restart)
  await refused({cursor:'not-a-page'},restart)
  for(const cursor of ['',null,'x'.repeat(2049)])await refused({cursor},'invalid_arguments')
  await refused({id:(await f.intake('Other ticket')).id},restart)
  await refused({},restart,await f.bearer([read,transcript]))
  await refused({},restart,await f.bearer([read],{client_id:'other-client'}))
  await refused({},restart,await f.bearer([read],{act:{sub:randomUUID(),name:'Another manager',specialist:f.context.surface.specialist}}))
  await refused({},'insufficient_scope',await f.bearer([transcript]))
  assert.doesNotMatch(JSON.stringify(await done(transcript,{id},await f.bearer([transcript]))),/inspection|Private imported|Private API/i)

  // A late import sorts just after the API note with the same time and id.
  await app.sql(`INSERT INTO move_in_notes(id,project_id,conversation_id,author_json,content,created_at,source_time)
   VALUES('desk',?,?,'{"name":"Eve"}','Backfill',?,?)`,owner.projectId,id,at,new Date(at).toISOString())
  const backfill=await page({cursor})
  assert.deepEqual([first.notes.at(-1).origin,backfill.notes[0].origin,backfill.notes[0].id],['api','move_in','desk'])
  assert.deepEqual([backfill.notes[0].author,backfill.notes[0].content],['Eve','Backfill'])
  assert.deepEqual(backfill.notes.slice(1),tail.notes)
  // A newer replacement changes an older row. The new note is found on a fresh pass.
  const latest=await leave('Inspection B complete',active),continued=await page({cursor})
  assert.deepEqual(ids(continued),ids(backfill))
  assert.equal(continued.notes.find(n=>n.id===active).replaced,true)
  assert.equal(await count(),107)
  const head=await page(),end=await page({cursor:head.next_cursor})
  assert.deepEqual([head.notes[0].id,head.notes.length,end.notes.length,end.more,end.next_cursor],[latest,100,7,false,null])
  assert.deepEqual([...head.notes,...end.notes].slice(1),[...first.notes,...continued.notes])
  // The same signed reader now has a native role with only notes, then
  // loses note permission and ticket visibility independently.
  const role=(await f.native('/api/management/projects/'+owner.projectId+'/roles',{body:{name:'Inspections',base:'operator',permissions:['conversations.notes']}})).data.id
  await app.sql("UPDATE memberships SET role='operator' WHERE project_id=? AND user_id=?",owner.projectId,owner.userId)
  await app.sql('INSERT INTO member_roles VALUES(?,?,?,?)',owner.projectId,owner.userId,role,at)
  assert.deepEqual(await page({cursor}),continued)
  await app.sql("UPDATE project_roles SET permissions_json='[]' WHERE id=?",role)
  await refused({},'not_found')
  await app.sql(`UPDATE project_roles SET permissions_json='["conversations.notes"]',ticket_scope_json='{"groupIds":[],"includeUngrouped":false}' WHERE id=?`,role)
  await refused({},'not_found')
  await app.sql("UPDATE project_roles SET ticket_scope_json=NULL WHERE id=?",role)
  assert.deepEqual(await page({cursor}),continued)
  await app.sql("UPDATE contacts SET metadata_json=json_set(metadata_json,'$.is_erasing',1) WHERE id=(SELECT contact_id FROM conversations WHERE id=?)",id)
  await refused({},'subject_erasure_in_progress')
  await app.sql("UPDATE contacts SET metadata_json=json_set(metadata_json,'$.is_erasing',0,'$.is_erased',1) WHERE id=(SELECT contact_id FROM conversations WHERE id=?)",id)
  await refused({},'not_found')
  assert.equal(app.requests.length,0)
 }finally{await app.close()}
}
