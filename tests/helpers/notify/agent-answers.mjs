import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {sponsorBindingFixture} from '../agent-door/sponsor-binding-fixture.mjs'

const resend='https://api.resend.com/emails',minute=60_000,hour=60*minute

/** The owner's unread mail while an agent answers customers, through the real door, Cron and mail edge. */
export async function agentAnswersJourney(t){
 const f=await sponsorBindingFixture({document:autonomousPolicy(),withTicket:false,
  outbound:request=>Response.json(request.url===resend?{id:'fixture-'+randomUUID()}:{Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})})
 const {app,owner,context,email,password}=f,project=owner.projectId
 t.after(()=>app.close())
 const clock=Date.now
 let ahead=0,renewed=0
 t.mock.method(Date,'now',()=>clock()+ahead)
 const settle=async headers=>{await app.drainJobs();const run=await app.scheduled(headers);assert.equal(run.refused,0);await app.drainJobs()}
 const pass=async(ms,headers)=>{await app.drainJobs();ahead+=ms;app.ahead=ahead;await settle(headers)}
 await f.connect()
 await f.adopt()
 await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:'support@example.test'})
 await app.db.prepare("INSERT OR REPLACE INTO email_settings VALUES(?,'Support','support@example.test','support-inbound@example.test',1,1)").bind(project).run()

 // What the owner was mailed since the last look, about conversations.
 let read=0
 const mailed=()=>{const all=app.requests.filter(({url})=>url===resend).map(({body})=>JSON.parse(body)).filter(({to,text})=>[to].flat().includes(email)&&text.includes('Open conversation:')),fresh=all.slice(read);read=all.length;return fresh}
 const {widget_key}=await f.native('/api/identity/projects/'+project)
 const customer=async()=>{
  const {token}=await app.ok('/api/identity/widget/session',{headers:{Origin:app.origin},body:{widgetKey:widget_key,name:'Avery',email:randomUUID()+'@example.test'}})
  const {id}=await app.ok('/api/conversations',{token,body:{projectId:project}})
  return {id,say:async content=>{
   const {revision}=await app.first('SELECT revision FROM conversations WHERE id=?',id)
   assert.equal((await app.ok(`/api/conversations/${id}/messages`,{token,body:{localId:randomUUID(),content,expectedRevision:revision}})).accepted,true)
  }}
 }
 const use=async(name,args)=>{
  if(Date.now()-renewed>minute){await f.renew();renewed=Date.now()}
  const tool='happytohelp.conversations.'+name,version='2026-07-28'
  const {data}=await app.call('/mcp',{token:await f.boundBearer(['list','read','reply','note','assign'].map(item=>'happytohelp.conversations.'+item),context.consent),
   headers:{'Mcp-Method':'tools/call','Mcp-Name':tool,'MCP-Protocol-Version':version,Accept:'application/json, text/event-stream'},
   body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name:tool,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
  assert.ok(data.result,JSON.stringify(data))
  assert.equal(data.result._meta['com.runeditrun/error'],undefined,JSON.stringify(data.result))
  return {answer:data.result.structuredContent,approval:data.result._meta['com.runeditrun/approval']?.id}
 }
 const ticket=async id=>(await use('read',{id})).answer.ticket
 const reply=async(id,content='Open Settings and choose Invoices.')=>{const {revision,last_message_id}=await ticket(id);return use('reply',{id,content,revision,last_message_id,money:'none',idempotency_key:randomUUID()})}
 const yes=async approval=>{
  await f.renew();renewed=Date.now()
  const {token}=await app.ok('/api/identity/login',{body:{email,password}}),headers={Origin:app.origin,Cookie:'h2h_session='+token},path='/agents/api/approvals/'+approval
  const {revision,summary_sha256,yes}=(await app.call(path,{headers})).data.approval
  assert.equal((await app.call(path+'/approve',{headers,body:{revision,summary_sha256,yes}})).data.approval?.state,'executed')
 }

 // An agent that only reads and takes notes answers nobody: the owner hears after a minute, as without one.
 const first=await customer()
 await first.say('Where are my invoices?')
 await use('note',{id:first.id,content:'Asks for invoices.',idempotency_key:randomUUID()})
 await pass(2*minute)
 assert.deepEqual(mailed().map(({subject})=>/^Unread customer messages/.test(subject)),[true])
 // Its first answer waits for the owner. From now on it looks after support.
 const {approval}=await reply(first.id)
 assert.ok(approval)
 const second=await customer()
 await second.say('Can I change my address?')
 const asked=await reply(second.id,'Yes, under Settings.')
 await pass(7*hour)
 assert.equal(mailed().length,0,'nothing before eight hours')
 await pass(hour+minute)
 const [waiting,...others]=mailed()
 assert.equal(others.length,0)
 assert.match(waiting.subject,/^An answer waits for approval/)
 for(const body of [waiting.text,waiting.html]){
  assert.ok(body.includes('waits for your approval'))
  assert.ok(body.includes(`${app.origin}/agents/approvals/${asked.approval}`))
  assert.ok(body.includes('Can I change my address?'))
 }
 await yes(asked.approval)

 // An answer in time settles its message. The reply assigns the ticket to its sponsor, which hands nothing over.
 await second.say('And my name?')
 await pass(2*minute)
 await reply(second.id,'Also under Settings.')
 await pass(9*hour)
 assert.equal((await app.first('SELECT assigned_to FROM conversations WHERE id=?',second.id)).assigned_to,owner.userId)
 assert.equal(mailed().length,0,'an answered message mails nobody')

 // A message no agent has opened reaches the owner after an hour and says so. A look at the queue opens nothing.
 const unseen=await customer()
 await unseen.say('The export fails.')
 await pass(30*minute)
 await use('list',{needs_reply:true})
 await pass(28*minute)
 assert.equal(mailed().length,0,'nothing within the hour')
 await pass(3*minute)
 const [unopened,...twice]=mailed()
 assert.equal(twice.length,0)
 for(const body of [unopened.text,unopened.html])assert.ok(body.includes('No AI agent has opened this conversation')&&body.includes('The export fails.'))
 await ticket(unseen.id)
 await pass(9*hour)
 assert.equal(mailed().length,0,'once for the wait, also when an agent opens it afterwards')

 // Opened and then forgotten reaches the owner after eight hours, once for the wait, and a new wait counts afresh.
 const third=await customer()
 await third.say('Is anybody there?')
 await ticket(third.id)
 await pass(4*hour)
 await third.say('Hello?')
 await ticket(third.id)
 await pass(3*hour+58*minute)
 assert.equal(mailed().length,0,'nothing before eight hours')
 await pass(3*minute)
 const [silent,...more]=mailed()
 assert.equal(more.length,0)
 assert.ok(silent.text.includes('Is anybody there?')&&silent.text.includes('Hello?'))
 for(const body of [silent.text,silent.html])assert.ok(body.includes('An AI agent has opened this conversation'))
 await third.say('Still waiting.')
 await pass(9*hour)
 assert.equal(mailed().length,0,'once for the conversation')
 await reply(third.id,'Sorry for the wait.')
 await third.say('One more thing.')
 // An answer that commits after the mail was chosen stops it at the last check.
 await pass(9*hour,{'x-test-statement':'SELECT actor_role,content FROM messages','x-test-before-statement':
  `INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) SELECT 'late-answer',project_id,id,'late-answer','${owner.userId}','owner','Here it is.',revision+1,updated_at FROM conversations WHERE id='${third.id}'`})
 assert.ok(await app.first("SELECT 1 FROM messages WHERE id='late-answer'"),'the answer went out in between')
 assert.equal(mailed().length,0)

 // An agent that answers nobody for days but comes by still looks after what it opens. Once it stays away, the owner hears at once.
 for(let day=0;day<8;day++){await pass(24*hour);await use('list',{needs_reply:true})}
 mailed()
 const quiet=await customer()
 await quiet.say('A question after a quiet week.')
 await ticket(quiet.id)
 await pass(7*hour)
 assert.equal(mailed().length,0,'opened by an agent whose last reply is old')
 await reply(quiet.id,'Here you are.')
 await pass(8*24*hour)
 const alone=await customer()
 await alone.say('Who is there now?')
 await pass(2*minute)
 const [plain,...extra]=mailed()
 assert.equal(extra.length,0)
 assert.match(plain.text,/^Unread customer messages:/)

 // Handing over, to its own sponsor too, mails that person after a minute as before.
 await second.say('I want to speak to a person.')
 await use('assign',{id:second.id,version:(await ticket(second.id)).ticket_version,user_id:owner.userId,idempotency_key:randomUUID()})
 await pass(2*minute)
 assert.equal(mailed().length,1)

 // Withdrawn access releases what was held, and mail is as without an agent.
 const fourth=await customer()
 await fourth.say('Where is my parcel?')
 await pass(2*minute)
 assert.equal(mailed().length,0)
 await f.revokeConsent(context.consent)
 await settle()
 assert.equal(mailed().length,1)
 await fourth.say('Any news?')
 await pass(2*minute)
 assert.equal(mailed().length,1)
}
