import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {accessToken,autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const record='happytohelp.facts.record',list='happytohelp.facts.list',update='happytohelp.facts.update'
const read='happytohelp.conversations.read',reply='happytohelp.conversations.reply',start='happytohelp.conversations.start',draft='happytohelp.conversations.draft'

/** What a shop's other tools say about its customers, from a payment to the answer that mentions it.
 * Runs inside the external-actions journey, with its owner, mail edge and standing yes for replies. */
export async function customerFactsJourney({app,native,call,rpc,context,owner,adopt,ask,answer,mail,carrying,settle,inbound}){
 const project=owner.projectId,P=`/api/management/projects/${project}`,run=randomUUID().slice(0,8),source='Card processor '+run
 const done=response=>{assert.equal(response.outcome,'done',JSON.stringify(response));return response.result}
 const write=(name,args)=>call(name,{...args,idempotency_key:randomUUID()})
 const say=async(...facts)=>done(await write(record,{facts})).facts
 const ticket=async(id,credential)=>done(await call(read,{id},credential)).ticket
 const untold=async()=>done(await call(list,{})).facts.filter(fact=>fact.source===source)
 const now=Date.now(),ago=days=>new Date(now-days*86400000).toISOString()
 const writes=async(name,text)=>{
  const from=`${name}-${run}@example.test`,id=(await inbound({from,subject:'My order',text})).conversationId
  return {id,from,contact:(await native('/api/conversations/'+id)).contact_id}
 }
 const payment=(reference,extra)=>({kind:'payment',text:'Payment received for order '+reference,amount:'49.00',currency:'EUR',happened_at:ago(3),source,reference,...extra})

 // One call carries several facts. None of them sends anything, also not for a person nobody knows yet.
 const ana=await writes('ana','Did my payment arrive?')
 await settle()
 const soon=`later-${run}@example.test`
 const [paid,unknown,nowhere]=await say(payment('p1',{email:ana.from.toUpperCase(),link:'https://pay.example.test/p1'}),payment('p2',{email:soon}),payment('p3'))
 assert.deepEqual([paid.outcome,paid.customer_id,paid.waiting],['recorded',ana.contact,null])
 assert.deepEqual([unknown.customer_id,unknown.waiting,nowhere.waiting],[null,'no_customer','no_address'])
 await settle()
 assert.ok(!mail().some(letter=>JSON.stringify(letter).includes('Payment received')||letter.to.includes(soon)),'recording sends nothing')

 // The agent sees it where it reads the ticket, with source and age, and only with that grant.
 const [seen]=(await ticket(ana.id)).facts.items
 assert.deepEqual([seen.fact_id,seen.amount,seen.currency,seen.source,seen.reference,seen.age_days,seen.told],[paid.fact_id,'49.00','EUR',source,'p1',3,null])
 assert.equal((await ticket(ana.id,await accessToken(context,{scope:read}))).facts,undefined)
 assert.equal((await rpc('tools/call',{name:record,arguments:{facts:[payment('p9')],idempotency_key:randomUUID()}},await accessToken(context,{scope:read}))).data.error.data.code,'insufficient_scope')

 // The same reference is one fact. Saying it again changes nothing, news replaces it, and a late older version does not.
 assert.equal((await say(payment('p1',{email:ana.from,link:'https://pay.example.test/p1'})))[0].outcome,'unchanged')
 const [refunded]=await say(payment('p1',{text:'Payment received, 9.00 paid back',as_of:ago(1)}))
 assert.equal(refunded.outcome,'updated');assert.notEqual(refunded.fact_id,paid.fact_id)
 const [late]=await say(payment('p1',{text:'Payment pending',as_of:ago(2)}))
 assert.deepEqual([late.outcome,late.fact_id],['older',refunded.fact_id])
 assert.equal((await say({...payment('p1'),kind:'order'}))[0].outcome,'other_kind')
 const {facts}=await ticket(ana.id)
 assert.deepEqual([facts.items.length,facts.items[0].text],[1,'Payment received, 9.00 paid back'])
 for(const [extra,words] of [[{amount:'5.00',currency:undefined},/together/],[{happened_at:ago(-3)},/future/],[{happened_at:'2026-02-31'},/date/],[{link:'http://pay.example.test'},/https/]]){
  const refused=await rpc('tools/call',{name:record,arguments:{facts:[JSON.parse(JSON.stringify(payment('bad',extra)))],idempotency_key:randomUUID()}})
  assert.match(JSON.stringify(refused.data),/invalid_arguments/);assert.match(JSON.stringify(refused.data),words)
 }

 // What is new to tell carries what one reply needs. The reply marks it, in the same write as the message.
 const [news]=await untold()
 assert.deepEqual([news.fact_id,news.customer.id,news.customer.do_not_write,news.conversation.id],[refunded.fact_id,ana.contact,false,ana.id])
 const words='Your payment has arrived. '+run
 const tell=(fact,content=words)=>({id:fact.conversation.id,revision:fact.conversation.revision,last_message_id:fact.conversation.last_message_id,content,money:'none',tells:[fact.fact_id]})
 // A draft comes back with where each amount is written down. A wrong one is saved too, beside the record that differs.
 let slot=null
 const drafted=async(content,credential)=>{
  const {id,revision,last_message_id}=tell(news),saved=done(await call(draft,{id,revision,last_message_id,draft_id:slot,content,idempotency_key:randomUUID()},credential)).draft
  slot=saved.id
  return saved.sources
 }
 const amounts=({items})=>items.filter(item=>item.kind==='amount').map(item=>[item.text,item.found,item.written_in.map(from=>from.id),item.says_something_else.map(from=>from.id)])
 assert.deepEqual(amounts(await drafted('We received your payment of 49 €.')),[['49 €','record',[refunded.fact_id],[]]])
 assert.deepEqual(amounts(await drafted('We received your payment of 94 €.')),[['94 €','none',[],[refunded.fact_id]]])
 const narrow=await drafted('We received your payment of 49 €.',await accessToken(context,{scope:read+' '+draft}))
 assert.deepEqual([amounts(narrow),narrow.not_looked_in.includes('facts')],[[['49 €','none',[],[]]],true],'no fact without its grant')
 assert.equal((await write(reply,{...tell(news),tells:[paid.fact_id]})).code,'revision_conflict','an old version is not told')
 assert.equal((await write(reply,{...tell(news),tells:[unknown.fact_id]})).code,'invalid_arguments','nor somebody else’s fact')
 const {message}=done(await write(reply,tell(news)))
 await settle()
 assert.deepEqual(carrying(words).map(letter=>letter.to),[[ana.from]])
 assert.equal((await ticket(ana.id)).facts.items[0].told.message_id,message.id)
 assert.deepEqual(await untold(),[])
 // Something new about the same payment is news again. A refresh of the same words is not.
 await say(payment('p1',{text:'Payment received, 9.00 paid back',as_of:ago(0.5)}))
 assert.deepEqual(await untold(),[])
 const [again]=await say(payment('p1',{text:'Payment received, 19.00 paid back',as_of:ago(0)}))
 assert.deepEqual((await untold()).map(fact=>fact.fact_id),[again.fact_id])
 // The same words again send nothing and mark nothing, and the answer says that the news is still untold.
 assert.match(done(await write(reply,tell((await untold())[0]))).message.already_sent,/still marked as not told/)
 assert.equal(carrying(words).length,1)
 assert.deepEqual((await untold()).map(fact=>fact.fact_id),[again.fact_id])
 done(await write(update,{fact_id:again.fact_id,told:true}))
 assert.deepEqual(await untold(),[])

 // A fact waits for its person, who becomes known by writing from that address. A typed address is not enough.
 const typed=(await native(P+'/contacts',{body:{name:'Typed in',email:`typed-${run}@example.test`}})).data
 const [unproven]=await say({kind:'promise',text:'Will pay by Saturday',happened_at:ago(1),due:'2030-01-05',source,reference:'promise-1',email:typed.email,customer_knows:true})
 assert.deepEqual([unproven.customer_id,unproven.waiting],[null,'address_unproven'])
 const beside=await native('/api/conversations',{body:{projectId:project,contactId:typed.id}})
 assert.deepEqual((await ticket(beside.id)).facts,{items:[],more:0,waiting:1})
 const shown=(await native(`${P}/conversations/${beside.id}/facts`)).data
 assert.deepEqual([shown.facts.length,shown.waiting.map(fact=>fact.reference)],[0,['promise-1']],'a teammate sees it apart')
 await native(`${P}/facts/${unproven.fact_id}`,{method:'PATCH',body:{customer_id:typed.id}})
 const [promise]=(await ticket(beside.id)).facts.items
 assert.equal(promise.due,'2030-01-05');assert.ok(promise.told,'their own promise needs no telling')
 const later=await writes('later','Hello')
 assert.equal(later.from,soon)
 assert.deepEqual((await ticket(later.id)).facts.items.map(fact=>fact.reference),['p2'])
 assert.deepEqual((await native(P+'/facts/waiting')).data.filter(fact=>fact.source===source).map(fact=>fact.reference),['p3'])
 // An explicit customer needs no address, and a match outlives a repeat from the tool.
 assert.equal((await say(payment('p3',{customer:later.contact,as_of:ago(1)})))[0].customer_id,later.contact)
 assert.equal((await say(payment('p3',{as_of:ago(0)})))[0].customer_id,later.contact)
 assert.equal((await say(payment('p4',{customer:'nobody'})))[0].outcome,'customer_unavailable')

 // Writing first tells each person their own fact, after the owner's yes, and a no leaves it untold.
 // Enough room in this minute, whatever the journeys before this one sent: these two leave at once.
 await app.configure({RATE_LIMITS:JSON.stringify({outboundNoticesPerProjectMinute:1000})})
 const parcel=(who,reference)=>({kind:'shipment',text:'Parcel sent, tracking '+reference,happened_at:ago(0),source,reference,customer:who.contact})
 const parcels=await say(parcel(ana,'t1'),parcel(later,'t2')),letter='Your parcel is on its way. '+run
 const args=()=>({people:[ana.contact,later.contact],subject:'Your parcel',content:letter,tells:parcels.map(fact=>fact.fact_id),idempotency_key:randomUUID()})
 const refusedAsk=await ask(start,args())
 assert.ok(refusedAsk.view.summary.items.some(item=>item.includes('tracking t1')),'the owner sees what is marked')
 assert.equal((await answer(refusedAsk,'reject')).data.approval.state,'rejected')
 const waiting=async()=>(await untold()).map(fact=>fact.reference).filter(reference=>/^t/.test(reference)).sort()
 assert.deepEqual(await waiting(),['t1','t2'])
 // The page where the owner answers shows an amount nobody recorded as such, and his yes still sends it.
 const wrong=await ask(start,{...args(),content:letter+' It costs 77.70 EUR.'}),cookie={headers:{Cookie:'h2h_session='+owner.token}}
 assert.match((await app.call(wrong.path.replace('/api',''),cookie)).data,/data-draft-source="none"[^>]*><dt>77\.70 EUR<\/dt><dd><strong>No record found/)
 assert.ok(!JSON.stringify(wrong.view.summary).includes('No record found'),'the words he approves stay the request alone')
 assert.equal((await answer(wrong)).data.approval.state,'executed')
 assert.deepEqual(await waiting(),[])
 // Each first message leaves in its own queue run. Wait for both, then make sure that none goes twice.
 await settle();await app.until(()=>carrying(letter).length>=2,{message:'both approved first messages leave'});await settle()
 assert.equal(carrying(letter).length,2)

 await app.configure({RATE_LIMITS:undefined})

 // Stop holds for facts, as for everything an agent writes.
 await adopt(autonomousPolicy(),{paused:true})
 assert.equal((await write(record,{facts:[payment('p5')]})).code,'agents_paused')
 await adopt()

 // Erasing a person takes their facts out everywhere, and the tool cannot put the same ones back.
 const everything=(await native(`${P}/contacts/${later.contact}/facts`)).data.facts
 assert.deepEqual(everything.map(fact=>fact.reference).sort(),['p2','p3','t2'])
 await native(`${P}/contacts/${later.contact}/erase`,{body:{}})
 const stored=JSON.stringify(await app.sql("SELECT * FROM context_tracked_events WHERE type='CUSTOMER_FACT'"))
 assert.ok(!stored.includes(soon)&&!stored.includes(later.contact)&&!stored.includes('tracking t2'))
 assert.ok(stored.includes('tracking t1'),'other people keep theirs')
 const [back]=await say(payment('p2',{email:soon,as_of:ago(0)}))
 assert.deepEqual([back.outcome,back.fact_id],['erased',null])
}
