import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {opened,reply} from './turn-fixture.mjs'

// outage and lost response retry only the original event, across Worker restart
export async function retryDelivery(fixture){
 const {app,mail,answers,wire,ledger,state,messages}=fixture
 const first=await mail({}),id=first.conversationId
 answers.push('outage','lost')
 await app.scheduled()
 const failed=await state(first.message.id)
 assert.equal(failed.state,'unknown')
 assert.equal(ledger.size,0)
 await app.configure({})
 const later=()=>app.scheduled({'x-test-clock':'advance'},{after:61000})
 await later()
 assert.equal(ledger.size,1)
 assert.equal((await state(first.message.id)).state,'unknown')
 const second=await mail({conversationId:id})
 await app.configure({})
 await app.scheduled({'x-test-clock':'advance'},{after:200000})
 const [a,b]=(await messages(id)).map(m=>m.customer_turn)
 assert.equal(a.attempts,3)
 assert.equal(a.state,'duplicate')
 assert.equal(b.state,'recorded')
 assert.equal(ledger.size,2)
 assert.ok(ledger.get(failed.event_key)===opened)
 assert.ok(ledger.get((await state(second.message.id)).event_key)===reply)
 assert.equal(wire.filter(w=>w.event.idempotency_key===failed.event_key&&w.event.type===opened).length,3)
 await later()
 assert.equal(wire.length,4)
}

// paused, conflict and revoked receipts are distinct and never replayed
export async function relayRefusals(fixture){
 const {app,answers,mail,wire,state}=fixture
 for(const outcome of ['conflict','paused','revoked']){
  await app.configure({RER_VERSION:{id:randomUUID()}})
  answers.push(outcome)
  const {message}=await mail({})
  const sibling=outcome==='conflict'?null:await mail({})
  await app.scheduled()
  const row=await state(message.id)
  assert.equal(row.state,outcome)
  assert.equal(row.next_at,null)
  if(sibling){
   assert.equal((await state(sibling.message.id)).next_at,null)
   assert.equal((await state((await mail({})).message.id)).state,'excluded')
  }
 }
 await app.configure({})
 await app.scheduled({'x-test-clock':'advance'},{after:3600000})
 assert.equal(wire.length,3)
 assert.equal(new Set(wire.map(w=>w.event.idempotency_key)).size,3)
}

// measurement checks both admission and dispatch, including Stop, demo, revoked configuration and unpaired projects
export async function controls(fixture){
 const {app,mail,state,config,wire,p,setPaused,detach,visitor,submit}=fixture
 const excluded=async()=>{
  const {message}=await mail({})
  const row=await state(message.id)
  assert.equal(row.state,'excluded')
  assert.equal(row.event_key,null)
 }
 const pin=JSON.parse(config.H2H_TURN_REPORTING)
 for(const change of [{H2H_TURN_REPORTING:undefined},{H2H_TURN_REPORTING:'{}'},
  ...[{allow:false},{until:1},{business:randomUUID()},{installation:randomUUID()},{project:randomUUID()}].map(values=>({H2H_TURN_REPORTING:JSON.stringify({...pin,...values})})),
  {RER_MAILBOX_ID:randomUUID(),MAIL_RELAY_URL:pin.issuer+'/api/managed-mail/happytohelp/v1/send'}]){
  await app.configure({...config,...change})
  await excluded()
 }
 await app.configure({...config,RER_MAILBOX_ID:undefined})
 const local=await visitor()
 const input={localId:randomUUID(),expectedRevision:0,content:'Private question'}
 const refused=await app.ok('/api/conversations/'+local.id+'/messages',{headers:{'Sec-GPC':'1'},token:local.token,body:input})
 assert.equal((await submit(local,input)).duplicate,true)
 assert.equal((await state(refused.message.id)).state,'excluded')
 const rebound=await mail({})
 await app.configure({RER_VERSION:{id:randomUUID()}})
 await app.scheduled()
 assert.equal((await state(rebound.message.id)).state,'revoked')
 const rotated=await mail({})
 await app.configure({MAIL_API_KEY:'a'.repeat(43)})
 await excluded()
 await app.scheduled()
 assert.equal((await state(rotated.message.id)).state,'revoked')
 await app.configure(config)
 const {message}=await mail({})
 await app.configure({MAIL_API_KEY:undefined})
 await excluded()
 await app.scheduled()
 assert.equal((await state(message.id)).state,'revoked')
 await app.configure({...config,MAIL_RELAY_URL:'https://another.example.test/api/managed-mail/send'})
 await excluded()
 await app.configure({...config,MAIL_PROVIDER:'none',MAIL_MODE:'rer'})
 await excluded()
 await app.configure(config)
 const pending=await mail({})
 await setPaused(true)
 await excluded()
 await setPaused(false)
 assert.equal((await state(pending.message.id)).state,'revoked')
 const v=await visitor()
 const ct=await app.first('SELECT contact_id FROM conversations WHERE id=?',v.id)
 await app.db.prepare("UPDATE contacts SET metadata_json=json_set(metadata_json,'$.is_demo',1) WHERE id=? AND project_id=?").bind(ct.contact_id,p).run()
 const demo=await submit(v,{localId:randomUUID(),expectedRevision:0,content:'Demo turn'})
 assert.equal((await state(demo.message.id)).state,'excluded')
 const other=await app.seedWorkspace('other')
 const otherVisitor=await app.ok('/api/identity/widget/session',{headers:{Origin:other.allowedOrigin},body:{widgetKey:other.widgetKey}})
 const otherTicket=await app.ok('/api/conversations',{token:otherVisitor.token,body:{projectId:other.projectId}})
 const foreign=await submit({id:otherTicket.id,token:otherVisitor.token},{localId:randomUUID(),expectedRevision:0,content:'Another workspace'})
 assert.equal((await state(foreign.message.id)).state,'excluded')
 await app.scheduled()
 assert.equal(wire.length,0)
 const prior=await mail({})
 await app.db.prepare("UPDATE agent_door_state SET envelope=json_set(envelope,'$.exp',unixepoch()-1) WHERE id=1").run()
 await excluded()
 await app.scheduled()
 assert.equal((await state(prior.message.id)).state,'revoked')
 await setPaused(false)
 const beforeStop=await mail({})
 assert.equal((await state(beforeStop.message.id)).state,'pending')
 await detach()
 await app.configure({})
 await excluded()
 await app.scheduled()
 assert.equal((await state(beforeStop.message.id)).state,'revoked')
 assert.equal(wire.length,0)
}
