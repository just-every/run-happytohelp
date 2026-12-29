import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {businessToday} from '../helpers/agent-door/ask-owner.mjs'
import {followInstallation} from './follow-installation.mjs'
import {followInterruptionsJourney} from './follow-interruptions.mjs'

const quietBindings={EMAIL_PROVIDER:'sendgrid',EMAIL_API_KEY:'synthetic-mail-key',EMAIL_FROM:'help@support.example.test',OPENAI_API_KEY:'synthetic-model-key'}

/** The first hour: the owner only connects and says yes, and the agent sees who waits there now, the longest first. */
async function firstHour(){
 const f=await followInstallation({bindings:quietBindings}),{desk,call}=f,day=86_400_000,ago=days=>new Date(Date.now()-days*day).toISOString().replace(/\.\d+Z$/,'Z')
 try{
  const opened=(name,days,status='open')=>desk.opens(desk.customer(name+' Synthetic'),name+' asks',name+' waits',{at:ago(days),status})
  const years=opened('Yara',900),month=opened('Fay',40),ten=opened('Tess',10),two=opened('Will',2,'new'),done=opened('Dora',5,'solved')
  // The company answers with the words of its own help article, which it already published here.
  const article='To return a parcel, open your order, choose Return and print the label. We pay the postage within thirty days.',owner=desk.agent('Desk Owner')
  const copies=async()=>(await f.app.db.prepare('SELECT 1 public,m.content FROM messages m JOIN move_in_conversations d ON d.conversation_id=m.conversation_id WHERE d.source_id=?1 UNION ALL SELECT 0,n.content FROM move_in_notes n JOIN move_in_conversations d ON d.conversation_id=n.conversation_id WHERE d.source_id=?1').bind(String(done)).all()).results.filter(row=>row.content===article).map(row=>row.public).sort()
  await f.app.ok(`/api/knowledge/${f.owner.projectId}/articles`,{token:f.owner.token,body:{title:'Returning a parcel',content:article,status:'published'}})
  desk.writes(done,owner,article);desk.writes(done,owner,article,{open:false});desk.sets(done,'solved')
  await f.connect();const first=await f.pull();await f.yes(first.refused.approval.id)
  assert.deepEqual(await copies(),[0,1],'an answer that repeats an article comes in word for word')
  const {pull,next}=await call('import.zendesk.status');assert.equal(pull.state,'done');assert.equal(pull.read_from,ago(90).slice(0,10));assert.match(next,/oldest_first/)
  const list=async args=>call('conversations.list',{needs_reply:true,oldest_first:true,...args}),numbers=page=>page.conversations.map(row=>Number(row.other_desk.source_ticket_id))
  const page=await list();assert.deepEqual(numbers(page),[ten,two]);assert.equal(page.older_waiting.count,1);assert.deepEqual([page.older_waiting.tickets.map(t=>t.source_ticket_id),page.older_waiting.more],[[String(month)],0]);assert.equal((await call('conversations.read',{id:page.older_waiting.tickets[0].id})).ticket.id,page.older_waiting.tickets[0].id);assert.equal(page.older_waiting.oldest_at,Date.parse(desk.tickets.get(month).comments[0].created_at))
  const one=await list({limit:1}),rest=await list({limit:1,cursor:one.next_cursor});assert.deepEqual([numbers(one),numbers(rest),rest.next_cursor],[[ten],[two],null])
  assert.equal(await f.ticket(years),undefined,'an account of many years does not hold up the first hour')
  // The owner's own pull still brings everything, and later ones go on from it.
  assert.equal((await f.ownerPull()).state,'applied');assert.equal((await f.ticket(years)).other_desk.status,'open');assert.deepEqual((await list()).older_waiting.tickets.map(t=>Number(t.source_ticket_id)),[years,month]);assert.equal((await f.ticket(done)).status,'solved')
  desk.writes(done,owner,article);assert.equal((await f.pull()).pull.read_from,undefined);assert.deepEqual(numbers(await list()),[ten,two])
  assert.deepEqual(await copies(),[0,1,1],'and so does the same answer given again since, once')
  assert.deepEqual(f.left(),[],'nobody hears of it')
 }finally{await f.app.close()}
}

/** While a business still answers in Zendesk its agent follows it with one yes and sees who waits there today, never
 * somebody answered, finished or years old, and nothing is sent. */
export async function zendeskFollowJourney(){
 await firstHour()
 await followInterruptionsJourney()
 const f=await followInstallation({bindings:quietBindings}),{desk,app,call}=f
 try{
  const ann=desk.customer('Ann Synthetic'),bob=desk.customer('Bob Synthetic'),cat=desk.customer('Cat Synthetic'),dan=desk.customer('Dan Synthetic'),owner=desk.agent('Desk Owner')
  const old=desk.opens(ann,'Open for years','Is anybody there?',{at:'2021-05-01T09:00:00Z',status:'open'}),solved=desk.opens(bob,'Solved long ago','It works, thank you',{at:'2021-06-01T09:00:00Z',status:'solved'})
  // The owner brings the history in. From then on the agent follows with the owner's one yes.
  await f.connect();assert.equal((await f.ownerPull()).state,'applied')
  // That request is put on his Today too, and the same call read again passes on the same one.
  const key=randomUUID(),{refused:opened}=await call('import.zendesk.pull',{},key),{shows}=businessToday(app,f.context)
  assert.equal(opened.business_request?.arguments.id,opened.approval.id,JSON.stringify(opened))
  assert.deepEqual((await call('import.zendesk.pull',{},key)).refused.business_request,opened.business_request)
  assert.ok((await shows(opened.business_request,'pending',true)).title)
  assert.equal((await f.yes(opened.approval.id)).state,'executed')
  await shows(opened.business_request,'executed',true)
  const ran=await call('import.zendesk.pull',{},key);assert.equal(ran.refused,undefined);assert.deepEqual(await call('import.zendesk.pull',{},key),ran)
  const waiting=async()=>Object.fromEntries(Object.entries(await f.waiting()).map(([id,row])=>[id,row.excerpt])),pulled=async()=>{const {pull}=await f.pull();assert.deepEqual([pull?.state,pull?.refused],['done',[]]);return pull}
  assert.deepEqual(await waiting(),{},'tickets left open for years do not flood the list')
  assert.deepEqual((await call('conversations.list',{moved_in:true})).conversations.map(row=>row.moved_in.source_ticket_id),[String(old)])

  // Today: a new ticket, a new message on an old one, and one on a ticket brought in solved. The AI may answer customers by itself.
  const mode=value=>app.db.prepare("INSERT INTO project_settings(project_id,settings_json,updated_at) VALUES(?1,json_object('ai_reply_mode',?2,'is_ai_enabled',json('true')),?3) ON CONFLICT(project_id) DO UPDATE SET settings_json=json_set(settings_json,'$.ai_reply_mode',?2)").bind(f.owner.projectId,value,Date.now()).run()
  const fresh=desk.opens(cat,'Parcel 77','Where is my parcel?');desk.writes(old,ann,'Still waiting');desk.writes(solved,bob,'It broke again')
  await mode('auto');const first=await pulled();assert.deepEqual(first.came_across,{tickets:1,messages_and_notes:2,statuses:2})
  assert.deepEqual(await waiting(),{[fresh]:'Where is my parcel?',[old]:'Still waiting',[solved]:'It broke again'})
  const row=(await f.waiting())[fresh];assert.deepEqual([row.other_desk.source,row.other_desk.status,row.other_desk.written_at],['zendesk','new',Date.parse(desk.tickets.get(fresh).comments[0].created_at)])
  assert.match((await call('conversations.read',{id:row.id})).ticket.other_desk.note,/does not show in Zendesk/)

  // The agent's words were written before the owner answered there, so they are not sent after it.
  desk.writes(fresh,owner,'It arrives tomorrow');desk.writes(old,owner,'Called her, no answer',{open:false});await mode('draft');await pulled()
  assert.deepEqual(Object.keys(await waiting()).sort(),[old,solved].map(String),'an answer clears it, a private note does not')
  assert.equal((await call('conversations.reply',{id:row.id,content:'It is on its way',revision:row.revision,last_message_id:row.last_message_id})).refused.code,'revision_conflict')

  // Finished there without a word: solved, deleted, merged. Written again after a solve: waiting again.
  const spam=desk.opens(dan,'Prize','You won'),twice=desk.opens(ann,'Same again','Asking twice');await pulled();assert.deepEqual(Object.keys(await waiting()).sort(),[old,solved,spam,twice].map(String))
  desk.sets(old,'solved');desk.deletes(spam);desk.merges(twice,old,owner);await mode('off');await pulled()
  assert.deepEqual(Object.keys(await waiting()),[String(solved)]);assert.deepEqual([(await f.ticket(old)).status,(await f.ticket(spam)).other_desk.status,(await f.ticket(twice)).status],['solved','deleted','closed'])
  desk.writes(old,ann,'One more thing');await pulled();assert.deepEqual(Object.keys(await waiting()).sort(),[old,solved].map(String))

  // A status somebody gave the ticket here stays, and the row shows the difference. The customer writing again opens it.
  const held=await f.ticket(solved);assert.equal((await call('conversations.status',{id:held.id,status_id:'pending',version:held.ticket_version})).refused,undefined)
  desk.sets(solved,'solved');await pulled();const kept=await f.ticket(solved);assert.deepEqual([kept.status,kept.other_desk.status],['pending','solved']);assert.match(kept.other_desk.status_note,/changed here/)
  desk.writes(solved,bob,'Hello?');await pulled();assert.equal((await waiting())[solved],'Hello?')
  // More news than one batch holds: the replies are imported first and the statuses after them, and the held ticket still opens.
  const long=desk.opens(dan,'Long thread','One');await pulled()
  const holding=await f.ticket(solved);assert.equal((await call('conversations.status',{id:holding.id,status_id:'pending',version:holding.ticket_version})).refused,undefined)
  desk.writes(solved,bob,'Are you there?');for(let i=0;i<200;i++)desk.writes(long,dan,'Again '+i)
  await pulled();assert.deepEqual([(await f.ticket(solved)).status,(await waiting())[solved]],['open','Are you there?'])
  desk.sets(long,'solved');await pulled()
  // Finished for good here, and the customer writes there: still somebody who waits.
  const done=await f.ticket(old);assert.equal((await call('conversations.status',{id:done.id,status_id:'closed',version:done.ticket_version})).refused,undefined)
  assert.equal((await waiting())[old],undefined);desk.writes(old,ann,'It still leaks');await pulled();assert.equal((await waiting())[old],'It still leaks')

  // A day of the scheduler, with mail and a model configured, finds nothing to say to anybody.
  for(const after of [0,120_000,3_600_000,86_400_000]){await app.scheduled(undefined,{after});await f.settle()}
  assert.deepEqual(f.left().map(({url})=>url),[],'nothing left for a customer, the owner or a model')
 }finally{await app.close()}
}
