import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {atWork,sponsorBindingFixture} from '../agent-door/sponsor-binding-fixture.mjs'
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
  /** A chat the team solves, and whether its customer is then asked for a rating. */
  async solved(){
   const visitor=await app.ok('/api/identity/widget/session',{headers:{Origin:allowed_origin},body:{widgetKey:widget_key}}),chat=await app.ok('/api/conversations',{token:visitor.token,body:{projectId:project}})
   await app.ok(`/api/conversations/${chat.id}/messages`,{token:visitor.token,body:{localId:randomUUID(),content:'Does it fit?',expectedRevision:0}})
   await call(`/api/dashboard/projects/${project}/conversations/${chat.id}`,{method:'PUT',body:{resolved:true}})
   return {resolved:async()=>(await app.ok(`/api/conversations/${chat.id}/messages`,{token:visitor.token})).resolution.survey.enabled}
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
  const errorOf=async more=>(await call(away,{...args,on:true,idempotency_key:randomUUID(),...more})).data.result._meta['com.runeditrun/error'].code
  assert.equal(await errorOf({nobody_online:'We refund every order today.',money:'decides'}),'invalid_arguments')
  assert.equal(await errorOf({nobody_online:'We refund every order today.',money:'none'}),'money_look_again')
  const pending=resultOf(await call(away,{...args,on:true,nobody_online:words,idempotency_key:randomUUID()})),path='/agents/api/approvals/'+pending._meta['com.runeditrun/approval'].id
  assert.deepEqual(await d.chat(),[],'nothing goes while the owner is asked')
  const person=(route,body)=>f.app.ok(route,{body,headers:{Origin:f.app.origin,Cookie:'h2h_session='+f.owner.token}}),{approval}=await person(path)
  assert.ok(approval.summary.items.join(' ').includes(words))
  await person(path+'/approve',{revision:approval.revision,summary_sha256:approval.summary_sha256,yes:approval.yes})
  assert.equal(await d.chat().then(messages=>messages.join().includes(words)),true)
 }finally{await f.app.close()}

 // A new installation starts as quiet under a policy that asks nothing, before that policy arrives too. One already at
 // work keeps what it has, and a rule that comes to it changes nothing either.
 const usual=[],g=await sponsorBindingFixture({withTicket:false,fresh:true,document:autonomousPolicy(),outbound:edge(usual)})
 try{
  const d=await desk(g.app,g.owner.token,g.owner.projectId,usual),mode=async()=>(await g.app.first("SELECT json_extract(settings_json,'$.ai_reply_mode') mode FROM project_settings WHERE project_id=?",g.owner.projectId)).mode
  assert.deepEqual([await d.on(),await d.chat()],[{...all(false),survey:false},[]])
  await g.connect();await g.adopt();await g.app.tick()
  assert.deepEqual([await d.on(),(await d.read()).started_off,await mode()],[{...all(false),survey:false},true,'draft'])
  assert.deepEqual([await d.chat(),await d.mail(),await (await d.solved()).resolved(),usual],[[],{received:0,solved:0},false,[]],'nothing goes to the first customer by itself')
  await d.turn('away_reply',true);await g.advanceRevision(autonomousPolicy());await g.app.tick()
  assert.deepEqual([await d.on(),(await d.chat()).length],[{...all(false),away_reply:true,survey:false},1],'what its owner turns on goes')

  await atWork(g.app,'on');await g.advanceRevision(autonomousPolicy());await g.app.tick()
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

 // `rer deploy` makes the workspace before its Business can pair it, so the first policy finds a new desk with all on.
 const first=[],n=await sponsorBindingFixture({withTicket:false,fresh:true,document:autonomousPolicy(),outbound:edge(first)})
 try{
  await atWork(n.app,'on')
  const d=await desk(n.app,n.owner.token,n.owner.projectId,first)
  await d.turn('ticket_solved',true);assert.deepEqual(await d.on(),{...all(true),survey:false})
  await n.connect();await n.adopt();await n.app.tick()
  const {started_off,started_by_rule}=await d.read()
  assert.deepEqual([await d.on(),started_off,started_by_rule],[{...all(false),ticket_solved:true,survey:false},true,false],'only what its owner chose stays on')
  assert.deepEqual([await d.chat(),(await d.mail()).received],[[],0])
  await d.turn('chat_rating',true);await n.advanceRevision(autonomousPolicy());await n.app.tick()
  assert.deepEqual(await d.on(),{...all(false),ticket_solved:true,chat_rating:true,survey:false},'a later policy turns nothing off again')
 }finally{await n.app.close()}

 // A workspace at work chooses to be asked first later. Nothing changes behind its owner's back. He is shown what still
 // goes out by itself, turns it off in one step and keeps what he wants. His agent reads and does the same.
 const busy=[],h=await sponsorBindingFixture({withTicket:false,fresh:true,document:autonomousPolicy(),outbound:edge(busy)})
 try{
  await atWork(h.app,'on')
  const d=await desk(h.app,h.owner.token,h.owner.projectId,busy),project_id=h.owner.projectId
  assert.equal((await d.chat()).length,1);await h.connect();await h.adopt()
  const mode=ai_reply_mode=>d.call(d.manage+'/ai',{method:'PUT',body:{ai_reply_mode}}),answer=turn_off=>d.call(d.manage+'/automatic-messages',{method:'PUT',body:{turn_off}})
  const asked=async()=>{const {asks_first,answered}=await d.read();return asks_first&&!answered}
  assert.equal(await asked(),false)
  await mode('draft')
  assert.deepEqual([await asked(),await d.on()],[true,{...all(true),survey:false}],'he is asked, and nothing went off by itself')
  await answer(['away_reply','request_received','chat_rating'])
  assert.deepEqual([await asked(),await d.on()],[false,{...all(false),ticket_solved:true,survey:false}])
  assert.deepEqual(await d.chat(),[]);assert.deepEqual(await d.mail(),{received:0,solved:1},'what he kept goes out')
  await mode('auto');assert.equal(await asked(),false)
  await d.turn('away_reply',true)

  const quiet='happytohelp.ai_replies.draft',read='happytohelp.ai_replies.read',{call,done,inspect}=await door(h,[read,quiet,'happytohelp.notices.read'])
  const on=rows=>rows.filter(row=>row.on).map(row=>row.message),still=async()=>on((await done(read)).automatic_messages)
  assert.deepEqual((await done(read)).automatic_messages.map(row=>row.message),['away_reply','request_received','ticket_solved','chat_rating','survey','workflow_emails','ai_replies','proactive_help'],'one reading shows each, on or off')
  assert.deepEqual(await still(),['away_reply','ticket_solved','ai_replies'])
  // The rating request goes off there without a change of the AI mode.
  const off='happytohelp.automatic_messages.off',switcher=await door(h,[off])
  await d.turn('chat_rating',true);assert.deepEqual(await still(),['away_reply','ticket_solved','chat_rating','ai_replies'])
  assert.deepEqual(on((await switcher.done(off,{project_id,messages:['chat_rating'],idempotency_key:randomUUID()})).automatic_messages),['away_reply','ticket_solved','ai_replies'])
  assert.equal(await (await d.solved()).resolved(),false)
  const args=async more=>({project_id,revision:(await done(read)).ai_replies.revision,idempotency_key:randomUUID(),...more})
  const partly=await args({turn_off:['ticket_solved']}),drafted=await done(quiet,partly)
  assert.deepEqual([drafted.mode,on(drafted.automatic_messages)],['draft',['away_reply']],'the agent is told what is left')
  assert.match(drafted.automatic_messages[0].turn_off,/automatic_messages\.off/)
  assert.deepEqual((await inspect()).automatic_messages,drafted.automatic_messages)
  assert.equal(await asked(),true,'the owner still sees what his agent left on')
  assert.equal((await call(quiet,await args({turn_off:['welcome']}))).data.result?.isError??true,true)
  await done(quiet,await args({turn_off:['away_reply']}))
  assert.deepEqual([await still(),await d.on()],[[],{...all(false),survey:false}])
  assert.deepEqual(await d.chat(),[]);assert.deepEqual(await d.mail(),{received:0,solved:0})
  // A rule of the company that comes later asks again, of a workspace that has something on.
  await mode('auto');await d.turn('request_received',true)
  await h.app.db.prepare('UPDATE projects SET created_at=0').run();await h.advanceRevision(askFirst())
  assert.deepEqual([await asked(),(await d.on()).request_received],[true,true])
  await answer([]);assert.deepEqual([await asked(),(await d.on()).request_received],[false,true],'kept on purpose')

  // The store as v0.4.123 left it under that rule, where only 'Request received' was turned on by its owner. He had
  // chosen, so an update gives it the quiet of a new one, once, and says so. What he turns on again stays on.
  const settings=change=>h.app.db.prepare(`UPDATE project_settings SET settings_json=${change} WHERE project_id=?`).bind(project_id).run()
  await settings("json_remove(settings_json,'$.automatic_messages.business_rule','$.away_reply_enabled','$.csat_widget_enabled')")
  await h.app.db.prepare("DELETE FROM notification_triggers WHERE project_id=? AND event='ticket_solved'").bind(project_id).run()
  await h.app.db.prepare('INSERT INTO csat_settings(project_id,enabled,scale,delay_minutes,expires_days,locale,enabled_at,updated_at) VALUES(?,1,\'thumbs\',0,14,\'en\',1,1) ON CONFLICT(project_id) DO UPDATE SET enabled=1').bind(project_id).run()
  assert.deepEqual(await d.on(),{...all(true),survey:true})
  await h.app.tick()
  assert.deepEqual([await d.on(),(await d.read()).turned_off_by_rule.messages],[{...all(false),request_received:true,survey:false},['away_reply','ticket_solved','chat_rating','survey']])
  assert.deepEqual(await d.chat(),[]);assert.deepEqual(await d.mail(),{received:1,solved:0})
  await d.turn('away_reply',true);await d.turn('chat_rating',true);await h.app.tick();await h.advanceRevision(askFirst());await h.app.tick()
  assert.deepEqual([await d.on(),(await d.read()).turned_off_by_rule.messages],[{...all(true),ticket_solved:false,survey:false},['ticket_solved','survey']])
  assert.equal((await d.chat()).length,1)
  // Turned on under the rule before the update: that is his word too.
  await settings("json_remove(settings_json,'$.automatic_messages.business_rule')");await h.app.tick()
  assert.deepEqual(await d.on(),{...all(true),ticket_solved:false,survey:false})

  // His agent holds all four at once and reads which ones. A hold from before covers the two emails only, as it did.
  const hold='happytohelp.notices.hold',restore='happytohelp.notices.restore',holder=await door(h,[hold,restore,'happytohelp.notices.read'])
  const change=async tool=>holder.done(tool,{project_id,revision:(await holder.inspect()).revision,idempotency_key:randomUUID()})
  const seen=async()=>{const {chat,automatic_messages}=await holder.inspect();return [chat.covered,chat.away_reply.effective,chat.chat_rating.effective,on(automatic_messages)]}
  const asksRating=async()=>{const {resolved}=await d.solved();return resolved()}
  assert.deepEqual(await seen(),[true,true,true,['away_reply','request_received','chat_rating']])
  const open=await d.solved();assert.equal(await open.resolved(),true)
  await change(hold)
  assert.deepEqual(await seen(),[true,false,false,[]]);assert.deepEqual(await d.chat(),[])
  const during=await d.solved();assert.deepEqual([await during.resolved(),await open.resolved()],[false,true],'one asked before stays open')
  await change(restore)
  assert.deepEqual([await during.resolved(),await asksRating(),(await d.chat()).length],[false,true,1],'what the hold skipped stays skipped')
  await change(hold);await settings("json_remove(settings_json,'$.automatic_notices.chat')")
  assert.deepEqual(await seen(),[false,true,true,['away_reply','chat_rating']]);assert.equal((await d.chat()).length,1)
 }finally{await h.app.close()}

 // A first deploy that runs for a Business names its grant, so its desk is quiet before the pairing. Nobody chose anything yet.
 const early=[],k=await startApp({origin:'https://support.example.test',cf:{country:'AU'},captureQueue:true,outbound:edge(early),bindings:{H2H_SETUP_TOKEN:'synthetic-setup',H2H_SETUP_OWNER_EMAIL:'owner@support.example.test',RER_BUSINESS_GRANT:randomUUID()}})
 try{
  const owner=await k.ok('/api/identity/bootstrap',{body:{setupToken:'synthetic-setup',email:'owner@support.example.test',password:randomUUID(),allowedOrigin:k.origin}}),d=await desk(k,owner.token,owner.projectId,early)
  assert.deepEqual([await d.on(),await d.chat(),await d.mail(),early],[{...all(false),survey:false},[],{received:0,solved:0},[]])
 }finally{await k.close()}

 // A local installation has no Business yet, so its installing agent gives the rule as a set-up answer.
 const origin='http://localhost:8787',app=await startApp({origin,bindings:{H2H_LOCAL:'true'}})
 try{
  const owner=await app.ok('/api/identity/bootstrap',{body:{email:'owner@desk.example.test',password:randomUUID(),allowedOrigin:origin,automaticMessages:'off'}})
  const {messages}=(await app.ok(`/api/management/projects/${owner.projectId}/automatic-messages`,{token:owner.token})).data
  assert.ok(messages.every(message=>!message.on))
  assert.equal((await app.first('SELECT json_extract(settings_json,\'$.ai_reply_mode\') mode FROM project_settings WHERE project_id=?',owner.projectId)).mode,'draft','nor does the assistant answer once it has a key')
  // One that was at work under its owner's own rule before the update gets the same quiet. A rule set after it only asks.
  const call=(path,options={})=>app.ok(path,{token:owner.token,...options}),state=async()=>(await call(`/api/management/projects/${owner.projectId}/automatic-messages`)).data
  const on=async()=>(await state()).messages.filter(message=>message.on).map(message=>message.id)
  const earlier=()=>app.db.batch([app.db.prepare('UPDATE projects SET created_at=0'),app.db.prepare('DELETE FROM notification_triggers'),app.db.prepare("UPDATE project_settings SET settings_json='{}'")])
  await earlier();await app.db.prepare('INSERT INTO agent_door_state(id,local_document,local_revision) VALUES(1,?,1) ON CONFLICT(id) DO UPDATE SET local_document=excluded.local_document').bind(JSON.stringify(askFirst())).run()
  await app.tick();assert.deepEqual([await on(),(await state()).turned_off_by_rule.messages],[[],Object.keys(all(false))])
  await earlier();await app.db.prepare('UPDATE agent_door_state SET local_document=?').bind(JSON.stringify(autonomousPolicy())).run();await app.tick()
  const person={headers:{Origin:origin,Cookie:'h2h_session='+owner.token}},{revision}=await app.ok('/agents/api/policy',person)
  await app.ok('/agents/api/policy',{...person,method:'PUT',body:{revision,document:askFirst()}});await app.tick()
  const {asks_first,answered,turned_off_by_rule}=await state()
  assert.deepEqual([await on(),asks_first,answered,turned_off_by_rule],[Object.keys(all(true)),true,false,null])
 }finally{await app.close()}
}
