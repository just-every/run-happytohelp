import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'

const read='happytohelp.conversations.read',draft='happytohelp.conversations.draft'
const page='happytohelp.switch_on.read',propose='happytohelp.switch_on.propose',outside='happytohelp.switch_on.outside'

// An owner reads what the manager would have done beside what happened, and recording it reaches no customer, ticket or queue.
export async function switchOnJourney(){
 const f=await sponsorBindingFixture({withTicket:false}),{app,owner,native}=f
 const base=`/api/dashboard/projects/${owner.projectId}/switch-on`
 const call=async(name,args,token)=>{
  const response=await app.call('/mcp',{token:token??await f.bearer([read,draft]),headers:{'Mcp-Method':'tools/call','Mcp-Name':name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28'},
   body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28'}}}})
  const result=response.data?.result
  return result&&!result.isError?result.structuredContent:{refused:result?._meta?.['com.runeditrun/error']?.code??result?.structuredContent?.code??response.data?.error?.data?.code??response.status}
 }
 const record=(name,args,token)=>call(name,{...args,idempotency_key:randomUUID()},token)
 // Everything stored, except the door's own bookkeeping and the table under test.
 const stored=async()=>{
  const names=await app.sql("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'agent_door_%' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE '%_search%' AND name<>'switch_on_turns'"),rows={}
  while(names.length)await Promise.all(names.splice(0,10).map(async({name})=>{rows[name]=await app.sql(`SELECT * FROM "${name}"`)}))
  assert.ok(rows.messages.length&&rows.conversations.length)
  return rows
 }
 try{
  await f.connect();await f.adopt()
  const {widget_key}=await native('/api/identity/projects/'+owner.projectId)
  const customer=async(...messages)=>{
   const {token}=await app.ok('/api/identity/widget/session',{headers:{Origin:app.origin},body:{widgetKey:widget_key}})
   const ticket=await app.ok('/api/conversations',{token,body:{projectId:owner.projectId}});let expectedRevision=0,messageId
   for(const content of messages){const sent=await app.ok(`/api/conversations/${ticket.id}/messages`,{token,body:{localId:randomUUID(),content,expectedRevision}});expectedRevision=sent.revision??expectedRevision+1}
   messageId=(await native(`/api/conversations/${ticket.id}/messages`)).messages.at(-1).id
   return {id:ticket.id,message_id:messageId,token,revision:expectedRevision}
  }
  // The store keeps a quoted help article as a reference. The page and the tool both show its words.
  const words='A synthetic parcel leaves our depot in the morning and arrives within two working days of that.',reply='Hello. '+words+' Reply here if it is late.'
  await native(`/api/knowledge/${owner.projectId}/articles`,{body:{title:'Synthetic delivery',content:words,status:'published'}})
  const answered=await customer('Where is my parcel?')
  await native(`/api/conversations/${answered.id}/messages`,{body:{localId:randomUUID(),content:reply,expectedRevision:answered.revision}})
  assert.match((await app.first("SELECT content FROM messages WHERE conversation_id=? AND actor_role<>'contact'",answered.id)).content,/⟦k:/)
  const burst=await customer('Hello','Can I get a refund for order NS-20?'),quiet=await customer('Please cancel my plan.')

  const waiting=await call(page,{view:'not_looked'})
  assert.deepEqual(waiting.turns.map(turn=>turn.message_id).sort(),[answered,burst,quiet].map(turn=>turn.message_id).sort())
  assert.ok(waiting.turns.every(turn=>!('actual' in turn)))
  assert.equal(waiting.turns.find(turn=>turn.message_id===burst.message_id).customer,'Hello\n\nCan I get a refund for order NS-20?')
  const then=await call(page,{message_id:answered.message_id})
  assert.deepEqual(then.turn.messages.map(message=>message.content),['Where is my parcel?'],'the answer that followed stays out')

  const before=await stored(),sent=app.requests.length
  const need='Say how much I may refund without asking.'
  assert.ok((await record(propose,{id:answered.id,message_id:answered.message_id,would:'reply',reply:'It is on its way and arrives tomorrow.'})).recorded)
  assert.ok((await record(propose,{id:burst.id,message_id:burst.message_id,would:'hold',reply:'Your refund is on its way.',needs:need})).recorded)
  assert.ok((await record(propose,{id:quiet.id,message_id:quiet.message_id,would:'reply',reply:'Your plan is cancelled.'})).recorded)
  assert.ok((await record(outside,{id:quiet.id,message_id:quiet.message_id,state:'answered',text:'Cancelled from our script.'})).recorded)
  assert.deepEqual(await stored(),before,'recording changes no ticket, draft, queue, notification or message')
  assert.equal(app.requests.length,sent)
  const transcript=await app.ok(`/api/conversations/${burst.id}/messages`,{token:burst.token})
  assert.ok(!JSON.stringify(transcript).includes('Your refund is on its way.'))

  const report=await native(base),turn=target=>report.turns.find(row=>row.message_id===target.message_id)
  assert.deepEqual(report.totals,{turns:3,looked_at:3,reply:2,act:0,hold:1,none:0,here:1,outside:1,not_answered:0,unknown:1,reply_here:1,reply_outside:1,reply_unknown:0,needs:1})
  assert.deepEqual(report.needs,[{text:need,count:1}])
  assert.deepEqual([turn(answered).actual.state,turn(answered).actual.reply.text,turn(answered).actual.reply.by],['answered_here',reply,'staff'])
  assert.equal((await call(page,{})).turns.find(row=>row.message_id===answered.message_id).actual.reply.text,reply)
  assert.equal(turn(answered).actual.reply.email.state,'not_configured','a reply saved while sending is off is never shown as emailed')
  assert.equal(turn(burst).actual.state,'unknown')
  assert.equal(turn(quiet).actual.outside.text,'Cancelled from our script.')

  // Beside what would have been sent stands where its details are written down, only for a proposal and up to that message.
  await record(propose,{id:burst.id,message_id:burst.message_id,would:'hold',reply:'We refunded order NS-20 with 12.50 EUR.',needs:need})
  const sources=(await native(`${base}/${burst.message_id}/sources`)).items
  assert.deepEqual(sources.map(item=>[item.kind,item.state]),[['refund','none'],['number','customer_only'],['amount','none']])
  assert.equal((await app.request(`${base}/${burst.message_id}/sources`,{token:burst.token})).status,403)

  // The owner's own mark stands over the manager's, and he can take it back.
  const mark=state=>native(`${base}/${burst.message_id}/outside`,{method:'PUT',body:{state}})
  await mark('not_answered')
  assert.equal((await record(outside,{id:burst.id,message_id:burst.message_id,state:'answered'})).refused,'not_recorded')
  assert.equal((await native(base)).totals.not_answered,1)
  await mark(null)
  assert.equal((await native(base)).totals.unknown,1)

  // The customer writes again after an answer HappyToHelp never saw: both messages stand, each with its own outcome.
  const again=await app.ok(`/api/conversations/${quiet.id}/messages`,{token:quiet.token,body:{localId:randomUUID(),content:'Thanks. When does it end?',expectedRevision:quiet.revision}})
  assert.ok(again.accepted)
  await app.sql('DELETE FROM switch_on_turns WHERE message_id=?',quiet.message_id)
  assert.ok((await record(outside,{id:quiet.id,message_id:quiet.message_id,state:'answered'})).recorded)
  // A later import adds a message without touching its ticket's date, and an older reply that answers nothing here.
  const day=86400000,late=await customer('Is the blue one back?')
  await app.sql("INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) VALUES('older-reply',?,?,'import:older','import:zendesk:1','operator','An older answer.',?,?)",owner.projectId,late.id,late.revision+1,Date.now()-day)
  await app.sql('UPDATE conversations SET updated_at=? WHERE id=?',Date.now()-60*day,late.id)
  const rest=(await native(base+'?view=not_looked')).turns
  assert.deepEqual(rest.map(row=>[row.customer,row.actual.state]).sort(),[['Is the blue one back?','unknown'],['Please cancel my plan.','answered_outside'],['Thanks. When does it end?','unknown']])

  // A dry run over the old service's history reaches nobody: beside its own kept record every stored row stays as it was.
  const dryRun='happytohelp.switch_on.dry_run',date=at=>new Date(at).toISOString().slice(0,10),period={from:date(Date.now()-day),to:date(Date.now()+2*day)}
  const old={id:'c-1',conversation:'9001',at:new Date().toISOString(),customer:'Is the synthetic lamp in stock?',old:{text:'Yes, three are left.'},would:'reply',reply:'We will look into it.',better:'old',note:'The old answer settled it.'}
  const kept=await stored(),reached=app.requests.length
  const run=await record(dryRun,{...period,verdicts:[{message_id:answered.message_id,better:'same',seconds:60}],events:[old,{...old,id:'c-2',conversation:'9002',old:null,better:undefined},
   // Leaving a message alone, a phone call and "nobody can tell" are judgements like any other.
   {...old,id:'c-3',conversation:'9003',title:'Left alone',old:null,would:'none',reply:undefined,better:'same'},{...old,id:'c-4',conversation:'9004',title:'Please ring me',old:{did:'Rang the customer.'},would:'hold',better:'unknown'},
   {...old,id:'c-5',conversation:'9005',title:'Money back',channel:'chat',reply:'You get it back today.',ask_owner:'It gives a refund.',better:'same'}]})
  assert.deepEqual([run.basis,run.cases,run.examples.map(item=>[item.title,item.better]).sort()],['replay',5,[['Is the synthetic lamp in stock?','old'],['Money back','same'],['Please ring me','unknown'],['Left alone','same'],[turn(answered).subject||'Where is my parcel?','same']].sort()],JSON.stringify(run))
  assert.deepEqual([run.examples[0].better,run.examples.find(item=>item.better==='unknown').old],['old','Done without writing: Rang the customer.'])
  assert.match(run.headline,/worse in 1, .* In 1 more nobody can tell\./)
  // The minute a reply took to write is never set against a customer's wait.
  assert.deepEqual(run.measures.filter(item=>/wait for the answer/.test(item.label)).map(item=>[item.new,item.better]),[[null,null]],JSON.stringify(run.measures))
  assert.ok(run.not_compared.some(line=>/How long customers would have waited here cannot be shown.*1 min to write/.test(line)),JSON.stringify(run.not_compared))
  // What is handed to a person is no answer, and the owner's permission today decides the rest.
  assert.deepEqual(run.measures.filter(item=>/yes|person|nobody asked/i.test(item.label)).map(item=>item.new),[3,1,1],JSON.stringify(run.measures))
  assert.match(run.headline,/^Of \d+ customer messages, 4 could be compared fairly: HappyToHelp was worse in 1.*answered 3 itself.* and handed 1 to a person\.$/)
  const {h2h_agent_operations:operations,...untouched}=await stored(),{h2h_agent_operations:earlier,...same}=kept
  assert.deepEqual(untouched,same,'a dry run changes no ticket, customer, draft, queue, notification, outbox or report row')
  assert.equal(operations.length,earlier.length+1)
  assert.equal(app.requests.length,reached)
  const runPath=`${base}/runs/${new URL(run.url).searchParams.get('run')}`,pairs=await native(runPath)
  assert.deepEqual(pairs.cases.map(item=>item.reason).sort(),[null,null,null,null,null,'not_answered','unknown'].sort())
  const asks=pairs.cases.find(item=>item.key==='c-5')
  assert.deepEqual([asks.leaves,asks.channel,asks.ask_owner],['waits','widget','It gives a refund.'],'a reply that gives something away waits, and the owner reads why')
  assert.equal((await app.request(runPath,{token:burst.token})).status,403)

  // What HappyToHelp itself does with a message counts, whatever the manager wrote: mail it shows to nobody is an answer lost.
  const mail=(id,minutes,more)=>({...old,id,conversation:id,at:new Date(Date.now()-minutes*60000).toISOString(),title:'Synthetic '+id,customer:'A synthetic question about '+id+'?',from:'asker@example.test',headers:[],old:{text:'Yes.'},better:'same',...more})
  const filed=await record(dryRun,{...period,events:[mail('m-1',50,{old:{text:'Yes.',at:new Date(Date.now()-20*60000).toISOString()},states:[{status:'solved',at:new Date(Date.now()-20*60000).toISOString()}]}),mail('m-2',40),
   mail('m-3',30,{conversation:'m-1',customer:'On Monday, Synthetic Help <help@example.test> wrote:\n> Which colour?\n\nBlue, please.'}),mail('m-4',15,{from:'other@example.test',headers:[{name:'X-Spam-Flag',value:'YES'}]}),
   mail('m-5',10,{from:'third@example.test',title:'Please ring me',customer:'',old:{did:'Rang them.'}})]})
  assert.deepEqual(filed.messages?.map(item=>[item.id,item.lands,item.with??null,item.mail.map(({kind})=>kind)]),[['m-1','new',null,['received']],['m-2','joined','m-1',['solved']],['m-3','refused',null,[]],['m-4','held',null,[]],['m-5','refused',null,[]]],JSON.stringify(filed))
  assert.match(filed.headline,/worse in 3.* 3 that your old service answered, HappyToHelp would have shown to nobody\.$/)
  assert.deepEqual((await native(`${base}/runs/${new URL(filed.url).searchParams.get('run')}`)).cases.filter(item=>item.filing).map(item=>[item.key,item.better,item.leaves]),[['m-5','old','unseen'],['m-4','old','unseen'],['m-3','old','unseen'],['m-2','same','waits'],['m-1','same','waits']])

  // Customers, other workspaces, narrower grants and Pause stay out.
  assert.equal((await app.request(base,{token:burst.token})).status,403)
  const other=await app.seedWorkspace('elsewhere')
  assert.equal((await app.request(base,{token:other.tokens.owner})).status,403)
  assert.deepEqual((await app.ok(`/api/dashboard/projects/${other.projectId}/switch-on`,{token:other.tokens.owner})).turns,[])
  assert.equal((await app.request(`/api/dashboard/projects/${other.projectId}/switch-on/${burst.message_id}/sources`,{token:other.tokens.owner})).status,404)
  assert.equal((await app.request(`/api/dashboard/projects/${other.projectId}/switch-on/${burst.message_id}/outside`,{token:other.tokens.owner,method:'PUT',body:{state:'answered'}})).status,404)
  assert.equal((await record(propose,{id:quiet.id,message_id:burst.message_id,would:'none'})).refused,'not_recorded')
  assert.equal((await record(propose,{id:burst.id,message_id:burst.message_id,would:'none'},await f.bearer([read]))).refused,'insufficient_scope')
  await f.setPaused(true)
  assert.ok((await record(propose,{id:burst.id,message_id:burst.message_id,would:'none'})).refused)
  await f.setPaused(false)

  // Erasing the customer removes what was recorded about them.
  const {contact_id}=await app.first('SELECT contact_id FROM conversations WHERE id=?',burst.id)
  await app.ok(`/api/management/projects/${owner.projectId}/contacts/${contact_id}/erase`,{headers:{Origin:app.origin,Cookie:`h2h_session=${owner.token}`},body:{}})
  assert.deepEqual((await app.sql('SELECT message_id FROM switch_on_turns')).map(row=>row.message_id).sort(),[answered.message_id,quiet.message_id].sort())
  // Nobody can tell whose words a dry run was given, so they go with any customer. What was judged of the others stays.
  assert.deepEqual((await native(runPath)).cases.map(item=>[item.key,item.better]),[[answered.message_id,'same']])
  for(const table of ['h2h_agent_operations','agent_door_calls'])assert.ok(!JSON.stringify(await app.sql(`SELECT * FROM ${table}`)).includes('synthetic lamp'))
 }finally{await app.close()}
}
