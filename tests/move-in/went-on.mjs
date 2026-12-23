import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {nativeHarness} from './harness.mjs'
import {apply as applyRun,encode,review as reviewFile} from './journey-kit.mjs'

const lines=rows=>Buffer.from(rows.map(row=>JSON.stringify(row)).join('\n')+'\n'),minute=60_000
// One conversation as each desk's API gives it. `said` is [author, words, private?, file?] in the order it was written.
const desks={
 intercom:{people:()=>[{type:'contact',id:'mira',name:'Mira Example',email:'mira@intercom.example.test',created_at:1796115600,updated_at:1796115600}],
  conversation:({id,state,said,start,at,copy=1})=>({type:'conversation',id:String(id),created_at:start/1000,updated_at:at/1000,title:null,state:{open:'open',finished:'closed'}[state],channel:{initial:'messenger'},
   source:{id:`source-${id}`,type:'messenger',subject:`Question ${id}`,body:`<p>Question ${id}</p>`,author:{type:'user',id:'mira'},attachments:[]},contacts:{type:'contact.list',contacts:[{type:'contact',id:'mira'}]},
   conversation_parts:{type:'conversation_part.list',total_count:said.length,conversation_parts:said.map(([who,words,hidden,file],index)=>({type:'conversation_part',id:String(id*100+index),part_type:hidden?'note':'comment',body:words&&`<p>${words}</p>`,
    author:{type:who==='mira'?'user':'admin',id:who},created_at:(start+(index+1)*minute)/1000,updated_at:(start+(index+1)*minute)/1000,
    attachments:file?[{type:'upload',name:file,url:`https://files.example.test/${file}?expires=${copy}`,content_type:'application/pdf',filesize:4}]:[]}))}}),
  began:(row,body)=>({...row,source:{...row.source,body}}),opening:id=>`${id}:source:source-${id}`,
  alone:row=>({...row.conversation_parts.conversation_parts[0],type:'ticket_comment',ticket_id:row.id}),
  // Its count of parts says that some are missing.
  broken:row=>({...row,conversation_parts:{...row.conversation_parts,total_count:row.conversation_parts.total_count+3}}),refusal:'conversation_parts_count_invalid_or_incomplete',states:{open:'open',finished:'closed'}},
 freshdesk:{people:()=>[{contact:{id:7,name:'Mira Example',email:'mira@freshdesk.example.test',active:true,created_at:'2026-12-01T09:00:00Z',updated_at:'2026-12-01T09:00:00Z'}},{agent:{id:900,contact:{name:'Sam Teammate',email:'sam@example.test'},created_at:'2026-12-01T09:00:00Z',updated_at:'2026-12-01T09:00:00Z'}}],
  conversation:({id,state,said,start,at})=>({ticket:{id,subject:`Question ${id}`,description:`<p>Question ${id}</p>`,description_text:`Question ${id}`,status:{open:2,finished:4}[state],priority:1,source:1,requester_id:7,spam:false,tags:[],attachments:[],created_at:new Date(start).toISOString(),updated_at:new Date(at).toISOString(),
   conversations:said.map(([who,words,hidden,file],index)=>({id:id*100+index,body:words&&`<p>${words}</p>`,body_text:words,incoming:who==='mira',private:!!hidden,user_id:who==='mira'?7:who==='sam'?900:901,ticket_id:id,attachments:file?[{id:id*1000+index,name:file,content_type:'application/pdf',size:4}]:[],created_at:new Date(start+(index+1)*minute).toISOString(),updated_at:new Date(start+(index+1)*minute).toISOString()}))}}),
  began:({ticket},words)=>({ticket:{...ticket,description:`<p>${words}</p>`,description_text:words}}),opening:id=>`${id}:description:${id}`,
  alone:({ticket})=>({ticket_comment:ticket.conversations[0]}),
  // One new note is by somebody the file does not name.
  broken:row=>row,refusal:'conversation_author_unknown',states:{open:'open',finished:'resolved'}}
}

/** On the page a file is one copy of the desk. The same conversation with its file links signed anew is what is here
 * already; one that says something new is still refused there by name. */
export async function renewedLinksJourney(){
 const h=await nativeHarness(),desk=desks.intercom,start=1796115600000
 const copy=(copy,words='See the photo')=>encode([...desk.people(),desk.conversation({id:41,state:'open',said:[['mira',words,false,'photo.pdf']],start,at:start+minute,copy})])
 try{
  const first=await reviewFile(h,'intercom',copy(1),'first.jsonl');await applyRun(h,first)
  const before=await h.snapshot(),again=await reviewFile(h,'intercom',copy(2),'again.jsonl'),row=again.plan.decisions.find(row=>row.sourceId==='41')
  assert.equal(row.rejection,undefined,'a link signed anew is no change');assert.deepEqual(row.omissions.map(item=>item.reason).at(-1),'earlier_import_already_holds_record')
  assert.deepEqual((await h.snapshot()).messages,before.messages)
  const said=await reviewFile(h,'intercom',copy(3,'Other words'),'said.jsonl');assert.equal(said.plan.decisions.find(row=>row.sourceId==='41').rejection,'source_changed_conflict')
  await earlierAuthors(h,start)
 }finally{await h.close()}
}

/** Versions before this one took no notice of `incoming`: an agent who left, whom Freshdesk keeps as a contact, was
 * stored as the customer. The same ticket in a later file is what is here already, and what was stored stays. */
async function earlierAuthors(h,start){
 const desk=desks.freshdesk,left={contact:{id:901,name:'Gone Teammate',email:'gone@freshdesk.example.test',active:true,created_at:'2026-12-01T09:00:00Z',updated_at:'2026-12-01T09:00:00Z'}}
 const held=desk.conversation({id:51,state:'open',said:[['ghost','It is in the post'],['ghost','Call her on Monday',true],['mira','Thank you']],start,at:start+4*minute}),before=structuredClone(held)
 for(const part of before.ticket.conversations)part.incoming=true
 await applyRun(h,await reviewFile(h,'freshdesk',encode([...desk.people(),left,before]),'before.jsonl'))
 const sorted=value=>Array.isArray(value)?value.map(sorted):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,sorted(value[key])])):value
 const hash=row=>createHash('sha256').update(JSON.stringify(sorted(row.ticket))).digest('hex')
 assert.ok((await h.db.prepare('UPDATE ik_sources SET source_hash=? WHERE source_hash=?').bind(hash(held),hash(before)).run()).meta.changes,'the store holds this ticket under the bytes of the file')
 const stored=async()=>{const {messages,move_in_notes,move_in_message_sources}=await h.snapshot();return {messages,move_in_notes,move_in_message_sources}},was=await stored()
 const later=(id,name)=>reviewFile(h,'freshdesk',encode([...desk.people(),left,held,desk.conversation({id,state:'open',said:[],start,at:start})]),name),refusal=plan=>plan.plan.decisions.filter(row=>row.rejection).map(row=>[row.sourceId,row.rejection])
 const again=await later(52,'later.jsonl');assert.deepEqual(refusal(again),[],'the author alone does not make an unchanged ticket another one');assert.deepEqual(await stored(),was)
 // Words changed here since are still a difference.
 await h.db.prepare("UPDATE messages SET content='Other words' WHERE content='It is in the post'").run()
 assert.deepEqual(refusal(await later(53,'edited.jsonl')).find(([id])=>id==='51'),['51','native_target_conflict'])
}

/** A company imported its conversations and people went on writing in the other product. A later file that holds a changed
 * conversation again brings what is new in it, once, in order and in silence, and leaves alone what somebody did here. */
export async function conversationsWentOn(vendor,{app,owner,review,apply,undo,call}){
 const desk=desks[vendor],start=Math.floor(Date.now()/1000)*1000-40*minute,sent=app.requests.length
 const file=list=>review(lines([...desk.people(),...list]),vendor),ticket=(id,state,said,more={})=>desk.conversation({id,state,said,start,at:(more.start??start)+(said.length+1)*minute,...more})
 const here=async id=>(await call('conversations.list',{source_ticket_id:String(id)})).conversations.find(row=>row.other_desk?.source===vendor)
 const words=async id=>(await app.db.prepare(`SELECT content FROM (SELECT m.content,m.revision at FROM messages m JOIN move_in_conversations d ON d.conversation_id=m.conversation_id WHERE d.vendor=?1 AND d.source_id=?2) ORDER BY at`).bind(vendor,String(id)).all()).results.map(row=>row.content.trim())
 const notes=async id=>(await app.db.prepare('SELECT n.content FROM move_in_notes n JOIN move_in_conversations d ON d.conversation_id=n.conversation_id WHERE d.vendor=?1 AND d.source_id=?2 ORDER BY n.created_at').bind(vendor,String(id)).all()).results.map(row=>row.content.trim())
 const set=async(id,status_id)=>{const row=await here(id);await app.ok(`/api/dashboard/projects/${owner.projectId}/conversations/${row.id}/ticket`,{token:owner.token,method:'PATCH',body:{expected_version:row.ticket_version,status_id}})}

 // This one began with a mail that was only a file, and so was the next: empty markup is no text either.
 const mute=copy=>{const row=ticket(38,'finished',[['mira',null,false,'back.pdf']],{copy}),file=name=>[{id:3800,type:'upload',name,url:`https://files.example.test/${name}?expires=${copy}`,content_type:'application/pdf',size:4}]
  if(vendor==='intercom'){Object.assign(row.source,{body:'<div></div>',attachments:file('front.pdf')});row.conversation_parts.conversation_parts[0].body='<div><br></div>'}
  else{Object.assign(row.ticket,{description:'<div></div>',description_text:'',attachments:file('front.pdf')});Object.assign(row.ticket.conversations[0],{body:'<div></div>',body_text:''})}
  return row}
 const friday=[mute(1),ticket(31,'finished',[['sam','Answer 31']]),ticket(32,'open',[['mira','More on 32',false,'photo.pdf']]),ticket(33,'open',[]),ticket(34,'open',[]),ticket(35,'finished',[['sam','Answer 35']]),ticket(37,'finished',[['mira',null,false,'plan.pdf'],['sam',null,true],['mira',null]])]
 const first=await file(friday);assert.deepEqual([first.refused,first.rejected],[undefined,[]]);await apply(first,vendor)
 // A message without text keeps its place in the conversation and says so.
 const silent=['Question 37',`(No words in this message.)\n\n${vendor==='intercom'?'File left in Intercom':'Files'}: plan.pdf`,'(No words in this message.)']
 assert.deepEqual(await words(37),silent);assert.deepEqual(await notes(37),['(No words in this message.)'])
 const files=['front.pdf','back.pdf'].map(name=>`(No words in this message.)\n\n${vendor==='intercom'?'File left in Intercom':'Files'}: ${name}`);assert.deepEqual(await words(38),files)
 // Here somebody finished one question, and closed another for good.
 await set(32,'solved');await set(35,'closed')

 const monday=[
  ticket(31,'open',[['sam','Answer 31'],['mira','It broke again'],['sam','Look at the cable first',true],['mira','And here is the photo'],['mira',null,false,'cable.pdf']]),
  ticket(32,'open',[['mira','More on 32',false,'photo.pdf']],{copy:2}),
  ticket(33,'finished',[['mira','Never mind'],['sam','Glad to hear it']]),
  desk.broken(ticket(34,'finished',[['mira','Still waiting'],['ghost','Passed on',true]])),
  // Its customer wrote after it was closed here.
  ticket(35,'open',[['sam','Answer 35'],['mira','One more thing']],{start:Math.ceil(Date.now()/1000)*1000-minute}),
  ticket(36,'open',[]),mute(2),ticket(37,'finished',[['mira',null,false,'plan.pdf'],['sam',null,true],['mira',null]],{copy:2})]
 // A weekend goes by, then its agent asks again what changed.
 await app.db.prepare('UPDATE ik_door_approvals SET approved_at=?').bind(new Date(Date.now()-60*60*minute).toISOString()).run()
 const looked=new Date().toISOString(),changed=async since=>(await call('conversations.list',{updated_since:since})).conversations.filter(row=>row.other_desk?.source===vendor).map(row=>row.other_desk.source_ticket_id).sort()
 assert.deepEqual(await changed(looked),[])
 const second=await file(monday)
 assert.equal(second.refused,undefined)
 // One that is not whole, or holds words of nobody the file names, brings nothing of its news and says why.
 assert.ok(second.rejected.length&&second.rejected.every(row=>row.sourceId.startsWith('34')||row.reason==='another_new_message_refused'),JSON.stringify(second.rejected))
 assert.ok(second.rejected.some(row=>row.reason===desk.refusal),JSON.stringify(second.rejected))
 await apply(second,vendor)

 assert.deepEqual(await words(31),['Question 31','Answer 31','It broke again','And here is the photo',`(No words in this message.)\n\nFile left in ${vendor==='intercom'?'Intercom':'Freshdesk'}: cable.pdf`],'new messages follow the old ones, once each');assert.deepEqual(await notes(31),['Look at the cable first'])
 const reopened=await here(31);assert.equal(reopened.status,'open');assert.equal(reopened.other_desk.status,desk.states.open);assert.equal(reopened.requester.email,`mira@${vendor}.example.test`)
 assert.equal((await words(32)).length,2);assert.equal((await here(32)).status,'solved','what somebody finished here stays finished')
 assert.deepEqual(await words(33),['Question 33','Never mind','Glad to hear it']);assert.equal((await here(33)).status,'solved')
 assert.deepEqual(await words(34),['Question 34']);assert.equal((await here(34)).status,'open','nothing of a conversation comes in while one of its new messages cannot')
 const closed=await here(35);assert.equal(closed.status,'closed');assert.deepEqual(await words(35),['Question 35','Answer 35','One more thing'])
 assert.ok(await here(36));assert.deepEqual(await words(37),silent);assert.deepEqual(await words(38),files)
 // An agent that asks what changed since it last looked finds what came in since, however old the messages are.
 assert.deepEqual(await changed(looked),['31','33','35','36']);assert.deepEqual(await changed(looked.replace('Z','+00:00')),['31','33','35','36']);assert.deepEqual(await changed(new Date(Date.now()+20*minute).toISOString()),[])
 assert.equal((await call('conversations.note',{id:(await here(32)).id,content:'Synthetic note'})).refused,undefined);assert.ok((await changed(looked)).includes('32'),'a private note is a change')
 assert.equal((await call('conversations.list',{updated_since:'2026-12-01 09:00:00'})).refused.code,'invalid_arguments')
 // Whoever wrote there since waits for an answer, in a ticket that is closed here for good too.
 const waiting=(await call('conversations.list',{needs_reply:true})).conversations.filter(row=>row.other_desk?.source===vendor).map(row=>row.other_desk.source_ticket_id)
 for(const id of ['31','35'])assert.ok(waiting.includes(id),`${id} waits: ${waiting}`);assert.ok(!waiting.includes('33'))

 // The same conversations once more, with file links signed anew and one more message.
 const third=await file([ticket(31,'open',[['sam','Answer 31'],['mira','It broke again'],['sam','Look at the cable first',true],['mira','And here is the photo'],['mira',null,false,'cable.pdf']],{copy:3}),ticket(33,'finished',[['mira','Never mind'],['sam','Glad to hear it']],{copy:3}),ticket(36,'open',[['mira','Hello?']])])
 assert.deepEqual(third.rejected,[]);await apply(third,vendor);assert.equal((await words(31)).length,5);assert.equal((await words(33)).length,3);assert.deepEqual(await words(36),['Question 36','Hello?'])

 // An old answer that was rewritten there, on a line of its own, stays as it is here and holds back nothing that is new.
 const name={intercom:'Intercom',freshdesk:'Freshdesk'}[vendor],said31=[['sam','Answer 31'],['mira','It broke again'],['sam','Look at the cable first',true],['mira','And here is the photo'],['mira',null,false,'cable.pdf'],['mira','The cable was it']]
 // So does one that was rewritten inside its conversation, the first message too.
 const said33=[['mira','Never mind'],['sam','Glad to hear it works']]
 const fourth=await file([desk.alone(ticket(31,'finished',[['sam','Answer 31, in better words']])),ticket(31,'finished',said31,{copy:4}),desk.began(ticket(33,'finished',said33,{copy:4}),'Question 33, asked again'),ticket(39,'finished',[['sam','Answer 39']])])
 assert.deepEqual(fourth.rejected.map(row=>[row.sourceId,row.reason]),[['3100','source_changed_conflict'],['33:3301','source_changed_conflict'],[desk.opening(33),'source_changed_conflict']])
 assert.ok(fourth.whatToDo.source_changed_conflict.includes(`reads otherwise in ${name} now`)&&!JSON.stringify(fourth.whatToDo).includes('Zendesk'),'the help names the service the file came from')
 assert.deepEqual(fourth.tickets,{new:1,changed:2,replies:1,notes:0,statuses:1,list:[{sourceId:'31',replies:1,notes:0,refusedComments:[{sourceId:'3100',reason:'source_changed_conflict'}],status:{from:'open',to:'solved'}},{sourceId:'33',replies:0,notes:0,refusedComments:['33:3301',desk.opening(33)].map(sourceId=>({sourceId,reason:'source_changed_conflict'}))},{sourceId:'39',new:true,messages:2,notes:0,status:desk.states.finished}]})
 await apply(fourth,vendor);assert.deepEqual([(await words(31))[1],(await words(31)).at(-1),(await words(31)).length,(await here(31)).status],['Answer 31','The cable was it',6,'solved'])
 assert.equal((await undo(fourth,vendor)).job?.state,'undone')

 // An import tells nobody.
 assert.equal(app.requests.length,sent);assert.equal((await app.db.prepare('SELECT count(*) n FROM email_deliveries').first()).n,0)
 assert.equal((await undo(third,vendor)).job?.state,'undone');assert.deepEqual(await words(36),['Question 36'])
 assert.equal((await undo(second,vendor)).job?.state,'undone')
 assert.deepEqual(await words(31),['Question 31','Answer 31']);assert.deepEqual(await notes(31),[]);assert.equal((await here(31)).status,'solved');assert.equal((await here(32)).status,'solved');assert.equal((await here(33)).status,'open');assert.equal(await here(36),undefined)
}
