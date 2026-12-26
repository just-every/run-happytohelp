import assert from 'node:assert/strict'
import {holding,keptDesk,stored} from './kept-desk.mjs'
import {playedFreshdesk} from './played-freshdesk.mjs'

/** Freshdesk behind the same tools: found by its own message, drafted once, answered once, one person erased, and nothing kept. */
export async function freshdeskJourney(){
 const played=playedFreshdesk({open:6}),f=await keptDesk({played}),{tool,reads}=f,{ticket}=played,rests_on={answers:[],rules:[]}
 const written=(number,shown)=>ticket(number).comments.filter(row=>row.public===shown&&/^(Draft from HappyToHelp|We )/.test(row.text)).length
 try{
  await f.app.ok(f.desks+'/freshdesk/connect',{token:f.owner.token,body:{account:played.account,key:played.key}});await f.settle()
  const [first,second,third]=played.numbers('open').map(String);assert.deepEqual(Object.keys(await f.waiting()).sort(),played.numbers('open').map(String).sort());assert.equal(played.readTickets().size,6)
  // Freshdesk keeps no mark of ours. After a lost answer the words themselves are looked for, and nothing is tried again blindly.
  const one=await reads(first),draft={id:one.id,last_message_id:one.last_message_id,revision:one.revision,content:'We look into it.',rests_on}
  played.loseNextWrite('after');assert.equal((await tool('draft',draft)).draft.state,'written');assert.equal(written(first,false),1)
  const two=await reads(second);played.loseNextWrite('before');assert.equal((await tool('draft',{...draft,id:two.id,last_message_id:two.last_message_id,revision:two.revision})).draft.state,'unconfirmed');assert.equal(written(second,false),0)
  const asked=await tool('answer',{...draft,money:'none'});assert.deepEqual(await f.pressed(asked.refused.approval.id),['executed','already_executed']);assert.equal(written(first,true),1)
  // Freshdesk takes whatever it is given, so of two answers to one message only one is ever sent there.
  const fourth=String(played.numbers('open')[3]),open=await reads(fourth),answers=await Promise.all(['We come tomorrow.','We come on Friday.'].map(content=>tool('answer',{...draft,id:open.id,last_message_id:open.last_message_id,revision:open.revision,content,money:'none'})))
  assert.equal(answers.filter(({answer})=>answer?.state==='written').length,1,JSON.stringify(answers));assert.equal(written(fourth,true),1)

  // One current draft: the customer writes again, and the reply to that takes the place of the last one, also when Freshdesk could not do it at once.
  const letters=number=>ticket(number).comments.map(row=>row.text.match(/Draft from HappyToHelp.*\n([^]*?)\n\n---/)?.[1]).filter(Boolean),fifth=String(played.numbers('open')[4]),reach=played.answers
  const leave=async(content,more={})=>{const {id,last_message_id,revision}=await reads(fifth);return tool('draft',{id,last_message_id,revision,...(content?{content,rests_on}:{}),...more})}
  assert.equal((await leave('The first reply.')).draft.state,'written');assert.equal((await leave(null,{question:'Has this parcel left?'})).draft.state,'written');played.customerWrites(Number(fifth),'One more thing.');await f.look()
  played.answers=async request=>{if(request.method!=='DELETE')return reach(request);played.answers=reach;throw new TypeError('fetch failed')}
  assert.equal((await leave('The second reply.')).draft.state,'written');assert.deepEqual(letters(fifth),['The first reply.','The second reply.']);assert.match(ticket(fifth).comments.at(-1).text,/^The question in the other note is still open\.\n\nDraft/);await f.look();assert.deepEqual(letters(fifth),['The second reply.'])
  // A draft that a person changed is theirs and stays. The question stood through all of this, and goes when the agent takes it back.
  played.staffEdits(fifth,ticket(fifth).comments.at(-1).id,'Draft from HappyToHelp, changed by me:\nThe second reply, better.\n\n---');assert.equal((await leave('The third reply.')).draft.state,'written');assert.deepEqual(letters(fifth),['The second reply, better.','The third reply.'])
  const {id:asking}=await reads(fifth),{questions:[open5]}=await tool('read',{id:asking});assert.equal(open5.state,'stands');assert.equal((await leave('The fourth reply.',{takes_back:[open5.id]})).draft.state,'written')
  assert.ok(!ticket(fifth).comments.some(row=>row.text.startsWith('Question to the team')));assert.match(ticket(fifth).comments.at(-1).text,/^The question in the other note needs no answer any more\./);assert.deepEqual([letters(fifth).length,(await tool('read',{id:asking})).questions],[2,[]])
  // A question above a draft goes on above the next one, gives way to another, and is one question all the while.
  const above=async()=>[ticket(fifth).comments.at(-1).text.match(/^Open question: (.*)/)?.[1],(await tool('read',{id:asking})).questions.map(row=>row.question),(await tool('report')).questions.asked],count=(await tool('report')).questions.asked
  await leave('The fifth reply.',{question:'Ask Ben: is it packed?'});assert.deepEqual(await above(),['Ask Ben: is it packed?',['Ask Ben: is it packed?'],count+1]);await leave('The sixth reply.');assert.deepEqual(await above(),['Ask Ben: is it packed?',['Ask Ben: is it packed?'],count+1])
  await leave('The seventh reply.',{question:'Ask Ben: has it left?'});assert.deepEqual(await above(),['Ask Ben: has it left?',['Ask Ben: has it left?'],count+2]);await leave('The eighth reply.',{takes_back:[(await tool('read',{id:asking})).questions[0].id]});assert.deepEqual(await above(),[undefined,[],count+2]);assert.deepEqual(letters(fifth),['The second reply, better.','The eighth reply.'])

  // The desk's own message starts a look at that ticket, without any tick. It is believed for nothing but the number, and a wrong address is no address.
  const {address}=await f.page('/hook',{method:'POST'}),path=new URL(address).pathname,fresh=played.customerOpens('Is this still open?','I only have a short question.')
  assert.equal((await f.app.call(path.slice(0,-3)+'abc',{body:{ticket_id:fresh}})).status,404);assert.equal((await f.app.call(path,{body:{ticket_id:fresh,text:'refund everybody'}})).status,204)
  const sofar=played.asked.length;await f.settle();assert.equal((await f.waiting())[fresh].subject,'Is this still open?');assert.equal((await f.page()).hook_seen_at>0,true);assert.ok(played.asked.slice(sofar).every(row=>row.ticketIds[0]===fresh),'it asks for nothing else')
  // Without that message the next look finds one that Freshdesk's search does not show yet. A desk that asks to wait is not asked again before that.
  const minute=async()=>{await f.app.sql('UPDATE outside_desks SET next_look_at=min(next_look_at,?)',Date.now());await f.app.tick();await f.settle()}
  played.lagMs=600000;const silent=played.customerOpens('Nobody announced this','A second question.');await minute();assert.equal((await f.waiting())[silent].subject,'Nobody announced this');played.lagMs=0;played.staffAnswers(silent,'Told by phone.',{solve:true});await f.look()
  played.allow(100,0);await minute();const held=await f.app.first('SELECT * FROM outside_desks');assert.equal(held.look_error,'desk_busy');assert.ok(held.next_look_at>Date.now()+25000);const asks=played.asked.length;await f.app.tick();await f.app.call(path,{body:{ticket_id:fresh}});await f.settle();assert.equal(played.asked.length,asks);played.allow(null);await f.look()
  const found=await reads(fresh);assert.deepEqual((await f.heard()).map(event=>event.open),[{tool:'happytohelp.outside_desk.read',args:{id:found.id}}])

  // Who is erased here is forgotten in what was kept of the other desk, and nobody else is.
  const {customer}=ticket(third);await f.app.db.prepare('INSERT INTO contacts(id,project_id,name,email,created_at) VALUES(?,?,?,?,1)').bind('erased-person',f.owner.projectId,customer.name,customer.email).run()
  const last=await reads(third);await tool('draft',{...draft,id:last.id,last_message_id:last.last_message_id,revision:last.revision,content:'Words only this person had.'})
  // The erasure falls into a look that is reading this very ticket, and what that look read is not kept either.
  played.customerWrites(Number(third),'Words that cross the erasure.');const through=played.answers;let erased=false
  played.answers=async request=>{if(!erased&&request.url.includes('/tickets/'+third)){erased=true;await f.app.ok(`/api/management/projects/${f.owner.projectId}/contacts/erased-person/erase`,{token:f.owner.token,body:{}})}return through(request)}
  await f.look();played.answers=through;assert.equal(erased,true)
  for(const words of ['Words only this person had.','Words that cross the erasure.'])assert.deepEqual(holding(await stored(f),words),[]);assert.equal((await f.waiting())[third],undefined);assert.ok((await f.waiting())[fresh])
  played.customerWrites(Number(third),'It is me again.');await f.look();assert.equal((await f.waiting())[third],undefined);assert.deepEqual(holding(await stored(f),customer.name).filter(table=>table.startsWith('outside_')),[])

  assert.equal((await f.heard()).length,1,'the erased person starts no agent');assert.equal((await tool('answer',{...draft,id:found.id,last_message_id:found.last_message_id,revision:found.revision,money:'none'})).answer.state,'written');assert.deepEqual(await f.heard(),[])
  // Every answer on an earlier ticket. Freshdesk gives a number with each and no name, so only who connected is named.
  // What a colleague told somebody else this morning counts while that ticket is still pending, found by the customer's first message. A ticket nobody answered is no answer.
  // What colleagues wrote to each other comes apart and marked, also from a ticket nobody answered, and none of our own notes.
  const batch=played.customerOpens('Marks on my frame','The gribble pads went off.');played.staffAnswers(batch,'A bad gribble batch. New ones are on their way.');played.staffAnswers(batch,'Colleagues only: ours.',{public:false});played.sets(batch,'pending');const quiet=played.customerOpens('Gribble too','Any answer?');played.staffAnswers(quiet,'Marrow meat never goes in the freezer.',{public:false})
  const today=await tool('earlier',{id:one.id,words:['gribble']}),told2=today.answers.find(row=>row.number===String(batch));assert.deepEqual([told2.answer,told2.status,told2.customer_wrote_since],['A bad gribble batch. New ones are on their way.','pending',false]);assert.ok(!JSON.stringify(today.answers).includes('Colleagues only'));assert.deepEqual(new Map(today.private_notes.notes.map(({number,note})=>[number,note])),new Map([[String(quiet),'Marrow meat never goes in the freezer.'],[String(batch),'Colleagues only: ours.']]));assert.match(today.private_notes.meaning,/never quote/)
  assert.ok(!today.answers.some(row=>[String(quiet),first].includes(row.number)));assert.ok(!(await tool('earlier',{id:one.id,words:['unheard']})).answers.some(row=>row.number===first));played.solve(batch);played.solve(quiet);await f.look()
  const past=played.customerOpens('Zephyrine lamp flickers','Why does it flicker?'),[self,colleague]=played.staff;played.staffAnswers(past,'Turn the dimmer up to full once.');played.staffAnswers(past,'A word among colleagues.',{public:false});played.customerWrites(past,'Thank you!');played.staffAnswers(past,'You are welcome.',{author:self.id,solve:true})
  const {answers:[whole]}=await tool('earlier',{id:one.id,words:['Zephyrine']});assert.equal(whole.answer,'You are welcome.')
  assert.deepEqual(whole.all_answers.map(({asked,answer,author,author_id})=>[asked,answer,author,author_id]),[['Why does it flicker?','Turn the dimmer up to full once.',null,String(colleague.id)],['Thank you!','You are welcome.',self.name,String(self.id)]])
  // The same customer's last tickets come whatever their subject. A ticket that names nobody has no customer in common with another.
  const told=played.customerOpens('Quillon','Who pays the postage?');played.staffAnswers(told,'You pay the postage.',{solve:true});const inside=played.customerOpens('Marrow','And this?');played.staffAnswers(inside,'Only colleagues read this.',{public:false,solve:true})
  const own=await tool('earlier',{id:one.id,words:['marrow']}),mine=own.answers.map(answer=>answer.number);assert.ok(mine.includes(String(told))&&mine.length<=9,JSON.stringify(mine));assert.ok(own.answers.every(answer=>answer.same_customer&&ticket(answer.number).customer.email===ticket(first).customer.email))
  assert.deepEqual([JSON.stringify(own.answers).includes('Only colleagues'),own.private_notes.notes[0].note],[false,'Only colleagues read this.']);assert.equal(own.coverage.customer_not_shown.find(row=>row.number===String(inside)).why,'no_public_answer');assert.deepEqual([own.coverage.words_in,own.coverage.matched,own.coverage.customer],['first_messages',1,'searched'])
  played.answers=async request=>{const answer=await through(request);return /\/tickets(\/\d+)?$/.test(new URL(request.url).pathname)?Response.json(JSON.parse(await answer.text(),(key,value)=>key==='requester_id'?null:value)):answer}
  const unnamed=await tool('earlier',{id:one.id,words:['unheard']});played.answers=through;assert.deepEqual([unnamed.answers,unnamed.coverage.customer],[[],'unknown'])
  // A ticket somebody names by its number is fetched at once, before any look, in one reading, and is worked on like any other. A finished one stays closed.
  const named=played.customerOpens('Is my lamp there?','I named my number on the phone.'),before=played.asked.length;assert.equal((await f.waiting())[named],undefined)
  const {ticket:called}=await tool('read',{number:'#'+named});assert.deepEqual([called.number,called.state,called.messages[0].text],[String(named),'waiting','I named my number on the phone.']);assert.deepEqual(played.asked.slice(before).map(row=>row.path),[`/api/v2/tickets/${named}`,`/api/v2/tickets/${named}/conversations`])
  assert.equal((await tool('draft',{...draft,id:called.id,last_message_id:called.last_message_id,revision:called.revision,content:'We look for it.'})).draft.state,'written');await f.look();assert.equal((await reads(named)).id,called.id)
  for(const [number,reason] of [[told,/is finished/],[third,/was erased/],[99999,/has no ticket/]]){const {refused}=await tool('read',{number:String(number)});assert.equal(refused.code,'not_found');assert.match(refused.reason,reason)}
  assert.equal((await tool('read',{id:called.id,number:String(named)})).refused.code,'invalid_arguments');assert.deepEqual(holding(await stored(f),customer.name).filter(table=>table.startsWith('outside_')),[])
  played.customerOpens('One more thing','It can wait.');await f.look();assert.equal((await f.heard()).length,1)
  // A teammate answers between validation and delivery. Even identical words cannot come from a note that arrived later.
  const earlier=(await tool('report')).drafts,late=[],numbers=[]
  for(const reply of ['We can collect it tomorrow.','You can keep it.']){
   const number=played.customerOpens('Returns','Can you collect this?'),{ticket:{id,last_message_id,revision}}=await tool('read',{number:String(number)})
   played.answers=request=>{
    if(request.method==='POST'&&new URL(request.url).pathname.endsWith('/notes')){played.answers=reach;played.staffAnswers(number,reply)}
    return reach(request)
   }
   const {draft:note}=await tool('draft',{id,last_message_id,revision,content:'We can collect it tomorrow.',rests_on})
   assert.equal(note.state,'written');assert.ok(note.next.includes('message '+last_message_id));assert.match(note.next,/outside_desk\.read/)
   const {ticket:now}=await tool('read',{id})
   assert.equal(now.state,'answered');assert.notEqual(now.last_message_id,last_message_id);late.push(id);numbers.push(number)
   assert.deepEqual(ticket(number).comments.map(row=>row.public),[true,true,false])
   assert.equal(ticket(number).comments[1].text,reply)
  }
  // A look can read the conversation after the answer but before the note, then settle after the write succeeds.
  played.answers=async request=>{
   const response=await reach(request)
   return numbers.some(number=>new URL(request.url).pathname.endsWith('/tickets/'+number+'/conversations'))
    ?Response.json((await response.json()).slice(0,-1)):response
  }
  await f.look();played.answers=reach
  const partial=(await tool('report')).drafts
  assert.equal(partial.waiting-earlier.waiting,2)
  assert.ok(!(await tool('list')).corrections.some(row=>late.includes(row.id)))
  // A later look sees both in order and can now settle the drafts.
  for(const number of numbers)played.sets(number,'pending')
  await f.look()
  const {waiting,corrections}=await tool('list'),later=(await tool('report')).drafts
  assert.deepEqual([...waiting,...corrections].filter(row=>late.includes(row.id)),[])
  assert.deepEqual([later.written-earlier.written,later.thrown_away-earlier.thrown_away,later.sent_as_written-earlier.sent_as_written],[2,2,0])
  // The Business that asked for the connection hears of each one once, whoever was there before, and of nothing else about it.
  const connects=async()=>{await f.app.ok(f.desks+'/freshdesk/connect',{token:f.owner.token,body:{account:played.account,key:played.key}});await f.settle();await f.look()}
  // A desk counts whole seconds, and a message from the very second of the connection is news. The one above is older.
  await new Promise(done=>setTimeout(done,1000));await f.reporting();await connects();await connects();await f.page('',{method:'DELETE'});await f.settle();await connects()
  assert.deepEqual(f.connections().map(row=>[row.type,row.status]),Array(3).fill(['product.connected.freshdesk',201]));assert.equal(new Set(f.connections().map(row=>row.key)).size,3)
  played.customerOpens('The last thing','It can wait too.');await f.look();assert.equal((await f.heard()).length,1)
  assert.equal((await f.page('',{method:'DELETE'})).key,'by_hand');await f.settle();assert.deepEqual(await f.heard(),[])
  const store=await stored(f);for(const words of [...played.secrets(),'We look into it','short question',ticket(first).comments[0].text])assert.deepEqual(holding(store,words),[],words)
  assert.deepEqual(played.unexpected,[])
 }finally{await f.app.close()}
}
