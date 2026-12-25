import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {errorCode,resultOf} from './effect-workflow-assertions.mjs'
import {openaiStream} from '../openai-stream.mjs'
import {door} from '../notify/automatic.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const read='happytohelp.ai_replies.read',tool=mode=>'happytohelp.ai_replies.'+mode

/** An agent stops AI from writing to customers before mail moves here, and lets it write again: real chats against the
 * real answering path, only the model faked. */
export async function aiRepliesJourney(){
 const prompts=[]
 let writing=null
 const f=await sponsorBindingFixture({document:autonomousPolicy(),withTicket:false,outbound:async request=>{
  assert.equal(new URL(request.url).hostname,'api.openai.com',request.url)
  prompts.push(await request.text())
  await writing?.()
  return openaiStream('Your parcel leaves today.')
 }})
 const {app,native,owner}=f,project_id=owner.projectId,settings='/api/management/projects/'+project_id
 try{
  await app.configure({OPENAI_API_KEY:'synthetic-ai-replies'})
  const assistant=(await native(settings+'/ais',{body:{name:'Helper',role:'support',prompt:'Help briefly',model:'gpt-5.6-luna'}})).data
  await native(settings+'/ai',{method:'PUT',body:{default_visitor_ai_id:assistant.id,default_verified_user_ai_id:assistant.id}})
  await f.connect();await f.adopt()
  const {call,done,inspect}=await door(f,[read,'happytohelp.notices.read',...['auto','draft','off'].map(tool)])
  const now=async()=>(await done(read)).ai_replies,args=async()=>({project_id,revision:(await now()).revision,idempotency_key:randomUUID()})
  const answers=async id=>(await native(`/api/conversations/${id}/messages`)).messages.filter(message=>message.actor_role==='ai').length
  const chat=async content=>{const {id}=await f.intake(content);await app.drainJobs();return id}

  const first=await now()
  assert.deepEqual([first.mode,first.since,first.assistant_ready],['auto',null,true])
  assert.match(first.meaning[0],/write to customers by itself/)
  assert.deepEqual((await inspect()).ai_replies,first,'the notices report carries the mode no hold covers')
  assert.equal(await answers(await chat('Where is my parcel?')),1)

  // "Ask me before anything goes to a customer" binds the built-in assistant as it binds an agent, a reply in the making
  // included. The end of the rule gives automatic replies back, for new messages only.
  const free=autonomousPolicy(),asks={...free,rules:[...free.rules,{id:'outside',class:'external',do:'approval',approver:['sponsor'],wait:'PT1H'}]}
  let release;const written=new Promise(resolve=>{writing=()=>{resolve();return new Promise(go=>{release=go})}})
  const {id:ruled}=await f.intake('Can I send it back?'),answering=app.drainJobs()
  await written;writing=null
  await f.advanceRevision(asks);release();await answering
  const held=await now()
  assert.deepEqual([held.mode,held.because],['draft','Draft, because your Business asks before customer messages.'])
  assert.equal((await native(settings+'/ai')).data.ai_reply_because,held.because,'the screen says the same')
  const alsoRuled=await chat('Can I swap it?')
  assert.deepEqual([await answers(ruled),await answers(alsoRuled)],[0,0],'no answer passes the rule')
  assert.deepEqual(await app.sql('SELECT ai,assigned_to FROM inbox_entries WHERE conversation_id IN (?,?)',ruled,alsoRuled),[{ai:0,assigned_to:null},{ai:0,assigned_to:null}],'both wait for the team')
  await f.advanceRevision(free)
  assert.equal((await now()).mode,'auto')
  await app.scheduled();await app.drainJobs()
  assert.deepEqual([await answers(ruled),await answers(alsoRuled)],[0,0],'and are not answered late')
  assert.equal(await answers(await chat('Do you ship abroad?')),1)

  // A Stop in the Business and a Pause here hold the built-in assistant as they hold agents: a reply in the making, a new
  // chat and a draft a teammate asks for. Afterwards the chosen mode is back, and whoever still waits is answered once,
  // also when Stop and Resume follow at once.
  const person=(route,body)=>app.ok(route,{body,headers:{Origin:app.origin,Cookie:'h2h_session='+owner.token}})
  const screen=async()=>(await native(settings+'/ai')).data
  for(const halt of [f.setPaused,paused=>person('/agents/api/pause',{paused})]){
   let go;const begun=new Promise(resolve=>{writing=()=>{resolve();return new Promise(done=>{go=done})}})
   const {id:cut}=await f.intake('Is this answered?'),busy=app.drainJobs()
   await begun;writing=null
   await halt(true);go();await busy
   const asked=prompts.length,late=await chat('Is anybody there?')
   const refused=await app.call(`/api/dashboard/projects/${project_id}/conversations/${late}/actions`,{token:owner.token,body:{action:'agentAssist',data:{options:{}}}})
   assert.deepEqual([refused.status,prompts.length,await answers(cut),await answers(late)],[409,asked,0,0],'nothing is written, and the model is not asked')
   const shown=await screen();assert.deepEqual([shown.ai_reply_mode,shown.ai_reply_chosen],['off','auto']);assert.ok(refused.data.error.endsWith(shown.ai_reply_because),'the refusal says what the screen says')
   for(const again of [false,true,false])await halt(again)
   for(let minute=0;minute<2;minute++){await app.drainJobs();await app.scheduled()}
   await app.drainJobs()
   assert.deepEqual([(await screen()).ai_reply_mode,await answers(cut),await answers(late)],['auto',1,1],'the mode is back, and each is answered once')
   assert.equal(await answers(await chat('Are you open?')),1)
  }

  // Policy tells the two directions apart: quieter runs, letting AI write waits for the owner.
  const quiet=await args(),drafting=await done(tool('draft'),quiet)
  assert.equal(drafting.mode,'draft');assert.ok(drafting.since>0)
  assert.deepEqual(await done(tool('draft'),quiet),drafting,'a repeated call is one change')
  assert.equal(errorCode(await call(tool('off'),{...quiet,idempotency_key:randomUUID()})),'revision_conflict')
  assert.equal(errorCode(await call(tool('draft'),await args())),'already_set')
  const asked=await chat('Can I change my address?')
  assert.equal(await answers(asked),0,'in draft nothing AI writes reaches the customer')
  await f.advanceRevision(asks)

  const pending=resultOf(await call(tool('auto'),await args())),path='/agents/api/approvals/'+pending._meta['com.runeditrun/approval'].id
  assert.equal((await now()).mode,'draft')
  const {approval}=await person(path)
  assert.match(approval.summary.items.join(' '),/write to customers by itself/)
  await person(path+'/approve',{revision:approval.revision,summary_sha256:approval.summary_sha256,yes:approval.yes})
  const auto=await now()
  assert.equal(auto.mode,'auto');assert.ok(auto.since>=drafting.since)
  await app.scheduled();await app.drainJobs()
  assert.equal(await answers(asked),0,'a message from the draft period is never answered later')
  assert.equal(await answers(await chat('Is the shop open today?')),1)

  await done(tool('off'),await args())
  const prompted=prompts.length
  assert.equal(await answers(await chat('Anyone there?')),0)
  assert.equal(prompts.length,prompted,'off asks the model nothing')
  assert.equal((await native(settings+'/ai')).data.ai_reply_mode,'off','the screen shows the agent’s change')
  const changes=(await native(settings+'/audit?category=data&limit=200')).data.filter(row=>row.action==='ai.reply_mode_changed')
  assert.deepEqual(changes.filter(row=>row.actor_id).map(row=>[row.detail.to,row.source,row.actor_id]).sort(),['auto','draft','off'].map(to=>[to,'rer',owner.userId]))
  assert.deepEqual(changes.filter(row=>!row.actor_id).map(row=>[row.detail.to,row.source]).sort(),[['auto','rer'],['draft','rer']],'the rule is on record beside them')
  assert.equal(errorCode(await call(tool('auto'),await args(),await f.bearer([read]))),'insufficient_scope')

  // A Stop that detaches this installation ends with a mode somebody chooses here. A pause signed later holds again.
  const choose=()=>native(settings+'/ai',{method:'PUT',body:{ai_reply_mode:'auto'}})
  await choose();await f.detach();assert.equal((await screen()).ai_reply_mode,'off')
  await choose();assert.equal(await answers(await chat('Are you back?')),1)
  await f.setPaused(true);assert.deepEqual([(await screen()).ai_reply_mode,await answers(await chat('Still there?'))],['off',0])
  await choose();assert.equal(await answers(await chat('And now?')),1)
 }finally{await app.close()}
}
