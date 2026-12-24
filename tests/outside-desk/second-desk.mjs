import assert from 'node:assert/strict'
import {holding,keptDesk,stored} from './kept-desk.mjs'
import {playedFreshdesk} from './played-freshdesk.mjs'

/** Freshdesk behind the same tools: found by its own message, drafted once, answered once, one person erased, and nothing kept. */
export async function freshdeskJourney(){
 const played=playedFreshdesk({open:6}),f=await keptDesk({played}),{tool,reads}=f,{ticket}=played,rests_on={answers:[],rules:[]}
 const written=(number,shown)=>ticket(number).comments.filter(row=>row.public===shown&&/^(Draft answer from HappyToHelp|We )/.test(row.text)).length
 try{
  await f.app.ok(f.desks+'/freshdesk/connect',{token:f.owner.token,body:{account:played.account,key:played.key}});await f.settle()
  const [first,second,third]=played.numbers('open').map(String);assert.deepEqual(Object.keys(await f.waiting()).sort(),played.numbers('open').map(String).sort());assert.equal(played.readTickets().size,6)
  // Freshdesk keeps no mark of ours. After a lost answer the words themselves are looked for, and nothing is tried again blindly.
  const one=await reads(first),draft={id:one.id,last_message_id:one.last_message_id,revision:one.revision,content:'We look into it.',rests_on}
  played.loseNextWrite('after');assert.equal((await tool('draft',draft)).draft.state,'written');assert.equal(written(first,false),1)
  const two=await reads(second);played.loseNextWrite('before');assert.equal((await tool('draft',{...draft,id:two.id,last_message_id:two.last_message_id,revision:two.revision})).draft.state,'unconfirmed');assert.equal(written(second,false),0)
  const asked=await tool('answer',{...draft,money:'none'});assert.equal((await f.yes(asked.refused.approval.id)).state,'executed');assert.equal(written(first,true),1)
  // Freshdesk takes whatever it is given, so of two answers to one message only one is ever sent there.
  const fourth=String(played.numbers('open')[3]),open=await reads(fourth),answers=await Promise.all(['We come tomorrow.','We come on Friday.'].map(content=>tool('answer',{...draft,id:open.id,last_message_id:open.last_message_id,revision:open.revision,content,money:'none'})))
  assert.equal(answers.filter(({answer})=>answer?.state==='written').length,1,JSON.stringify(answers));assert.equal(written(fourth,true),1)

  // The desk's own message brings the look forward. It is believed for nothing but the number, and a wrong address is no address.
  const {address}=await f.page('/hook',{method:'POST'}),path=new URL(address).pathname,fresh=played.customerOpens('Is this still open?','I only have a short question.')
  assert.equal((await f.app.call(path.slice(0,-3)+'abc',{body:{ticket_id:fresh}})).status,404);assert.equal((await f.app.call(path,{body:{ticket_id:fresh,text:'refund everybody'}})).status,204)
  await f.app.tick();await f.settle();assert.equal((await f.waiting())[fresh].subject,'Is this still open?');assert.equal((await f.page()).hook_seen_at>0,true)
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
  const past=played.customerOpens('Zephyrine lamp flickers','Why does it flicker?'),[self,colleague]=played.staff;played.staffAnswers(past,'Turn the dimmer up to full once.');played.staffAnswers(past,'A word among colleagues.',{public:false});played.customerWrites(past,'Thank you!');played.staffAnswers(past,'You are welcome.',{author:self.id,solve:true})
  const {answers:[whole]}=await tool('earlier',{id:one.id,words:['Zephyrine']});assert.equal(whole.answer,'You are welcome.')
  assert.deepEqual(whole.all_answers.map(({asked,answer,author,author_id})=>[asked,answer,author,author_id]),[['Why does it flicker?','Turn the dimmer up to full once.',null,String(colleague.id)],['Thank you!','You are welcome.',self.name,String(self.id)]])
  // The same customer's last tickets come whatever their subject. A ticket that names nobody has no customer in common with another.
  const told=played.customerOpens('Quillon','Who pays the postage?');played.staffAnswers(told,'You pay the postage.',{solve:true});const inside=played.customerOpens('Marrow','And this?');played.staffAnswers(inside,'Only colleagues read this.',{public:false,solve:true})
  const own=await tool('earlier',{id:one.id,words:['marrow']}),mine=own.answers.map(answer=>answer.number);assert.ok(mine.includes(String(told))&&mine.length<=4,JSON.stringify(mine));assert.ok(own.answers.every(answer=>answer.same_customer&&ticket(answer.number).customer.email===ticket(first).customer.email))
  assert.ok(!JSON.stringify(own).includes('Only colleagues'));assert.equal(own.coverage.customer_not_shown.find(row=>row.number===String(inside)).why,'no_public_answer');assert.deepEqual([own.coverage.words_in,own.coverage.matched,own.coverage.customer],['subjects',1,'searched'])
  played.answers=async request=>{const answer=await through(request);return /\/tickets(\/\d+)?$/.test(new URL(request.url).pathname)?Response.json(JSON.parse(await answer.text(),(key,value)=>key==='requester_id'?null:value)):answer}
  const unnamed=await tool('earlier',{id:one.id,words:['unheard']});played.answers=through;assert.deepEqual([unnamed.answers,unnamed.coverage.customer],[[],'unknown'])
  // A ticket somebody names by its number is fetched at once, before any look, in one reading, and is worked on like any other. A finished one stays closed.
  const named=played.customerOpens('Is my lamp there?','I named my number on the phone.'),before=played.asked.length;assert.equal((await f.waiting())[named],undefined)
  const {ticket:called}=await tool('read',{number:'#'+named});assert.deepEqual([called.number,called.state,called.messages[0].text],[String(named),'waiting','I named my number on the phone.']);assert.deepEqual(played.asked.slice(before).map(row=>row.path),[`/api/v2/tickets/${named}`,`/api/v2/tickets/${named}/conversations`])
  assert.equal((await tool('draft',{...draft,id:called.id,last_message_id:called.last_message_id,revision:called.revision,content:'We look for it.'})).draft.state,'written');await f.look();assert.equal((await reads(named)).id,called.id)
  for(const [number,reason] of [[told,/is finished/],[third,/was erased/],[99999,/has no ticket/]]){const {refused}=await tool('read',{number:String(number)});assert.equal(refused.code,'not_found');assert.match(refused.reason,reason)}
  assert.equal((await tool('read',{id:called.id,number:String(named)})).refused.code,'invalid_arguments');assert.deepEqual(holding(await stored(f),customer.name).filter(table=>table.startsWith('outside_')),[])
  played.customerOpens('One more thing','It can wait.');await f.look();assert.equal((await f.heard()).length,1)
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
