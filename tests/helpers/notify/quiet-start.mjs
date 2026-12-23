import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {sponsorBindingFixture} from '../agent-door/sponsor-binding-fixture.mjs'
import {resultOf} from '../agent-door/effect-workflow-assertions.mjs'
import {door} from './automatic.mjs'

const askFirst=()=>{const free=autonomousPolicy();return {...free,rules:[...free.rules,{id:'outside',class:'external',do:'approval',approver:['sponsor'],wait:'PT1H'}]}}
const sender='staff@desk.example.test',inbox='intake@desk.example.test'

/** A customer's first chat while nobody is online, and a customer's first mail, solved afterwards. */
async function desk(app,token,project,sent){
 const manage='/api/management/projects/'+project,call=(path,options={})=>app.ok(path,{token,...options})
 await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic',EMAIL_FROM:sender,INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
 await call(manage+'/email-settings',{method:'PUT',body:{from_name:'Support',from_address:sender,inbound_address:inbox,is_enabled:true}})
 const {widget_key,allowed_origin}=await app.first('SELECT widget_key,allowed_origin FROM projects WHERE id=?',project)
 const read=async()=>(await call(manage+'/automatic-messages')).data
 return {
  call,manage,read,
  on:async()=>Object.fromEntries((await read()).messages.map(message=>[message.id,message.on])),
  turn:(id,on)=>call(manage+'/automatic-messages',{method:'PUT',body:{id,on}}),
  async chat(){
   const visitor=await app.ok('/api/identity/widget/session',{headers:{Origin:allowed_origin},body:{widgetKey:widget_key}})
   const chat=await app.ok('/api/conversations',{token:visitor.token,body:{projectId:project}})
   await app.ok(`/api/conversations/${chat.id}/messages`,{token:visitor.token,body:{localId:randomUUID(),content:'Is anyone there?',expectedRevision:0}})
   await app.drainJobs();await app.scheduled()
   return (await app.ok(`/api/conversations/${chat.id}/messages`,{token:visitor.token})).messages.filter(message=>message.actor_role!=='contact').map(message=>message.content)
  },
  async mail(){
   const id=randomUUID(),before=sent.length
   const {conversationId}=await app.ok('/api/integrations/email/inbound',{token:'synthetic-inbound',body:{from:id+'@sender.example.test',to:inbox,messageId:`<${id}@sender.example.test>`,subject:'Synthetic request',text:'Please review.'}})
   await app.scheduled()
   const received=sent.length-before
   await call(`/api/dashboard/projects/${project}/conversations/${conversationId}`,{method:'PUT',body:{resolved:true}})
   await app.drainJobs();await app.scheduled()
   return {received,solved:sent.length-before-received}
  },
 }
}
const edge=sent=>async request=>{
 if(request.url.startsWith('https://cloudflare-dns.com/dns-query?'))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})
 if(request.url!=='https://api.resend.com/emails')return new Response(null,{status:403})
 sent.push(await request.json())
 return Response.json({id:randomUUID()})
}
const all=on=>({away_reply:on,request_received:on,ticket_solved:on,chat_rating:on})

export async function quietStartJourney(){
 // The company asks before customer messages. Nothing goes until its owner turns it on, and then it goes.
 const quiet=[],f=await sponsorBindingFixture({withTicket:false,fresh:true,document:askFirst(),outbound:edge(quiet)})
 try{
  await f.connect();await f.adopt()
  const d=await desk(f.app,f.owner.token,f.owner.projectId,quiet)
  assert.deepEqual(await d.on(),{...all(false),survey:false})
  assert.equal((await d.read()).started_off,true)
  assert.deepEqual(await d.chat(),[])
  assert.deepEqual(await d.mail(),{received:0,solved:0})
  await d.turn('away_reply',true);await d.turn('request_received',true)
  await f.advanceRevision(askFirst())
  assert.equal((await d.chat()).length,1)
  assert.deepEqual(await d.mail(),{received:1,solved:0})
  const next=await d.call('/api/management/projects',{body:{name:'Second desk',allowed_origin:'https://second.example.test'}})
  const second=(await d.call(`/api/management/projects/${next.id}/automatic-messages`)).data
  assert.ok(second.messages.every(message=>!message.on),'the same owner gets the next workspace the same way')
  // The company's agent quiets it at once, and asks its owner once, with the words, to let it go again.
  const away='happytohelp.away_message.set',{call,done}=await door(f,[away]),args={project_id:f.owner.projectId},words='We are at the workshop until four.'
  assert.equal((await done(away,{...args,on:false,idempotency_key:randomUUID()})).on,false)
  const pending=resultOf(await call(away,{...args,on:true,nobody_online:words,idempotency_key:randomUUID()})),path='/agents/api/approvals/'+pending._meta['com.runeditrun/approval'].id
  assert.deepEqual(await d.chat(),[],'nothing goes while the owner is asked')
  const person=(route,body)=>f.app.ok(route,{body,headers:{Origin:f.app.origin,Cookie:'h2h_session='+f.owner.token}}),{approval}=await person(path)
  assert.ok(approval.summary.items.join(' ').includes(words))
  await person(path+'/approve',{revision:approval.revision,summary_sha256:approval.summary_sha256,yes:approval.yes})
  assert.equal(await d.chat().then(messages=>messages.join().includes(words)),true)
 }finally{await f.app.close()}

 // Without the rule nothing changes, and a rule that comes to a workspace already here changes nothing either.
 const usual=[],g=await sponsorBindingFixture({withTicket:false,fresh:true,document:autonomousPolicy(),outbound:edge(usual)})
 try{
  await g.connect();await g.adopt()
  const d=await desk(g.app,g.owner.token,g.owner.projectId,usual)
  assert.deepEqual(await d.on(),{...all(true),survey:false})
  assert.equal((await d.chat()).length,1)
  assert.deepEqual(await d.mail(),{received:1,solved:1})
  await d.turn('ticket_solved',true)
  await g.app.db.prepare('UPDATE projects SET created_at=0').run()
  await g.advanceRevision(askFirst())
  assert.deepEqual(await d.on(),{...all(true),survey:false})
  await g.app.db.prepare('UPDATE projects SET created_at=?').bind(Date.now()).run()
  await g.advanceRevision(askFirst())
  assert.deepEqual(await d.on(),{...all(false),ticket_solved:true,survey:false},'what a person chose stays')
 }finally{await g.app.close()}

 // A local installation has no Business yet, so its installing agent gives the rule as a set-up answer.
 const origin='http://localhost:8787',app=await startApp({origin,bindings:{H2H_LOCAL:'true'}})
 try{
  const owner=await app.ok('/api/identity/bootstrap',{body:{email:'owner@desk.example.test',password:randomUUID(),allowedOrigin:origin,automaticMessages:'off'}})
  const {messages}=(await app.ok(`/api/management/projects/${owner.projectId}/automatic-messages`,{token:owner.token})).data
  assert.ok(messages.every(message=>!message.on))
  assert.equal((await app.first('SELECT json_extract(settings_json,\'$.ai_reply_mode\') mode FROM project_settings WHERE project_id=?',owner.projectId)).mode,'draft','nor does the assistant answer once it has a key')
 }finally{await app.close()}
}
