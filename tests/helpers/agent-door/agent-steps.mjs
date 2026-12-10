import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {accessToken} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

// A manager closes a conversation and sets the workspace's public details through
// the door. Both are internal writes: no message, job or outbound request results.
export async function agentStepsJourney({app,call,rpc,context,owner,memberCall,create}){
 const status='happytohelp.conversations.status',update='happytohelp.settings.update'
 const tools=(await rpc('tools/list')).data.result.tools
 for(const name of [status,update]){const tool=tools.find(t=>t.name===name);assert.ok(tool,name);assert.equal(tool._meta['com.runeditrun/scope'],name);assert.equal(tool.annotations.readOnlyHint,false)}
 await app.takeJobs();const networkAt=app.requests.length,messagesBefore=await app.sql('SELECT id FROM messages ORDER BY id')
 const state=id=>app.first('SELECT status_id,status_category,resolved_at FROM conversations WHERE id=?',id)

 const {ticket}=await create('status')
 const read=async()=>(await call('happytohelp.conversations.read',{id:ticket.id})).result.ticket
 const first=await read()
 const refusedStatus=await call(status,{id:ticket.id,version:first.ticket_version,status_id:'no-such-status',idempotency_key:randomUUID()})
 assert.equal(refusedStatus.code,'invalid_arguments');assert.equal((await state(ticket.id)).status_id,first.status_id)
 const solved=await call(status,{id:ticket.id,version:first.ticket_version,status_id:'solved',idempotency_key:randomUUID()})
 assert.equal(solved.outcome,'done',JSON.stringify(solved));assert.equal((await state(ticket.id)).status_category,'solved');assert.ok((await state(ticket.id)).resolved_at)
 assert.equal((await call(status,{id:ticket.id,version:first.ticket_version,status_id:'open',idempotency_key:randomUUID()})).code,'revision_conflict','a stale version is refused')
 const reopened=await call(status,{id:ticket.id,version:solved.result.ticket.ticket_version,status_id:'open',idempotency_key:randomUUID()})
 assert.equal(reopened.outcome,'done',JSON.stringify(reopened));assert.equal((await state(ticket.id)).status_category,'open')
 const readOnly=await accessToken(context,{scope:'happytohelp.conversations.read happytohelp.settings.read'})
 const denied=await rpc('tools/call',{name:status,arguments:{id:ticket.id,version:reopened.result.ticket.ticket_version,status_id:'closed',idempotency_key:randomUUID()}},readOnly)
 assert.equal(denied.status,403);assert.equal(denied.data.error.data.code,'insufficient_scope');assert.equal((await state(ticket.id)).status_category,'open','a read-only caller closes nothing')
 const closed=await call(status,{id:ticket.id,version:reopened.result.ticket.ticket_version,status_id:'closed',idempotency_key:randomUUID()})
 assert.equal(closed.outcome,'done',JSON.stringify(closed));assert.equal((await state(ticket.id)).status_category,'closed')
 assert.equal((await call(status,{id:ticket.id,version:closed.result.ticket.ticket_version,status_id:'open',idempotency_key:randomUUID()})).outcome,'refused','a closed ticket is final')
 assert.equal((await state(ticket.id)).status_category,'closed')
 for(const operation of [solved,reopened,closed].map(r=>r.result.operation)){
  assert.deepEqual(await app.first('SELECT agent_id,sponsor_id,tool FROM h2h_agent_operations WHERE id=?',operation),{agent_id:context.agentId,sponsor_id:owner.userId,tool:status})
 }

 const before=(await app.first('SELECT settings_json FROM project_settings WHERE project_id=?',owner.projectId)).settings_json
 const patch={support_hours:'Mon-Fri 9:00-17:00 Brisbane time',support_email:'help@example.test',primary_color:'#1f6f5b'}
 const saved=await call(update,{...patch,idempotency_key:randomUUID()})
 assert.equal(saved.outcome,'done',JSON.stringify(saved));assert.deepEqual(saved.result.settings.updated.sort(),Object.keys(patch).sort())
 const stored=JSON.parse((await app.first('SELECT settings_json FROM project_settings WHERE project_id=?',owner.projectId)).settings_json)
 for(const [key,value] of Object.entries(patch))assert.equal(stored[key],value)
 const old=JSON.parse(before);for(const key of Object.keys(old))if(!(key in patch)&&key!=='derived')assert.deepEqual(stored[key],old[key],key+' untouched')
 const readBack=(await call('happytohelp.settings.read',{project_id:owner.projectId})).result.settings
 for(const [key,value] of Object.entries(patch))assert.equal(readBack[key],value)
 assert.equal((await app.first('SELECT tool,target_type FROM h2h_agent_operations WHERE id=?',saved.result.operation)).target_type,'settings')
 assert.equal((await call('happytohelp.operations.read',{id:saved.result.operation})).outcome,'done')
 for(const bad of [{support_email:'not an address'},{primary_color:'green'},{}])assert.equal((await call(update,{...bad,idempotency_key:randomUUID()})).code,'invalid_arguments',JSON.stringify(bad))
 assert.equal((await memberCall(update,{support_hours:'Member must not set this',idempotency_key:randomUUID()})).outcome,'refused','native Settings authority applies to the sponsor')
 const settingsDenied=await rpc('tools/call',{name:update,arguments:{support_hours:'Read-only',idempotency_key:randomUUID()}},readOnly)
 assert.equal(settingsDenied.status,403);assert.equal(settingsDenied.data.error.data.code,'insufficient_scope')
 assert.equal(JSON.parse((await app.first('SELECT settings_json FROM project_settings WHERE project_id=?',owner.projectId)).settings_json).support_hours,patch.support_hours)
 const sent=(await app.sql('SELECT id FROM messages ORDER BY id')).filter(row=>!messagesBefore.some(prior=>prior.id===row.id))
 assert.deepEqual(sent,[]);assert.deepEqual(await app.takeJobs(),[]);assert.equal(app.requests.length,networkAt)
 console.log('PROBE S7: /mcp conversations.status solved/reopen/closed (stale, unknown and closed-final refused) + settings.update hours/email/colour (invalid and non-settings sponsor refused); read-only scopes refused; attributed; no message, job or network')
}
