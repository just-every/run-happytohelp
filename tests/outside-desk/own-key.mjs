import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {issueGrant} from '../../scripts/hosted-signin/grant.mjs'
import {startApp} from '../journeys/kit/app.mjs'
import {handoff} from './follow-up.mjs'
import {draftOrder} from './draft-order.mjs'
import {draftHandoff} from './draft-handoff.mjs'
import {deskWatch} from './desk-watch.mjs'
import {deskReview} from './desk-watch-review.mjs'
import {cardJourney} from './desk-watch-cards.mjs'
import {notifyColleague} from './notify-colleague.mjs'
import {deskWatchReturnJourney} from './desk-watch-return.mjs'
import {deskWatchStatusJourney} from './desk-watch-status.mjs'
import {playedFreshdesk} from './played-freshdesk.mjs'
import {answeredCustomer} from './answered-customer.mjs'
import {reviseOwnAnswer} from './own-answers.mjs'

/** The assistant can compose in its own chat from one numbered read. Even a request to save a question must stay off the desk. */
async function firstRead({app,played,number,call,look}){
 const before=played.ticket(number),start=app.requests.length
 const {ticket}=await call(look,'outside_desk.read',{number:String(number)})
 assert.equal(ticket.number,String(number))
 assert.equal(ticket.state,'waiting')
 assert.deepEqual([ticket.customer_name,ticket.customer_email],[before.customer.name,before.customer.email])
 assert.deepEqual(ticket.messages.map(m=>[m.from,m.public,m.text]),[
  ['customer',true,before.comments[0].text],['company',false,before.comments[1].text],
 ])
 const {id,last_message_id,revision}=ticket
 const request=fields=>({id,last_message_id,revision,idempotency_key:randomUUID(),...fields})
 const reply={content:'Open your order and choose Download invoice to get another copy.',rests_on:{answers:[],rules:[]}}
 for(const [tool,fields] of [['draft',reply],['draft',{question:'Can we post a copy too?'}],['answer',{...reply,money:'none',then:'open',owed:null}]]){
  assert.equal((await call(look,'outside_desk.'+tool,request(fields))).refused,'insufficient_scope')
 }
 const {drafts,questions,answers_sent}=await call(look,'outside_desk.report')
 assert.deepEqual([drafts.written,questions.asked,answers_sent],[0,0,0])
 const path=`/api/v2/tickets/${number}`
 assert.deepEqual(app.requests.slice(start).map(({method,url})=>[method,new URL(url).pathname]),[['GET',path],['GET',path+'/conversations']])
 assert.ok(app.requests.every(({method,url})=>method==='GET'&&new URL(url).origin===played.origin))
 assert.deepEqual(played.ticket(number),before)
 assert.deepEqual(await app.first('SELECT (SELECT count(*) FROM outside_writes) writes, (SELECT count(*) FROM agent_door_approvals) approvals'),{writes:0,approvals:0})
 assert.deepEqual(await app.takeJobs(),[])
}

/** What an agent reads first names the desk the company keeps, so that an empty list here is not told as nobody waiting. */
const namedDesk=async(call,key)=>{
 const [first,queue]=[await call(key,'integrations.read'),await call(key,'conversations.list',{needs_reply:true})]
 assert.ok(first.mail_arrival);assert.deepEqual(queue.conversations,[]);assert.deepEqual(first.outside_desk,queue.outside_desk)
 return queue.outside_desk
}

/** A firm keeps its desk, has no Business and sends no mail: from the first one-time link to the private note of the owner's own agent. */
export async function ownKeyKeptDeskJourney(){
 let providerTime
 const origin='https://support.example.test',email='owner@support.example.test',setupToken=randomUUID(),password=randomUUID(),played=playedFreshdesk({open:2,now:()=>providerTime??Date.now(),extraAgents:['Talia Green']})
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
  const [sample]=played.numbers('open')
  played.staffAnswers(sample,'Open the order and choose Download invoice. Internal billing queue B4.',{public:false})
  assert.equal((await owner(desks+'/freshdesk/connect',{account:played.account,key:played.key})).status,200);await settle();assert.equal((await owner(desks)).data.may_answer,false)
  const make=async access=>(await owner('/agents/api/keys',{name:'Desk helper',access,days:30})).data.key,look=await make('look')
  const call=async({token},name,args={})=>{const {status,data}=await app.call('/mcp',{token,headers:{'Mcp-Method':'tools/call','Mcp-Name':'happytohelp.'+name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28'},
   body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name:'happytohelp.'+name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{}}}}});return data.result?.structuredContent??{refused:data.error?.data?.code??data.result?._meta?.['com.runeditrun/error']?.code??status}}
  const desk=await namedDesk(call,look);assert.deepEqual([desk.desk,desk.saved_waits],['Freshdesk',(await call(look,'outside_desk.list')).waiting_total]);assert.match(desk.meaning,/happytohelp\.outside_desk\.list/)
  await firstRead({app,played,number:sample,call,look})
  await answeredCustomer({app,played,call,look,make})
  await handoff({app,played,owner,desks,call,look,setTime:at=>{providerTime=at}})
  const work=await make('work')
  await draftOrder({app,played,owner,desks,call,work,setTime:at=>{providerTime=at}})
  await draftHandoff({app,played,owner,desks,call,look,work,setTime:at=>{providerTime=at}})
  const heard=async()=>(await call(look,'outside.list',{since:new Date(Date.now()-60000).toISOString()})).events,time=async()=>(await call(look,'conversations.list',{needs_reply:true})).kept_waiting
  assert.deepEqual([await heard(),await time()],[[],0],'who already waited starts nobody')

  // The owner's computer asks who waits. It has its timer, and nobody is started for whoever waited before.
  const watch=await deskWatch(app,work.token);ends.push(()=>watch.close());assert.equal((await watch.run('on','--server','happytohelp')).code,0);assert.match(await watch.timer(),/desk-watch.*look/s);assert.ok(!(await watch.timer()).includes(work.token))
  assert.equal((await watch.run('look')).code,0);assert.equal(await watch.started(),0)

  // A new message starts the agent once, which reads there and leaves a note there. No customer hears of it.
  const number=played.customerOpens('Is this still open?','I ask about pickup.');await owner(desks+'/look',undefined,'POST');await settle()
  watch.away(true);const away=await watch.run('look');assert.equal(away.code,1);assert.match(away.said,/did not answer/);watch.away(false)
  for(let look=0;look<2;look++)await watch.run('look');assert.equal(await watch.started(),1)
  const [event]=await heard();assert.equal(await time(),Date.parse(event.at));assert.equal(event.open.tool,'happytohelp.outside_desk.read')
  const {id,last_message_id,revision}=(await call(look,'outside_desk.read',event.open.args)).ticket,note={id,last_message_id,revision,content:'Yes, until 17.',rests_on:{answers:[],rules:[]},idempotency_key:randomUUID()}
  assert.equal((await call(look,'outside_desk.draft',note)).refused,'insufficient_scope');assert.equal((await call(work,'outside_desk.answer',{...note,money:'none',then:'open',owed:null})).refused,'insufficient_scope')
  assert.equal((await call(work,'outside_desk.draft',note)).draft.state,'written')
  assert.deepEqual(played.ticket(number).comments.map(row=>row.public),[true,false]);assert.deepEqual(await heard(),[])
  assert.equal(played.ticket(number).comments[1].text,'Team only. HappyToHelp agent “Desk helper” wrote this using the account shown.\nNo earlier answer behind this: check it.\n\nDraft reply:\nYes, until 17.')
  await watch.run('look');assert.equal(await watch.started(),1);assert.equal((await watch.run('off')).code,0);assert.ok(!/desk-watch/.test(await watch.timer()));assert.equal(await watch.left(),false)
  // The saved event can outlive a public reply. It must neither start the agent
  // nor turn a good start into a failure when the reply comes during work.
  const sync=async()=>{await owner(desks+'/look',undefined,'POST');await settle()}
  assert.equal((await watch.run('on','--server','happytohelp')).code,0)
  providerTime=Date.now()+1000
  const film=played.customerOpens('My prints','Can I collect my prints?')
  await sync()
  const [old]=await heard()
  providerTime+=2000;played.staffAnswers(film,'We will check in the morning.');played.sets(film,'pending')
  assert.deepEqual(await heard(),[old])
  assert.deepEqual((await call(look,'outside_desk.list',{check_waits:[{id:old.id,ticket:old.open.args.id}]})).checks,['inactive'])
  assert.equal((await watch.run('look')).code,0);assert.equal(await watch.started(),1)
  providerTime+=2000;played.customerWrites(film,'Can you also post them?')
  assert.equal((await watch.run('look')).code,0);assert.equal(await watch.started(),1)
  await sync();assert.notEqual((await heard())[0].id,old.id)
  watch.agent(()=>{providerTime+=2000;played.staffAnswers(film,'Yes, we can post them.')})
  assert.equal((await watch.run('look')).code,0);assert.equal(await watch.started(),2)
  watch.agent(undefined)
  assert.equal((await watch.run('look')).code,0);assert.equal(await watch.started(),2)
  assert.equal((await watch.run('off')).code,0)
  played.solve(film);await sync();providerTime=undefined
  await deskReview({watch,played,look,work,call,sync,pause:paused=>owner('/agents/api/pause',{paused})})
  deskWatchStatusJourney();await deskWatchReturnJourney()

  await notifyColleague({app,played,owner,desks,work,call,settle})
  await cardJourney({watch,played,sync,pause:paused=>owner('/agents/api/pause',{paused})})

  // A key from before keys opened a kept desk goes on as it was made.
  await app.sql("UPDATE agent_door_installer_grants SET scopes=(SELECT json_group_array(value) FROM json_each(scopes) WHERE value NOT LIKE '%outside_desk%') WHERE id=?",look.id)
  assert.equal((await call(look,'outside_desk.list')).refused,'insufficient_scope');assert.equal(await time(),undefined);assert.deepEqual(Object.keys(await namedDesk(call,look)),['desk','meaning'],'a desk it may not read has no count');assert.match((await owner('/agents/keys')).data,/data-own-key-older/)
  await owner('/agents/api/pause',{paused:true});assert.equal((await call(work,'outside_desk.list')).refused,'agents_paused');await owner('/agents/api/pause',{paused:false})
  await owner(`/agents/api/agents/${encodeURIComponent(work.agent)}/revoke`,{});assert.equal((await call(work,'outside_desk.list')).refused,401)
  await reviseOwnAnswer({app,played,owner,document,make,call,sync})
  assert.deepEqual(played.unexpected,[])
 }finally{for(const end of ends)await end();await app.close()}
}
