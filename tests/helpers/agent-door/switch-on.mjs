import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {confirmNoDelivery,seedMigratedRequest} from './native-draft-fixtures.mjs'
import {message} from '../email/app.mjs'
import {connectZendesk} from '../../outside-desk/kept-desk.mjs'
import {playedZendesk} from '../../outside-desk/played-zendesk.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const read='happytohelp.conversations.read',draft='happytohelp.conversations.draft'
const page='happytohelp.switch_on.read',propose='happytohelp.switch_on.propose',outside='happytohelp.switch_on.outside',compare='happytohelp.switch_on.compare',dryRun='happytohelp.switch_on.dry_run'

function switchOnClient(f){
 const {app}=f
 const call=async(name,args,token)=>{
  const response=await app.call('/mcp',{token:token??await f.bearer([read,draft]),headers:{'Mcp-Method':'tools/call','Mcp-Name':name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28'},
   body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28'}}}})
  const result=response.data?.result
  return result&&!result.isError?result.structuredContent:{refused:result?._meta?.['com.runeditrun/error']?.code??result?.structuredContent?.code??response.data?.error?.data?.code??response.status}
 }
 const record=(name,args,token)=>call(name,{...args,idempotency_key:randomUUID()},token)
 return {call,record}
}

// An owner reads what the manager would have done beside what happened, and recording it reaches no customer, ticket or queue.
export async function switchOnJourney(){
 await comparisonJourney()
 const f=await sponsorBindingFixture({withTicket:false}),{app,owner,native}=f
 const base=`/api/dashboard/projects/${owner.projectId}/switch-on`
 const {call,record}=switchOnClient(f)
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
  assert.ok(waiting.turns.every(turn=>Object.keys(turn).sort().join()==='conversation_id,created_at,created_at_iso,message_id'),'the queue gives away no later words')
  const reads=await f.bearer([read,draft,'happytohelp.articles.read'])
  const then=await call(page,{message_id:answered.message_id},reads)
  assert.deepEqual(then.turn.messages.map(message=>message.content),['Where is my parcel?'],'the answer that followed stays out')
  // What the company knew by then: its answers to others and its articles, as they were before this message.
  assert.deepEqual([then.turn.known.earlier_answers,then.turn.known.articles.map(article=>article.title)],[[],['Synthetic delivery']])
  assert.deepEqual((await call(page,{message_id:answered.message_id})).turn.known.not_looked_in,['articles'])
  const similar=await customer('Where is my parcel now?'),{created_at:asked}=await app.first('SELECT created_at FROM messages WHERE id=?',similar.message_id)
  assert.deepEqual((await call(page,{message_id:similar.message_id},reads)).turn.known.earlier_answers.map(item=>[item.customer,item.answer]),[['Where is my parcel?',reply]])
  await app.sql("UPDATE messages SET created_at=? WHERE conversation_id=? AND actor_role<>'contact'",asked+1,answered.id)
  await app.sql('UPDATE knowledge_article_history SET created_at=?',asked+1)
  const {known}=(await call(page,{message_id:similar.message_id},reads)).turn
  assert.deepEqual([known.earlier_answers,known.articles,known.articles_written_since],[[],[],1],'nothing later than the message')
  await app.sql('UPDATE messages SET created_at=? WHERE conversation_id=?',asked-100*86400000,similar.id)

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
  assert.deepEqual(report.totals,{turns:3,looked_at:3,reply:2,act:0,hold:1,none:0,here:1,outside:1,not_answered:0,unknown:1,reply_here:1,reply_outside:1,reply_unknown:0,needs:1,
   hold_owner:1,hold_both:0,hold_action_only:0,hold_unspecified:0,hold_draft:1,
   well:0,different:0,wrong:0,to_compare:2,money:0,money_wrong:0,no_answer:0,rewritten:0,left_out:0,better_old:0,better_new:0,better_same:0,nobody_can_tell:0,not_judged:3})
  assert.deepEqual(report.needs,[{text:need,count:1}])
  assert.deepEqual([turn(answered).actual.state,turn(answered).actual.reply.text,turn(answered).actual.reply.by],['answered_here',reply,'staff'])
  assert.equal((await call(page,{})).turns.find(row=>row.message_id===answered.message_id).actual.reply.text,reply)
  assert.equal(turn(answered).actual.reply.email.state,'not_configured','a reply saved while sending is off is never shown as emailed')
  assert.equal(turn(burst).actual.state,'unknown')
  assert.equal(turn(quiet).actual.outside.text,'Cancelled from our script.')

  // The owner reads the worst first, and money the team never mentioned stands out whatever the manager says of it.
  const judge=(target,verdict,why='It says the same.')=>record(compare,{id:target.id,message_id:target.message_id,verdict,why})
  assert.equal((await judge(burst,'well')).refused,'nothing_to_compare','what waits for the owner is not compared')
  assert.equal((await judge(quiet,'well',' ')).refused,'invalid_arguments')
  assert.ok((await judge(quiet,'wrong','It was not cancelled.')).recorded)
  await record(propose,{id:answered.id,message_id:answered.message_id,would:'reply',reply:'It comes tomorrow, and you get 5 EUR back.'})
  assert.ok((await judge(answered,'well')).recorded)
  const judged=await native(base)
  assert.deepEqual(judged.turns.map(row=>[row.message_id,row.compared&&[row.compared.verdict,row.compared.money],row.manager.rewritten]),
   [[quiet.message_id,['wrong',false],false],[answered.message_id,['well',true],true],[burst.message_id,null,false]])
  assert.deepEqual([judged.totals.well,judged.totals.wrong,judged.totals.to_compare,judged.totals.money,judged.totals.money_wrong],[1,1,0,1,0])
  // The same answers and verdicts, summed up for a report. It repeats no customer's words, keeps nothing and sends nothing.
  const kept=await stored(),reached=app.requests.length,sum=await call(dryRun,{days:14},await f.bearer([read]))
  assert.deepEqual([sum.basis,sum.cases,sum.examples.map(item=>[item.better,item.note,item.new])],
   ['replay',3,[['old','It was not cancelled.','Would have replied'],['same','It says the same.','Would have replied']]],JSON.stringify(sum))
  assert.ok(sum.examples[0].url.endsWith(`/projects/${owner.projectId}/switch-on?days=14&view=wrong#turn-${quiet.message_id}`))
  for(const said of ['Please cancel my plan.','It comes tomorrow','Cancelled from our script.'])assert.ok(!JSON.stringify(sum).includes(said),said)
  // One names money and one waits for the owner already. The page and the tool count alike.
  const goes=async()=>{
   const on=await native(base+'/on?days=14'),{measures}=await call(dryRun,{days:14},await f.bearer([read])),measured=start=>measures.find(item=>item.label.startsWith(start)).new
   assert.deepEqual([measured('Replies that go out'),measured('Answers that wait')],[String(on.by_itself),String(on.waits)])
   return [on.permission,on.by_itself,on.waits,on.money,on.no_reply,on.team.answers]
  }
  assert.deepEqual(await goes(),['blocked',0,3,1,0,1])
  assert.deepEqual(await stored(),kept,'summing up changes no ticket, draft, queue, notification or message')
  assert.equal(app.requests.length,reached)
  await f.advanceRevision(autonomousPolicy())
  assert.deepEqual(await goes(),['first_reply_asks',1,2,1,0,1])
  // An answer that speaks of money without a new sum goes, and both say that the manager would be asked about it once more. It waits
  // where the policy holds every mention of money.
  await record(propose,{id:answered.id,message_id:answered.message_id,would:'reply',reply:'Open the payment and press Refund.'})
  const asks=async()=>[(await native(base+'/on?days=14')).money_asked,(await call(dryRun,{days:14},await f.bearer([read]))).not_compared.some(line=>line.startsWith('1 reply that goes out without a yes speaks of money.'))]
  assert.deepEqual(await goes(),['first_reply_asks',2,1,0,0,1])
  assert.deepEqual(await asks(),[1,true])
  const strict=autonomousPolicy();strict.rules.push({id:'money-words',class:'money',do:'approval',seed:'happytohelp',approver:['role:owner'],wait:'P30D'})
  await f.advanceRevision(strict)
  assert.deepEqual(await goes(),['first_reply_asks',1,2,1,0,1])
  assert.deepEqual([(await native(base+'/on?days=14')).mentions_held,...await asks()],[true,0,false])
  await f.advanceRevision(autonomousPolicy())
  // Another answer has no verdict yet.
  await record(propose,{id:answered.id,message_id:answered.message_id,would:'reply',reply:'It is on its way and arrives tomorrow.'})
  assert.deepEqual((await call(page,{view:'to_compare'})).turns.map(row=>row.message_id),[answered.message_id])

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

  // Who is not a customer today is left out and counted apart. Only a grant for people says who wrote.
  assert.equal((await record(propose,{id:late.id,message_id:late.message_id,would:'left_out'})).refused,'invalid_arguments')
  assert.ok((await record(propose,{id:late.id,message_id:late.message_id,would:'left_out',action:'Not in the list of 22 December.'})).recorded)
  const {contact_id:writer}=await app.first('SELECT contact_id FROM conversations WHERE id=?',late.id),queued=(await call(page,{view:'left_out'},await f.bearer([read,'happytohelp.people.read']))).turns
  assert.deepEqual(queued.map(row=>[row.message_id,row.requester.id,row.left_out,row.customer]),[[late.message_id,writer,'Not in the list of 22 December.',undefined]])
  assert.equal((await call(page,{view:'left_out'})).turns[0].requester,undefined)
  // One already written can be left out later. Back in, it still counts as written again.
  const people=await f.bearer([read,'happytohelp.people.read']),written=(await call(page,{},people)).turns.find(row=>row.message_id===answered.message_id)
  assert.deepEqual([written.manager.would,typeof written.requester.id],['reply','string'])
  for(const [would,more] of [['left_out',{action:'Not in the list.'}],['reply',{reply:'It is on its way.',action:'Check the parcel with staff.'}]])assert.ok((await record(propose,{id:answered.id,message_id:answered.message_id,would,...more})).recorded)
  assert.equal((await native(base)).turns.find(row=>row.message_id===answered.message_id).manager.rewritten,true)
  const without=await native(base+'?view=not_looked')
  assert.deepEqual([without.turns.length,without.totals.left_out,without.totals.none],[2,1,0])

  // Whoever judges an answer sees what the customer had already been told.
  await app.ok(`/api/conversations/${answered.id}/messages`,{token:answered.token,body:{localId:randomUUID(),content:'And who brings it?',expectedRevision:answered.revision+1}})
  assert.deepEqual((await native(base+'?view=not_looked')).turns.filter(row=>row.conversation_id===answered.id).map(row=>[row.customer,row.before]),[['And who brings it?',reply]])

  // What HappyToHelp itself would have done with imported mail stands beside each message, for the owner and for the agent alike.
  const start=Date.now()-5*day,minute=60000,old=async(id,subject,events)=>{
   await app.sql("INSERT INTO conversations(id,project_id,contact_id,requester_id,channel,status_id,status_category,subject,revision,last_message_id,created_at,updated_at,resolved_at) VALUES(?,?,?,?,'email','solved','solved',?,?,?,?,?,?)",id,owner.projectId,events[0][1],events[0][1],subject,events.length,`${id}-${events.length}`,start,start+9*60*minute,start+9*60*minute)
   for(const [index,[after,who,content]] of events.entries())await app.sql('INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) VALUES(?,?,?,?,?,?,?,?,?)',`${id}-${index+1}`,owner.projectId,id,`import:${id}-${index}`,who??'import:zendesk:9',who?'contact':'operator',content,index+1,start+after*minute)
   await app.sql("INSERT INTO move_in_conversations(conversation_id,project_id,vendor,source_id,subject,source_state,source_channel) VALUES(?,?,'zendesk',?,?,'solved','email')",id,owner.projectId,id,subject)
  }
  for(const [id,name] of [['old-robin','Robin'],['old-sasha','Sasha'],['old-noor','Noor']])await app.sql('INSERT INTO contacts(id,project_id,name,email,external_id,created_at) VALUES(?,?,?,?,?,?)',id,owner.projectId,name,`${name.toLowerCase()}@customer.example`,`import:zendesk:${id}`,start)
  await old('old-colour','Frame colour',[[0,'old-robin','Which colours do the frames come in?'],[60,null,'Blue and green.']])
  await old('old-parcel','Stop my parcel',[[20,'old-robin','Please stop the parcel, the address is wrong.'],[300,null,'It is stopped.'],[400,'old-sasha','Send it to me instead.'],[460,null,'Done.']])
  await old('old-size','The wrong size',[[0,'old-noor','My frame is too small.'],[10,null,'Which size do you need?'],[200,'old-noor','Medium, please.'],[210,null,'It is on its way.']])
  await old('old-hours','Opening hours',[[20,'old-noor','Are you open on Sunday?'],[30,null,'No, from Monday.']])
  const untouched=await stored(),reached2=app.requests.length,itself=await native(base+'?view=not_looked'),mine=id=>itself.turns.find(row=>row.message_id===id).happytohelp
  assert.deepEqual(['old-colour-1','old-parcel-1','old-parcel-3'].map(id=>[mine(id).lands,mine(id).with?.message_id??null]),[['new',null],['joined','old-colour-1'],['held',null]])
  assert.deepEqual(['old-colour-1','old-parcel-1','old-parcel-3'].map(id=>mine(id).mail.map(mail=>mail.kind)),[['received','answer'],['answer'],[]],'the answer about the colour does not say that the parcel is solved')
  assert.ok(mine('old-parcel-1').notes.some(note=>note.includes('the ticket stays open')))
  assert.deepEqual(mine('old-parcel-3').told.map(told=>told.why),['held'])
  assert.deepEqual((await call(page,{message_id:'old-parcel-3'})).turn.messages.map(message=>message.another_person),[undefined,undefined,true],'whoever answers sees that somebody else wrote')
  assert.equal(itself.turns.find(row=>row.conversation_id===quiet.id).happytohelp,null,'a message that came in here has its own ticket to show')
  assert.deepEqual([itself.happytohelp.totals.messages,itself.happytohelp.totals.together,itself.happytohelp.totals.held,itself.happytohelp.totals.solved_early],[6,2,1,1])
  assert.deepEqual(['old-size-1','old-size-3','old-hours-1'].map(id=>mine(id).notes.some(note=>note.includes('before your team was done with this one'))),[true,false,false],'a question back to the customer does not finish a matter')
  assert.ok((await call(page,{view:'not_looked'})).turns.every(turn=>!('happytohelp' in turn)),'the queue does not give it away')
  await record(propose,{id:'old-parcel',message_id:'old-parcel-1',would:'hold',needs:need})
  // The agent's copy writes each time out as well.
  const agents=JSON.parse(JSON.stringify((await call(page,{})).turns.find(row=>row.message_id==='old-parcel-1').happytohelp,(name,value)=>name==='at_iso'?undefined:value))
  assert.deepEqual(agents,mine('old-parcel-1'))
  assert.equal((await call(dryRun,{days:14},await f.bearer([read]))).measures.find(item=>item.label.startsWith('Solved with that other')).new,'1')
  // The two services as a whole: also a message that waits for the owner is judged, and the old service's wins come first.
  const serve=(id,message_id,better,more={})=>record(compare,{id,message_id,better,why:'The parcel leaves while the ticket reads solved.',...more})
  assert.equal((await record(compare,{id:'old-parcel',message_id:'old-parcel-1',why:'Neither.'})).refused,'invalid_arguments')
  assert.equal((await serve('old-parcel','old-parcel-1','old',{verdict:'well'})).refused,'nothing_to_compare')
  assert.equal((await serve('old-colour','old-colour-1','old')).refused,'nothing_to_compare')
  assert.ok((await serve('old-parcel','old-parcel-1','old')).recorded)
  assert.ok((await serve(answered.id,answered.message_id,'same',{verdict:'well',why:'It says the same.'})).recorded)
  const served=await native(base),first=(await call(page,{view:'better_old'})).turns
  assert.deepEqual([served.totals.better_old,served.totals.better_same,served.totals.better_new,served.totals.not_judged,served.totals.well],[1,1,0,served.totals.looked_at-2,1])
  assert.deepEqual([served.turns[0].message_id,first.map(row=>[row.message_id,row.compared])],['old-parcel-1',[['old-parcel-1',{verdict:null,better:'old',why:'The parcel leaves while the ticket reads solved.',money:false}]]])
  // The saved public answer here was graded. A second outside mark is independent.
  const duplicate={id:answered.id,message_id:answered.message_id,state:'answered',text:'Followed up in the other desk.'}
  assert.ok((await record(outside,duplicate)).recorded)
  await native(`${base}/${answered.message_id}/outside`,{method:'PUT',body:{state:null}})
  const unchanged=(await call(page,{view:'better_same'})).turns[0]
  assert.deepEqual([unchanged.message_id,unchanged.actual.reply.text,unchanged.actual.outside,unchanged.compared.verdict],[answered.message_id,reply,null,'well'])
  const whole=await call(dryRun,{days:14},await f.bearer([read]))
  assert.deepEqual([whole.examples[0].better,whole.examples[0].note,whole.examples[0].new],['old','The parcel leaves while the ticket reads solved.','Would have held the message for owner input. No reply drafted.'])
  assert.ok(whole.headline.includes('Mail the old service had set aside as spam is not among them.'),whole.headline)
  // What nobody can know is an answer of its own, never a guess or a silence.
  await record(propose,{id:'old-parcel',message_id:'old-parcel-3',would:'hold'})
  assert.ok((await serve('old-parcel','old-parcel-3','unknown',{why:'It hangs on how soon somebody looks in Suspended mail.'})).recorded)
  const unsure=await call(dryRun,{days:14},await f.bearer([read]))
  assert.deepEqual([unsure.examples[1].better,unsure.examples[1].note],[null,'Nobody can tell: It hangs on how soon somebody looks in Suspended mail.'])
  assert.ok(unsure.headline.includes('the old service served 1 better, for 1 nobody can tell, HappyToHelp would have served 0 better'),unsure.headline)
  // A hold with neither reason nor draft identifies nobody. Neither hold without a draft adds an answer.
  assert.equal(unsure.examples[1].new,'Would have held the message with no reason recorded. No reply drafted.')
  const {handed,waits,by_itself}=await native(base+'/on?days=14'),counted=start=>unsure.measures.find(item=>item.label.startsWith(start)).new
  assert.deepEqual([handed,counted('Holds without a proposed reply'),counted('Answers that wait'),counted('Has an answer')],[2,'2',String(waits),String(waits+by_itself)])
  assert.deepEqual((await call(page,{view:'nobody_can_tell'})).turns.map(row=>row.message_id),['old-parcel-3'])
  // The proposed words and a private question identify no decision maker. Only needs does.
  await app.takeJobs() // Discard jobs from the earlier ticket activity.
  const action='Ask staff privately about the owner of parcel Q7.',draftText='We can check parcel Q7.'
  const held=({id,message_id},fields)=>record(propose,{id,message_id,would:'hold',...fields})
  assert.ok((await record(outside,{id:quiet.id,message_id:quiet.message_id,state:'answered',text:'We checked.'})).recorded)
  for(const [fields,flags] of [[{reply:draftText},{owner:false,action:false,draft:true}],[{action},{owner:false,action:true,draft:false}]]){
   assert.ok((await held(quiet,fields)).recorded)
   assert.deepEqual((await native(base+'?view=hold')).turns.find(row=>row.message_id===quiet.message_id).manager.hold,flags)
  }
  assert.ok((await held(quiet,{action,reply:draftText})).recorded)
  assert.equal((await judge(quiet,'well')).refused,'nothing_to_compare')
  assert.ok((await serve(quiet.id,quiet.message_id,'same')).recorded)
  for(const fields of [{needs:need,action},{action,needs:need}]){
   assert.ok((await held(burst,{...fields,reply:draftText})).recorded)
   const mixed=(await call(page,{view:'needs'})).turns.find(row=>row.message_id===burst.message_id).manager
   assert.deepEqual([mixed.needs,mixed.action,mixed.hold],[need,action,{owner:true,action:true,draft:true}])
  }
  assert.ok((await serve(burst.id,burst.message_id,'same')).recorded)
  const saved=()=>app.sql('SELECT * FROM switch_on_turns ORDER BY message_id'),proposals=await saved()
  assert.equal((await held({id:burst.id,message_id:quiet.message_id},{needs:need})).refused,'not_recorded')
  assert.deepEqual(await app.takeJobs(),[])
  await app.configure({})
  const ownerHolds=await native(base+'?view=hold'),agentHolds=await call(page,{view:'hold'},await f.bearer([read]))
  const on=await native(base+'/on'),replay=await call(dryRun,{},await f.bearer([read]))
  const counts=t=>[t.hold_owner,t.hold_both,t.hold_action_only,t.hold_unspecified,t.hold_draft]
  for(const report of [ownerHolds,agentHolds]){
   assert.equal(report.turns.length,4)
   assert.deepEqual([report.totals.hold,report.totals.reply,report.totals.to_compare,report.needs],[4,1,0,[{text:need,count:2}]])
   assert.deepEqual(counts(report.totals),[2,1,1,1,2])
   assert.deepEqual(Object.fromEntries(report.turns.map(row=>[row.message_id,row.manager.hold])),{
    [quiet.message_id]:{owner:false,action:true,draft:true},[burst.message_id]:{owner:true,action:true,draft:true},
    'old-parcel-1':{owner:true,action:false,draft:false},'old-parcel-3':{owner:false,action:false,draft:false}})
  }
  assert.deepEqual((await call(page,{view:'needs'})).turns.map(row=>row.message_id).sort(),[burst.message_id,'old-parcel-1'].sort())
  assert.deepEqual(counts(on),[2,1,1,1,2])
  assert.equal(on.hold_without_draft,on.handed)
  assert.deepEqual([on.by_itself,on.waits,on.handed,on.no_reply,replay.cases,replay.examples.length],[1,2,2,0,5,5])
  const example=target=>replay.examples.find(item=>item.url.endsWith('#turn-'+target.message_id)).new
  assert.equal(example(answered),'Would have replied')
  assert.equal(example(quiet),'Would have held the message with an action or reason recorded. Proposed reply included.')
  assert.equal(example(burst),'Would have held the message for owner input, with an action or reason also recorded. Proposed reply included.')
  assert.deepEqual(['Holds needing owner','Of those, also','Holds with an action','Holds with no reason','Holds with a proposed'].map(start=>replay.measures.find(item=>item.label.startsWith(start)).new),['2','1','1','1','2'])
  const visitor=await app.ok(`/api/conversations/${quiet.id}/messages`,{token:quiet.token})
  for(const text of [need,action,draftText])assert.ok(!JSON.stringify([replay,on,visitor]).includes(text))
  assert.deepEqual(await app.takeJobs(),[])
  assert.deepEqual(await saved(),proposals,'a refused replacement and replay leave every proposal and judgement intact')
  assert.deepEqual(await stored(),untouched,'working it out changes no ticket, queue, notification or message')
  assert.equal(app.requests.length,reached2)

  // The same mail, once imported and once received: what was foretold is what happens.
  const quote='On Mon, 2 Feb 2026 at 10:00, Northwind wrote:\n> Your parcel is on its way.',inbox='help@desk.example.test'
  const filed='--b\r\nContent-Type: text/plain\r\n\r\n\r\n--b\r\nContent-Type: text/plain\r\nContent-Disposition: attachment; filename=damage.txt\r\n\r\nphoto\r\n--b--'
  await app.sql("INSERT OR REPLACE INTO email_settings VALUES(?,'Desk','desk@desk.example.test',?,1,1)",owner.projectId,inbox)
  const alike=[
   {who:'file',subject:'',text:'',file:true,lands:'new'},{who:'title',subject:'Are you open on Sunday?',text:'',lands:'new'},
   {who:'nothing',subject:'',text:'',lands:'held',reason:'message_empty'},{who:'quote',subject:'Re: Your parcel',text:quote,lands:'held',reason:'message_empty'},
   {who:'person',subject:'Invoice from May is wrong',text:'Please correct it.',lands:'new'},{who:'invoices',subject:'Invoice from Northwind',text:'Total 40.00.',lands:'new',program:true},
   // An import keeps no return address, so this one looks like a person's there.
   {who:'billing.office',subject:'Invoice from Northwind',text:'Total 40.00.',lands:'new',envelope:'bounces@mailer.example.test',program:true,hidden:true},
  ]
  for(const {who,subject,text,file} of alike){
   await app.sql('INSERT INTO contacts(id,project_id,name,email,external_id,created_at) VALUES(?,?,?,?,?,?)','old-'+who,owner.projectId,who,who==='person'?null:`${who}@customer.example`,'import:zendesk:'+who,start)
   await old('was-'+who,subject,[[0,'old-'+who,text]])
   if(file)await app.sql("INSERT INTO media(id,project_id,conversation_id,uploaded_by,object_key,filename,content_type,size,message_id,created_at) VALUES('was-file',?,'was-file','old-file','was-file','damage.txt','text/plain',5,'was-file-1',?)",owner.projectId,start)
  }
  const foretold=await native(base+'?view=not_looked')
  assert.ok(foretold.happytohelp.limits.some(limit=>limit.includes('return address')))
  for(const {who,subject,text,file,lands,reason,envelope,program=false,hidden=false} of alike){
   const from=who+'@buyers.example.test',id=randomUUID()+'@buyers.example.test',said=foretold.turns.find(row=>row.message_id===`was-${who}-1`).happytohelp
   const mail=file?message({id,to:inbox,from,subject,type:'multipart/mixed; boundary=b',text:filed}):message({id,to:inbox,from,subject,text})
   assert.equal((await app.email(mail,{from:envelope??from,to:inbox,direct:true})).status,200,who)
   const real=await app.first("SELECT i.message_id,json_array_length(i.evidence_json,'$.reasons') marks,(SELECT s.reason FROM suspended_emails s WHERE s.receipt_id=i.id) reason FROM inbound_emails i WHERE json_extract(i.evidence_json,'$.header_from')=?",from)
   assert.deepEqual([real.message_id?'new':'held',real.reason??undefined,real.marks>0],[lands,reason,program],who)
   assert.deepEqual([said.lands,said.notes.some(note=>note.includes('says nothing of its own')),said.notes.some(note=>note.includes('for a program’s'))],[lands,reason==='message_empty',program&&!hidden],who)
  }

  // Customers, other workspaces, narrower grants and Pause stay out.
  assert.equal((await app.request(base,{token:burst.token})).status,403)
  const other=await app.seedWorkspace('elsewhere')
  assert.equal((await app.request(base,{token:other.tokens.owner})).status,403)
  assert.equal((await app.request(base+'/on',{token:burst.token})).status,403)
  assert.equal((await app.request(base+'/on',{token:other.tokens.owner})).status,403)
  assert.equal((await app.ok(`/api/dashboard/projects/${other.projectId}/switch-on/on`,{token:other.tokens.owner})).waits,0)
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
  assert.deepEqual((await app.sql('SELECT message_id FROM switch_on_turns')).map(row=>row.message_id).sort(),[answered.message_id,quiet.message_id,late.message_id,'old-parcel-1','old-parcel-3'].sort())
 }finally{await app.close()}
}

// Exercise corrections on real owner and agent routes. Only the historical times
// and records predating first-proposal retention are supplied directly.
export async function comparisonJourney(){
 const desk=playedZendesk({customers:10,open:1,closed:0,pending:0})
 const f=await sponsorBindingFixture({withTicket:false,fresh:true,outbound:request=>desk.answers(request)}),{app,owner,native}=f
 const base=`/api/dashboard/projects/${owner.projectId}/switch-on`,{call,record}=switchOnClient(f)
 const mark=(target,state)=>native(`${base}/${target.message_id}/outside`,{method:'PUT',body:{state}})
 const write=async(name,target,fields)=>assert.ok((await record(name,{...target,...fields})).recorded)
 const read=(view='looked',days=14)=>call(page,{view,days})
 const intake=async(content,at)=>{
  const {id}=await f.intake(content),message_id=(await native(`/api/conversations/${id}/messages`)).messages.at(-1).id
  await app.sql('UPDATE messages SET created_at=? WHERE id=?',at,message_id)
  return {id,message_id}
 }
 try{
  await f.connect();await f.adopt()
  const at=Date.now()-8*86400000,targets=[]
  for(const question of ['Refund status?','Any parcel update?','When is pickup?','Can I return it?','Is it in stock?'])targets.push(await intake(question,at))
  const [refund,tie,different,credit,held]=targets
  const pending='The refund is pending.',withAmount='The $40 refund is pending.',wrong='We have refunded $40.',extra='We gave you a $25 credit.'
  const same={verdict:'well',better:'same',why:'Both describe the pending request.'}
  await confirmNoDelivery(app,async()=>{
   for(const [target,reply] of [[refund,wrong],[tie,'Still pending.'],[different,'What size?'],[credit,extra]])await write(propose,target,{would:'reply',reply})
   await write(propose,held,{would:'hold',needs:'Check the stock count.',reply:'We will check.'})
   assert.equal((await read('money')).turns.find(row=>row.message_id===credit.message_id).manager.money_review,'unverified')
   for(const [target,seconds,text] of [[refund,1,withAmount],[tie,3,'Still pending.'],[different,5,'Tomorrow.'],[credit,9,'Please bring the parcel.']])
    await write(outside,target,{state:'answered',at:at+seconds*1000,text})
   const first=(await read()).turns.find(row=>row.message_id===refund.message_id)
   assert.equal(first.actual.outside.text,withAmount)
   await write(compare,refund,{verdict:'wrong',better:'old',why:'There is no payment record.'})
   await write(propose,refund,{would:'reply',reply:pending})
   assert.equal((await read('rewritten')).turns[0].compared,null)
   await write(compare,refund,same);await write(compare,tie,same)
   await write(compare,different,{verdict:'different',why:'Asked about size.'})
   await write(compare,held,{better:'unknown',why:'No stock count.'})
   const check=async(well,graded,overlap,seconds)=>{
    const ownerPage=await native(base),agent=await read(),on=await native(base+'/on'),replay=await call(dryRun,{days:14})
    for(const report of [ownerPage,agent,on,replay]){
     const {latest,first,revised,team,money_review}=report.comparison
     assert.deepEqual([latest.well,latest.graded,report.comparison.overlap,team.seconds,team.answers],[well,graded,overlap,seconds,overlap])
     assert.deepEqual(report.comparison.service,{old:0,new:0,same:well,unknown:1,unjudged:4-well})
    assert.deepEqual([first.well,first.wrong,first.graded,revised.graded,revised.well,money_review,latest.ungraded_money],[well-1,1,graded,1,1,2,1])
    }
    assert.deepEqual([on.mail,on.by_itself,on.hold_draft,on.money,on.team],[false,0,1,1,{seconds,answers:overlap}])
    for(const report of [ownerPage,agent]){
     const {totals:t,turns}=report
     assert.deepEqual(turns.flatMap(row=>row.actual.elapsed_seconds??[]).sort((a,b)=>a-b),overlap===4?[1,3,5,9]:[1,5,9])
     assert.deepEqual([t.well,t.better_same,t.reply_outside,t.no_answer,t.to_compare,t.hold,t.nobody_can_tell],[well,well,overlap,4-overlap,1,1,1])
     const {manager,compared}=turns.find(row=>row.message_id===refund.message_id)
     assert.deepEqual([manager.first.reply,manager.first.recorded_at,manager.first.compared.verdict,manager.first.compared.better,manager.first.money_review],[wrong,first.manager.recorded_at,'wrong','old','different'])
     assert.deepEqual([manager.reply,manager.money_review,compared.verdict,compared.money],[pending,null,'well',false])
     assert.ok(manager.recorded_at>manager.first.recorded_at)
     const ungraded=turns.find(row=>row.message_id===credit.message_id)
     assert.deepEqual([ungraded.compared,ungraded.manager.money_review],[null,'different'])
    }
    const example=target=>replay.examples.find(item=>item.url.endsWith('#turn-'+target.message_id))
    assert.deepEqual([example(refund).first.verdict,example(refund).first.service,example(credit).verdict,example(credit).money_review],['wrong','old',null,'different'])
    assert.deepEqual([example(different).basis,example(different).service,example(held).verdict,example(held).service],['words',null,null,'unknown'])
    assert.deepEqual([replay.comparison.latest.holds,replay.comparison.unknown,replay.comparison.not_answered],[1,5-overlap,0])
    for(const words of [wrong,pending,withAmount,extra,'Check the stock count.'])assert.ok(!JSON.stringify(replay).includes(words))
    assert.deepEqual((await read('money')).turns.map(row=>row.message_id).sort(),[refund.message_id,credit.message_id].sort())
   }
   await check(2,3,4,4)
   await mark(tie,null)
   await check(1,2,3,5)
   await app.configure({})
   await check(1,2,3,5)
   for(const view of ['well','better_same','outside'])assert.ok(!(await read(view)).turns.some(row=>row.message_id===tie.message_id))
   const missing=(await read('no_answer')).turns[0]
   assert.deepEqual([missing.message_id,missing.compared,missing.actual.state],[tie.message_id,null,'unknown'])
   assert.equal((await record(compare,{...tie,...same})).refused,'nothing_to_compare')
   await mark(tie,'answered')
   const marked=await read()
   assert.deepEqual([marked.comparison.missing_words,marked.comparison.missing_time,marked.totals.well,marked.totals.better_same],[1,1,1,1])
   await write(compare,tie,{better:'same',why:'Routing was the same.'})
   await mark(tie,null)
   assert.equal((await read()).comparison.service.same,1,'withdrawing the answer also clears a standalone tie')
   await write(outside,tie,{state:'answered',text:'Still pending.',at:at+3000})
   assert.equal((await read('to_compare')).turns.length,2,'a restored answer does not restore a grade')
   // Even the same amount on both sides cannot substitute for a grade.
   await write(outside,credit,{state:'answered',text:extra,at:at+9000})
   assert.equal((await read('money')).turns.find(row=>row.message_id===credit.message_id).manager.money_review,'ungraded')
   // Repeating the sum can still require approval even when the words are graded as good.
   await write(propose,refund,{would:'reply',reply:withAmount})
   await write(compare,refund,same)
   assert.equal((await native(base+'/on')).money,2)
   assert.equal((await read('rewritten')).turns[0].manager.money_review,null)
   await write(propose,refund,{would:'reply',reply:'We are checking.'})
   assert.equal((await read('rewritten')).turns[0].manager.first.reply,wrong)
   await write(compare,refund,same)
   await mark(refund,null)
   const withdrawn=(await read('rewritten')).turns[0]
   assert.deepEqual([withdrawn.compared,withdrawn.manager.first.compared,withdrawn.manager.first.reply,withdrawn.manager.first.money_review],[null,null,wrong,'unverified'])
   await write(outside,refund,{state:'answered',text:pending,at:at+1000})
   assert.equal((await read('rewritten')).turns[0].manager.first.compared,null)
   // A new word grade cannot fill a missing first grade or create a service tie.
   await write(propose,credit,{would:'reply',reply:'The $25 credit is recorded.'})
   await write(compare,credit,{verdict:'well',why:'The same credit is recorded.'})
   const rewritten=(await read('money')).turns.find(row=>row.message_id===credit.message_id)
   assert.deepEqual([rewritten.manager.first.reply,rewritten.manager.first.compared,rewritten.manager.first.money_review,rewritten.compared.better],[extra,null,'ungraded',null])
  })

  // A shorter period has an imported opening and its unrelated chat copy.
  // Four distinct observed turns, five saved rows. An external-only ticket has no row.
  const now=Date.now()-300000,opening='Is pickup still available?'
  const {ticket,protectedFields}=await seedMigratedRequest(app,owner.projectId,opening)
  const imported={id:ticket,message_id:protectedFields.message},copy=await intake(opening,now)
  const other=await intake('What sizes?',now),unknown=await intake('Will you check?',now),legacy=await intake('What time?',now)
  // Old software could leave a tie behind after the outside answer was withdrawn.
  await app.sql(`INSERT INTO switch_on_turns(message_id,project_id,conversation_id,would,reply,proposed_at,rewritten,verdict,verdict_of,verdict_why)
   VALUES(?,?,?,'reply','Only the revision survives.',?,1,'well',?,?)`,legacy.message_id,owner.projectId,legacy.id,now,now,JSON.stringify({better:'same',why:'Old tie.'}))
  await confirmNoDelivery(app,async()=>{
   for(const target of [imported,copy,other,unknown])await write(propose,target,{would:'reply',reply:'We can check.'})
   const answer={state:'answered',text:'Yes, until five.',at:now+5000}
   await write(outside,imported,answer);await write(outside,other,{...answer,text:'Small or large.'})
   const before=await read('looked',7)
   assert.deepEqual([before.comparison.rows,before.comparison.answered,before.comparison.missing_first],[5,2,1])
   assert.equal(before.turns.find(row=>row.message_id===imported.message_id).source.ticket,protectedFields.sourceTicket)
   assert.equal(before.turns.find(row=>row.message_id===copy.message_id).source,null)
   const old=before.turns.find(row=>row.message_id===legacy.message_id)
   assert.deepEqual([old.compared,old.manager.first,old.manager.reply,before.totals.better_same],[null,null,'Only the revision survives.',0])
   await write(outside,copy,answer)
   await write(propose,legacy,{would:'reply',reply:'Another revision.'})
   await app.configure({})
   const ownerPage=await native(base+'?days=7'),after=await read('looked',7)
   for(const report of [ownerPage,after,await native(base+'/on?days=7'),await call(dryRun,{days:7})]){
    const c=report.comparison
    assert.deepEqual([c.rows,c.answered,c.unknown,c.team.seconds,c.team.answers,c.missing_first],[5,3,2,5,3,1])
   }
   assert.equal(after.turns.find(row=>row.message_id===legacy.message_id).manager.first,null)
   assert.deepEqual(after.turns.filter(row=>row.customer===opening).map(row=>row.message_id).sort(),[imported.message_id,copy.message_id].sort())
   assert.equal(after.turns.find(row=>row.message_id===copy.message_id).actual.elapsed_seconds,5)
   // The conversation date supplied in place of an unknown message time is not a start time.
   await app.sql("UPDATE move_in_message_sources SET source_time=NULL,time_provenance='conversation-created-context' WHERE message_id=?",imported.message_id)
   await write(outside,other,{...answer,at:now-1000})
   const limited=await read('looked',7)
   assert.deepEqual([limited.comparison.team,limited.comparison.missing_time,limited.comparison.answered],[{seconds:5,answers:1},1,2])
   // An answer from before the customer wrote answers something else: shown on the row, counted as unknown.
   const early=limited.turns.find(row=>row.message_id===other.message_id).actual;assert.equal(early.outside.before_message,true)
   assert.equal(limited.turns.find(row=>row.message_id===imported.message_id).actual.elapsed_seconds,null)
   // An action without a reply can be judged as service. There are no words to grade.
   await write(propose,other,{would:'act',action:'Ask the warehouse.'})
   assert.equal((await record(compare,{...other,...same})).refused,'nothing_to_compare')
   await write(compare,other,{better:'unknown',why:'The time is inconsistent.'})
   assert.ok(!(await read('to_compare',7)).turns.some(row=>row.message_id===other.message_id))
   // An older reason can be plain text. Preserve it when a real first proposal survives.
   await app.sql("UPDATE switch_on_turns SET verdict='different',verdict_why='A later pickup.',verdict_of=proposed_at WHERE message_id=?",copy.message_id)
   await write(propose,copy,{would:'reply',reply:'Until five.'})
   const kept=(await read('rewritten',7)).turns.find(row=>row.message_id===copy.message_id)
   assert.deepEqual([kept.manager.first.reply,kept.manager.first.compared.why,kept.manager.first.compared.verdict,kept.compared],['We can check.','A later pickup.','different',null])
  })
  // Even a known wait in a connected desk adds no row and prompts no discovery.
  await connectZendesk({...f,desks:'/api/outside-desk/projects/'+owner.projectId},desk)
  await app.drainJobs()
  assert.equal((await app.first('SELECT count(*) n FROM outside_tickets WHERE project_id=?',owner.projectId)).n,1)
  const reached=app.requests.length
  for(const report of [await native(base+'?days=7'),await read('looked',7),await native(base+'/on?days=7'),await call(dryRun,{days:7})]){
   assert.deepEqual([report.comparison.rows,report.comparison.answered],[5,2])
  }
  assert.equal(app.requests.length,reached)
 }finally{await app.close()}
}

if(import.meta.main)await switchOnJourney()
