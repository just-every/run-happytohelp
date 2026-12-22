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
 const f=await sponsorBindingFixture({withTicket:false,outbound:async request=>{
  assert.equal(new URL(request.url).hostname,'api.openai.com',request.url)
  prompts.push(await request.text())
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

  // Policy tells the two directions apart: quieter runs, letting AI write waits for the owner.
  await f.advanceRevision({...autonomousPolicy(),rules:[...autonomousPolicy().rules,{id:'outside',class:'external',do:'approval',approver:['sponsor'],wait:'PT1H'}]})
  const quiet=await args(),drafting=await done(tool('draft'),quiet)
  assert.equal(drafting.mode,'draft');assert.ok(drafting.since>0)
  assert.deepEqual(await done(tool('draft'),quiet),drafting,'a repeated call is one change')
  assert.equal(errorCode(await call(tool('off'),{...quiet,idempotency_key:randomUUID()})),'revision_conflict')
  assert.equal(errorCode(await call(tool('draft'),await args())),'already_set')
  const asked=await chat('Can I change my address?')
  assert.equal(await answers(asked),0,'in draft nothing AI writes reaches the customer')

  const pending=resultOf(await call(tool('auto'),await args())),path='/agents/api/approvals/'+pending._meta['com.runeditrun/approval'].id
  assert.equal((await now()).mode,'draft')
  const person=(route,body)=>app.ok(route,{body,headers:{Origin:app.origin,Cookie:'h2h_session='+owner.token}})
  const {approval}=await person(path)
  assert.match(approval.summary.items.join(' '),/write to customers by itself/)
  await person(path+'/approve',{revision:approval.revision,summary_sha256:approval.summary_sha256,yes:approval.yes})
  const auto=await now()
  assert.equal(auto.mode,'auto');assert.ok(auto.since>=drafting.since)
  await app.scheduled();await app.drainJobs()
  assert.equal(await answers(asked),0,'a message from the draft period is never answered later')
  assert.equal(await answers(await chat('Is the shop open today?')),1)

  await done(tool('off'),await args())
  const asks=prompts.length
  assert.equal(await answers(await chat('Anyone there?')),0)
  assert.equal(prompts.length,asks,'off asks the model nothing')
  assert.equal((await native(settings+'/ai')).data.ai_reply_mode,'off','the screen shows the agent’s change')
  const changes=(await native(settings+'/audit?category=data&limit=200')).data.filter(row=>row.action==='ai.reply_mode_changed')
  assert.deepEqual(changes.map(row=>[row.detail.to,row.source,row.actor_id]).sort(),['auto','draft','off'].map(to=>[to,'rer',owner.userId]))
  assert.equal(errorCode(await call(tool('auto'),await args(),await f.bearer([read]))),'insufficient_scope')
 }finally{await app.close()}
}
