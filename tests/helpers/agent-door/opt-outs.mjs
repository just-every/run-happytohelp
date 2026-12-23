import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {accessToken} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const changes='happytohelp.opt_outs.changes',bring='happytohelp.opt_outs.bring',mark='happytohelp.people.do_not_write'
const people='happytohelp.people.read',read='happytohelp.conversations.read',start='happytohelp.conversations.start'

/** An agent keeps "never write to me again" the same in the company's tools: it reads what changed here
 * since last time and brings in what people told another tool. Runs inside the external-actions journey. */
export async function optOutsJourney({app,native,call,rpc,context,owner,ask,answer,inbound}){
 const project=owner.projectId,P=`/api/management/projects/${project}`,run=randomUUID().slice(0,8)
 const at=name=>`${name}-${run}@example.test`
 const done=response=>{assert.equal(response.outcome,'done',JSON.stringify(response));return response.result}
 const receive=async(name,text)=>{
  const {conversationId:id}=await inbound({from:at(name),subject:'About my class',text})
  const {messages,ticket}=done(await call(read,{id}))
  return {id,from:at(name),message:messages.at(-1).id,contact:ticket.requester_id}
 }
 const setMark=(person,on)=>call(mark,{id:person.contact,do_not_write:on,...(on?{message_id:person.message}:{}),idempotency_key:randomUUID()})
 const catchUp=async cursor=>{const page=done(await call(changes,cursor?{cursor}:{}));return page.more?{...page,changes:[...page.changes,...(await catchUp(page.cursor)).changes]}:page}

 // Out: every mark set or taken back since the last cursor, each once and with where it came from.
 let {cursor}=await catchUp()
 const next=async()=>{const page=await catchUp(cursor);assert.deepEqual((await catchUp(cursor)).changes,page.changes,'the same cursor reads the same');cursor=page.cursor;return page}
 assert.deepEqual((await next()).changes,[])
 const anna=await receive('anna','Please never write to me again.')
 assert.deepEqual((await next()).changes,[],'a wish nobody marked is not reported as a mark')
 const annasMark=done(await setMark(anna,true)).do_not_write
 const [set,...others]=(await next()).changes
 assert.deepEqual(others,[])
 assert.deepEqual({change:set.change,scope:set.scope,address:set.address,in_force:set.in_force,contact:set.contact_id,message:set.message_id,tool:set.source.tool,at:Date.parse(set.changed_at)},
  {change:'set',scope:'everything',address:anna.from,in_force:true,contact:anna.contact,message:anna.message,tool:'happytohelp',at:annasMark.at})
 assert.equal(set.address_proven,true,'authenticated mail proves the address')
 assert.deepEqual((await next()).changes,[],'nothing is told twice')
 // One address answers whether that person may be written to, wherever they stand in the whole list.
 const [found,...rest]=done(await call(people,{email:` ${anna.from.toUpperCase()} `})).people
 assert.deepEqual([found.id,found.do_not_write.at,rest],[anna.contact,annasMark.at,[]])
 await native(`${P}/contacts/${anna.contact}`,{method:'PUT',body:{provided_email:at('anna-home')}})
 assert.deepEqual(done(await call(people,{email:at('anna-home')})).people.map(row=>[row.id,row.do_not_write.at]),[[anna.contact,annasMark.at]],'also under the address the team writes to')
 assert.deepEqual(done(await call(people,{email:at('unknown')})).people,[])

 // In: one list from another tool, with a wide wish, a narrow one, a stranger and one that came from here.
 const ben=await receive('ben','Is my class on?'),dora=await receive('dora','Where do I park?')
 const wish=(name,scope,reference,extra={})=>({address:at(name),scope,asked_at:'2026-09-01T09:30:00Z',source:{tool:'synthetic-shop',reference:`${reference}-${run}`},...extra})
 const wishes=[wish('ben','everything','w-1'),wish('dora','newsletter','w-2'),wish('stranger','everything','w-3'),wish('nobody','newsletter','w-4'),
  wish('anna','everything','w-5'),{...wish('anna','everything','x'),source:set.source},wish('ben','everything','w-6',{change:'taken_back'})]
 const list={wishes,idempotency_key:randomUUID()},brought=done(await call(bring,list))
 assert.deepEqual(brought.wishes.map(item=>item.outcome),['held','noted','held','not_here','already_held','own','taken_back_elsewhere'])
 assert.match(brought.holds_back.everything,/first messages/);assert.match(brought.holds_back.newsletter,/nothing/)
 assert.deepEqual(done(await call(bring,list)),brought,'the same call has the same answer')
 const again=done(await call(bring,{wishes,idempotency_key:randomUUID()}))
 assert.deepEqual(again.wishes.map(item=>item.outcome),['known','known','known','not_here','known','own','taken_back_elsewhere'])
 assert.equal(await app.first('SELECT 1 FROM contacts WHERE project_id=? AND email=?',project,at('nobody')),null,'a narrow wish of a stranger stores nobody')
 const carried=(await next()).changes
 assert.deepEqual(carried.map(({address,scope,asked_at,source,in_force})=>[address,scope,Date.parse(asked_at),source.tool,source.reference,in_force]),
  [['ben','everything','w-1'],['dora','newsletter','w-2'],['stranger','everything','w-3']].map(([name,scope,reference])=>[at(name),scope,Date.parse('2026-09-01T09:30:00Z'),'synthetic-shop',`${reference}-${run}`,true]))
 assert.deepEqual(carried.map(item=>item.address_proven),[true,true,false],'an address another tool named is said to be unproven')
 assert.deepEqual(done(await call(read,{id:ben.id})).ticket.do_not_write.source,{tool:'synthetic-shop',reference:'w-1-'+run,asked_at:'2026-09-01T09:30:00.000Z'})
 assert.equal(done(await call(read,{id:dora.id})).ticket.do_not_write,null,'an unsubscribe is not a wish never to be written to')

 // The first message is held for both people who asked, also for the one nobody here had met.
 const first=await ask(start,{people:[at('ben'),at('stranger'),at('dora')],subject:'Class moves',content:'The class moves to Friday. '+run,idempotency_key:randomUUID()})
 assert.deepEqual(first.view.summary.recipients,[dora.from])
 assert.equal((await answer(first,'reject')).data.approval.state,'rejected')

 // Taking the mark back here ends it here only. The list that comes again does not put it back.
 assert.deepEqual(done(await setMark(ben,false)).still_known_to,['synthetic-shop'])
 const [back]=(await next()).changes
 assert.deepEqual([back.change,back.address,back.source,back.in_force],['taken_back',ben.from,carried[0].source,false])
 assert.equal(done(await call(bring,{wishes:[wishes[0]],idempotency_key:randomUUID()})).wishes[0].outcome,'taken_back_here')
 assert.equal(done(await call(read,{id:ben.id})).ticket.do_not_write,null)
 assert.equal(done(await call(bring,{wishes:[{...wish('ben','everything','w-7'),asked_at:new Date().toISOString()}],idempotency_key:randomUUID()})).wishes[0].outcome,'held','a new wish does')
 assert.equal((await next()).changes.length,1)

 // What they wrote is still answered. After that, a wish brought from elsewhere keeps the agent from writing again.
 const say=async content=>{const {ticket}=done(await call(read,{id:ben.id}));return call('happytohelp.conversations.reply',{id:ben.id,content,revision:ticket.revision,last_message_id:ticket.last_message_id,money:'none',idempotency_key:randomUUID()})}
 assert.match(done(await say('Yes, your class is on. '+run)).message.do_not_write,/asked not to be written to/)
 assert.equal((await say('And one more thing. '+run)).code,'recipient_unavailable')

 // The write needs its own grant.
 const unscoped=await rpc('tools/call',{name:bring,arguments:list},await accessToken(context,{scope:mark}))
 assert.equal(unscoped.data.error.data.code,'insufficient_scope')

 // Taking back the mark of somebody only another tool named does not open them to a first message.
 const {id:stranger}=brought.wishes[2],held=async()=>(await ask(start,{people:[at('stranger'),at('dora')],subject:'Class moves',content:'The class moves again. '+run,idempotency_key:randomUUID()})).view.summary.recipients
 await setMark({contact:stranger},false)
 assert.deepEqual(await held(),[dora.from])

 // Erasure wins: the address is gone from the feed and the log, and the same list is refused before it is stored.
 await native(`${P}/contacts/${stranger}/erase`,{body:{}})
 const refused=await rpc('tools/call',{name:bring,arguments:{wishes:[wishes[1],wishes[2]],idempotency_key:randomUUID()}})
 assert.match(JSON.stringify(refused.data.result),/erased here[^"]*: 1\./)
 assert.equal(await app.first('SELECT 1 FROM contacts WHERE project_id=? AND lower(email)=?',project,at('stranger')),null)
 const everything=await catchUp()
 assert.ok(!JSON.stringify(everything).includes(at('stranger')))
 assert.equal(everything.changes.filter(item=>item.address===anna.from).length,1)
}
