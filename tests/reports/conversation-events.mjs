import assert from 'node:assert/strict'
import {startApp} from '../journeys/kit/app.mjs'

export async function conversationEventsJourney(){
 const app=await startApp({captureQueue:true})
 try{
  const w=await app.seedWorkspace('events'),foreign=await app.seedWorkspace('other')
  const projectId=w.projectId,token=w.tokens.owner,headers={Origin:w.allowedOrigin}
  const dashboard='/api/dashboard/projects/'+projectId
  await app.ok('/api/management/projects/'+projectId+'/settings',{token,method:'PUT',body:{timezone:'America/New_York'}})
  const path=dashboard+'/reports?period=custom&start=2026-03-08&end=2026-03-09'
  const read=async()=> (await app.ok(path,{token})).conversationEvents
  const from=Date.parse('2026-03-08T05:00:00Z'),to=Date.parse('2026-03-09T04:00:00Z')
  const empty=await read()
  assert.equal(empty.coverage,'complete')
  assert.equal(empty.reopenings.events,0)
  assert.equal(empty.correctResolutions.coverage,'no_source')
  assert.equal(empty.correctResolutions.count,null)

  const visitor=await app.ok('/api/identity/widget/session',{headers,body:{widgetKey:w.widgetKey,name:'Visitor'}})
  const {id}=await app.ok('/api/conversations',{headers,token:visitor.token,body:{projectId}})
  const conversation='/api/conversations/'+id,ticket=dashboard+'/conversations/'+id+'/ticket'
  await app.ok(conversation+'/messages',{headers,token:visitor.token,body:{localId:crypto.randomUUID(),content:'Please help',expectedRevision:0}})
  const change=async status_id=>{
   const current=(await app.ok(ticket,{token})).data
   await app.ok(ticket,{token,method:'PATCH',body:{expected_version:current.ticket_version,status_id}})
  }
  // Create the cycles through native doors, then place their recorded instants
  // around the 23-hour calendar day. The ticket itself is outside the cohort.
  await app.sql('UPDATE conversations SET created_at=? WHERE id=?',from-86400000,id)
  for(const [resolved,reopened] of [[from-2,from-1],[from,from],[to-2,to-1],[to,null]]){
   if(resolved===to){
    const beforeEnd=await read()
    assert.equal(beforeEnd.reopenings.events,2,'the opening instant is included')
    assert.equal(beforeEnd.correctResolutions.unknown,2)
   }
   await change('solved')
   const resolutionId=(await app.ok(conversation+'/messages',{token:visitor.token})).resolution.id
   if(resolved===from){
    for(const value of [-1,1])await app.ok(conversation+'/widget-events',{token:visitor.token,body:{
     action:'rateResolution',data:{resolutionId,value,recovery:'recovered'},
    }})
   }
   if(reopened!==null){
    await change('open')
    await app.sql(`UPDATE ticket_history SET at=? WHERE id=(SELECT id FROM ticket_history
     WHERE conversation_id=? AND json_extract(changes_json,'$.status_category.from')='solved' ORDER BY rowid DESC LIMIT 1)`,reopened,id)
   }
   await app.sql('UPDATE conversation_resolutions SET resolved_at=?,reopened_at=? WHERE id=?',resolved,reopened,resolutionId)
  }
  // Replay the same IDs at the storage boundary. An unrelated edit and a
  // transition to Pending do not prove a return to Open.
  await app.sql('INSERT OR IGNORE INTO ticket_history SELECT * FROM ticket_history WHERE conversation_id=?',id)
  await app.sql('INSERT OR IGNORE INTO conversation_resolutions SELECT * FROM conversation_resolutions WHERE conversation_id=?',id)
  const history=(event,changes,at)=>app.sql(`INSERT INTO ticket_history(id,project_id,conversation_id,actor_type,source,at,changes_json)
   VALUES(?,?,?,'system','dashboard',?,?)`,event,projectId,id,at,changes)
  await history('edit','{}',from)
  await history('pending','{"status_category":{"from":"solved","to":"pending"}}',from)
  await history('right-edge','{"status_category":{"from":"solved","to":"open"}}',to)
  const report=await app.ok(path,{token}),events=report.conversationEvents
  assert.equal(report.volume,0)
  assert.equal(events.from,new Date(from).toISOString())
  assert.equal(events.to,new Date(to).toISOString())
  assert.equal(events.asOf,events.to)
  assert.equal(events.reopenings.coverage,'complete')
  assert.equal(events.reopenings.events,2)
  assert.equal(events.reopenings.threads,1)
  assert.equal(events.correctResolutions.count,null)
  assert.equal(events.correctResolutions.assessed,0)
  assert.equal(events.correctResolutions.unknown,2,'a rerating and explicit customer recovery do not adjudicate correctness')
  await app.configure({})
  assert.deepEqual(await read(),events,'a fresh Worker reads the same durable events')
  for(const actor of [foreign.tokens.owner,visitor.token]){
   const denied=await app.call(path,{token:actor})
   assert.equal(denied.status,403)
   assert.doesNotMatch(JSON.stringify(denied.data),/conversationEvents|reopenings|correctResolutions|volume/)
  }
  const now=Date.now(),day=86400000,date=at=>new Date(at).toISOString().slice(0,10)
  await history('future','{"status_category":{"from":"solved","to":"open"}}',now+day)
  const live=(await app.ok(dashboard+'/reports?period=custom&start='+date(now-day)+'&end='+date(now+3*day),{token})).conversationEvents
  assert.equal(live.coverage,'partial')
  assert.ok(Date.parse(live.asOf)>=now&&Date.parse(live.asOf)<=Date.now())
  assert.equal(live.reopenings.events,0,'future evidence cannot enter an unfinished window')
  await history('missing','{"status_category":{"to":"open"}}',from)
  const missing=await read()
  assert.equal(missing.reopenings.events,2)
  assert.equal(missing.reopenings.incompleteTransitions,1)
  assert.equal(missing.reopenings.coverage,'partial')
  await app.sql("UPDATE ticket_history SET at=? WHERE id='missing'",to)
  await app.sql('INSERT INTO reporting_legacy_conversations VALUES(?,?,?)',projectId,id,'synthetic-import')
  const partial=await read()
  assert.equal(partial.reopenings.coverage,'partial')
  assert.equal(partial.incompleteThreads,1)
  assert.equal(partial.reopenings.events,2)
  await history('unreadable','{',from)
  const failed=await read()
  assert.equal(failed.reopenings.coverage,'read_failed')
  assert.equal(failed.reopenings.events,null)
  assert.equal(failed.reopenings.threads,null)
  assert.equal(failed.correctResolutions.unknown,null)
  assert.equal(app.requests.length,0)
 }finally{await app.close()}
}
