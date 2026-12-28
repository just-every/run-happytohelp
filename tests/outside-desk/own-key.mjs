import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {issueGrant} from '../../scripts/hosted-signin/grant.mjs'
import {startApp} from '../journeys/kit/app.mjs'
import {deskWatch} from './desk-watch.mjs'
import {deskReview} from './desk-watch-review.mjs'
import {notifyColleague} from './notify-colleague.mjs'
import {deskWatchReturnJourney} from './desk-watch-return.mjs'
import {deskWatchStatusJourney} from './desk-watch-status.mjs'
import {playedFreshdesk} from './played-freshdesk.mjs'

/** A firm keeps its desk, has no Business and sends no mail: from the first one-time link to the private note of the owner's own agent. */
export async function ownKeyKeptDeskJourney(){
 const origin='https://support.example.test',email='owner@support.example.test',setupToken=randomUUID(),password=randomUUID(),played=playedFreshdesk({open:2,extraAgents:['Talia Green']})
 const app=await startApp({origin,captureQueue:true,outbound:request=>request.url.startsWith(played.origin)?played.answers(request):new Response(null,{status:503}),bindings:{APP_ORIGIN:origin,H2H_SETUP_TOKEN:setupToken,H2H_SETUP_OWNER_EMAIL:email,
  SESSION_SECRET:randomBytes(32).toString('hex'),INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64')}})
 const ends=[];const signedIn=response=>{const Cookie=response.headers.getSetCookie()[0].split(';')[0];return (path,body,method)=>app.call(path,{body,...(method?{method}:{}),headers:{Origin:origin,Cookie}})}
 try{
  await app.call('/auth/bootstrap',{headers:{Origin:origin},body:{token:setupToken},status:303})
  const {userId,projectId}=await app.first("SELECT user_id userId,project_id projectId FROM memberships WHERE role='owner'")
  const link=async()=>signedIn(await app.call('/api/identity/magic-link/consume',{body:{token:(await issueGrant(app.db,{projectId,userId})).token},status:200}))
  const document={schema:'rer-agent-policy/1',catalogue:'rer-agent-classes/1',spend:{none:true},rules:[{id:'work',class:'standard',do:'autonomous'},{id:'read',class:'sensitive',do:'autonomous'},{id:'rest',class:'*',do:'blocked'}]}
  const rules=person=>person('/agents/api/policy',{document},'PUT').then(({status})=>status),sets=(person,value)=>person('/api/identity/password',{password:value}).then(({status})=>status)

  // The link alone decides nothing. It sets the first password, soon after it was opened, and never a second one.
  const late=await link();await app.sql('UPDATE magic_signins SET consumed_at=consumed_at-3600000');assert.equal(await sets(late,randomUUID()),403)
  const first=await link();assert.equal(await rules(first),403);assert.match((await first('/agents')).data,/data-way-in="password"/);assert.equal(await sets(first,password),200)
  assert.notEqual(await sets(await link(),randomUUID()),200)
  const owner=signedIn(await app.call('/api/identity/login',{body:{email,password},status:200}));assert.equal(await rules(owner),200)

  const desks='/api/outside-desk/projects/'+projectId,settle=()=>app.drainJobs()
  assert.equal((await owner(desks+'/freshdesk/connect',{account:played.account,key:played.key})).status,200);await settle();assert.equal((await owner(desks)).data.may_answer,false)
  const make=async access=>(await owner('/agents/api/keys',{name:'Desk helper',access,days:30})).data.key,look=await make('look'),work=await make('work')
  const call=async({token},name,args={})=>{const {status,data}=await app.call('/mcp',{token,headers:{'Mcp-Method':'tools/call','Mcp-Name':'happytohelp.'+name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28'},
   body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name:'happytohelp.'+name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{}}}}});return data.result?.structuredContent??{refused:data.error?.data?.code??data.result?._meta?.['com.runeditrun/error']?.code??status}}
  const heard=async()=>(await call(look,'outside.list',{since:new Date(Date.now()-60000).toISOString()})).events,time=async()=>(await call(look,'conversations.list',{needs_reply:true})).kept_waiting
  assert.deepEqual([await heard(),await time()],[[],0],'who already waited starts nobody')

  // The owner's computer asks who waits. It has its timer, and nobody is started for whoever waited before.
  const watch=await deskWatch(app,work.token);ends.push(()=>watch.close());assert.equal((await watch.run('on')).code,0);assert.match(await watch.timer(),/desk-watch.*look/s);assert.ok(!(await watch.timer()).includes(work.token))
  assert.equal((await watch.run('look')).code,0);assert.equal(await watch.started(),0)

  // A new message starts the agent once, which reads there and leaves a note there. No customer hears of it.
  const number=played.customerOpens('Is this still open?','I ask about pickup.');await owner(desks+'/look',undefined,'POST');await settle()
  watch.away(true);const away=await watch.run('look');assert.equal(away.code,1);assert.match(away.said,/did not answer/);watch.away(false)
  for(let look=0;look<2;look++)await watch.run('look');assert.equal(await watch.started(),1)
  const [event]=await heard();assert.equal(await time(),Date.parse(event.at));assert.equal(event.open.tool,'happytohelp.outside_desk.read')
  const {id,last_message_id,revision}=(await call(look,'outside_desk.read',event.open.args)).ticket,note={id,last_message_id,revision,content:'Yes, until 17.',rests_on:{answers:[],rules:[]},idempotency_key:randomUUID()}
  assert.equal((await call(look,'outside_desk.draft',note)).refused,'insufficient_scope');assert.equal((await call(work,'outside_desk.answer',{...note,money:'none'})).refused,'insufficient_scope')
  assert.equal((await call(work,'outside_desk.draft',note)).draft.state,'written')
  assert.deepEqual(played.ticket(number).comments.map(row=>row.public),[true,false]);assert.deepEqual(await heard(),[])
  assert.match(played.ticket(number).comments[1].text,/^Written by the agent “Desk helper”, not by the person whose name is on this note\.\n\nDraft/)
  await watch.run('look');assert.equal(await watch.started(),1);assert.equal((await watch.run('off')).code,0);assert.ok(!/desk-watch/.test(await watch.timer()));assert.equal(await watch.left(),false)
  await deskReview({watch,played,look,work,call,sync:async()=>{await owner(desks+'/look',undefined,'POST');await settle()},pause:paused=>owner('/agents/api/pause',{paused})})
  deskWatchStatusJourney();await deskWatchReturnJourney()

  await notifyColleague({app,played,owner,desks,work,call,settle})

  // A key from before keys opened a kept desk goes on as it was made.
  await app.sql("UPDATE agent_door_installer_grants SET scopes=(SELECT json_group_array(value) FROM json_each(scopes) WHERE value NOT LIKE '%outside_desk%') WHERE id=?",look.id)
  assert.equal((await call(look,'outside_desk.list')).refused,'insufficient_scope');assert.ok((await call(look,'conversations.list')).conversations);assert.equal(await time(),undefined);assert.match((await owner('/agents/keys')).data,/data-own-key-older/)
  await owner('/agents/api/pause',{paused:true});assert.equal((await call(work,'outside_desk.list')).refused,'agents_paused');await owner('/agents/api/pause',{paused:false})
  await owner(`/agents/api/agents/${encodeURIComponent(work.agent)}/revoke`,{});assert.equal((await call(work,'outside_desk.list')).refused,401)
  assert.deepEqual(played.unexpected,[])
 }finally{for(const end of ends)await end();await app.close()}
}
