import assert from 'node:assert/strict'
import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto'
import {accessToken,autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const start='happytohelp.conversations.start',mark='happytohelp.people.do_not_write',reply='happytohelp.conversations.reply'
const read='happytohelp.conversations.read',operation='happytohelp.operations.read',status='happytohelp.conversations.status'

/** An agent writes first: to a class with one person who asked to be left alone and one bounced
 * address, while agents are paused, and to someone who asked not to be written to and wrote again.
 * Runs inside the external-actions journey, with its owner, mail edge and standing yes for replies. */
export async function startedConversationsJourney({app,native,call,rpc,context,owner,adopt,ask,answer,mail,carrying,settle,standing,inbound,bindings}){
 const project=owner.projectId,P=`/api/management/projects/${project}`,run=randomUUID().slice(0,8)
 const done=response=>{assert.equal(response.outcome,'done',JSON.stringify(response));return response.result}
 const ticketOf=async id=>done(await call(read,{id})).ticket
 const receive=async(name,text)=>{
  const from=`${name}-${run}@example.test`,id=(await inbound({from,subject:'About my class',text})).conversationId
  const {messages}=done(await call(read,{id}))
  return {id,from,message:messages.at(-1).id,contact:(await native('/api/conversations/'+id)).contact_id}
 }
 const answerArgs=async(id,content)=>{const row=await ticketOf(id);return {id,content,revision:row.revision,last_message_id:row.last_message_id,money:'none',idempotency_key:randomUUID()}}
 const to=address=>mail().filter(item=>item.to.includes(address))

 // The mark rests on a message the person wrote. A teammate's words or a guess cannot carry it.
 const alone=await receive('alone','Please do not write to me again.')
 await settle()
 const heard=to(alone.from).length
 assert.equal(heard,0,'a message asking for no more mail gets no automatic receipt')
 assert.equal((await call(mark,{id:alone.contact,do_not_write:true,idempotency_key:randomUUID()})).code,'invalid_arguments')
 const other=await receive('bounced','Is my place confirmed?')
 assert.equal((await call(mark,{id:alone.contact,do_not_write:true,message_id:other.message,idempotency_key:randomUUID()})).code,'invalid_arguments')
 const marked=done(await call(mark,{id:alone.contact,do_not_write:true,message_id:alone.message,idempotency_key:randomUUID()}))
 assert.equal(marked.do_not_write.message_id,alone.message)
 assert.match(marked.effect,/Held back: .*first messages.* Still sent: a direct reply/)
 assert.deepEqual((await ticketOf(alone.id)).do_not_write,marked.do_not_write)

 // One address bounced on an earlier answer.
 const bouncedText='Your place is confirmed '+run
 done(await call(reply,await answerArgs(other.id,bouncedText)))
 await settle()
 const {provider_id}=await app.first("SELECT provider_id FROM email_deliveries WHERE recipient=? AND state='sent' AND id LIKE 'message:%' ORDER BY created_at DESC LIMIT 1",other.from)
 const key=randomBytes(32),stamp=String(Math.floor(Date.now()/1000)),event='msg_'+randomUUID()
 await app.configure({...bindings,RESEND_WEBHOOK_SECRET:'whsec_'+key.toString('base64'),RATE_LIMITS:JSON.stringify({outboundNoticesPerProjectMinute:4})})
 const bounce=JSON.stringify({type:'email.bounced',created_at:new Date().toISOString(),data:{email_id:provider_id,to:[other.from]}})
 await app.ok('/api/integrations/email/resend/events',{raw:true,body:bounce,headers:{'Content-Type':'application/json','svix-id':event,'svix-timestamp':stamp,
  'svix-signature':'v1,'+createHmac('sha256',key).update(event+'.'+stamp+'.'+bounce).digest('base64')}})

 // A class of thirteen, named by id or by address.
 const pupils=[]
 for(let index=1;index<=11;index++){
  const email=`pupil-${index}-${run}@example.test`
  pupils.push({email,id:(await native(P+'/contacts',{body:{name:'Pupil '+index,email}})).data.id})
 }
 const people=[...pupils.map((pupil,index)=>index%2?pupil.id:pupil.email),alone.from,other.contact]
 const args={people,subject:'Thursday class moves to Friday',content:'The class on Thursday moves to Friday at the same time. '+run,idempotency_key:randomUUID()}
 const unscoped=await rpc('tools/call',{name:start,arguments:args},await accessToken(context,{scope:reply}))
 assert.equal(unscoped.data.error.data.code,'insufficient_scope','a grant to reply does not let an agent write first')
 const held=await ask(start,args)
 assert.deepEqual([...held.view.summary.recipients].sort(),pupils.map(pupil=>pupil.email).sort(),'the owner sees exactly who gets it')
 assert.ok(held.view.summary.items.some(item=>item.includes(args.content)))
 for(const contact of [alone.contact,other.contact])assert.ok(held.view.summary.items.some(item=>item.startsWith('Left out.')&&item.endsWith(`(${contact})`)))
 assert.match(held.view.standing.words,/once/)
 await settle()
 assert.equal(carrying(args.content).length,0,'nothing leaves before the yes')
 assert.equal((await call(start,args)).outcome,'pending','a repeat asks nothing new')
 assert.equal((await answer(held)).data.approval.state,'executed')
 const sent=done(await call(start,args))
 assert.deepEqual(sent.started.map(person=>person.id).sort(),pupils.map(pupil=>pupil.id).sort())
 assert.equal(new Set(sent.started.map(person=>person.conversation_id)).size,pupils.length,'one conversation each')
 assert.deepEqual(sent.skipped.map(({person,reason})=>[person,reason]),[[alone.from,'do_not_write'],[other.contact,'bad_address']])

 // The workspace's limit paces the rest instead of losing them, and the agent reads back who got it.
 await settle()
 const progress=async()=>done(await call(operation,{id:sent.operation})).operation.people
 const waiting=(await progress()).filter(person=>person.email_status.state==='queued')
 assert.ok(waiting.length>0&&carrying(args.content).length===pupils.length-waiting.length,'mail over the limit waits its turn')
 await app.configure({RATE_LIMITS:JSON.stringify({outboundNoticesPerProjectMinute:60})})
 await settle()
 assert.ok((await progress()).every(person=>person.email_status.state==='sent'),JSON.stringify(await progress()))
 const letters=carrying(args.content)
 assert.deepEqual(letters.map(letter=>letter.to).sort(),pupils.map(pupil=>[pupil.email]).sort())
 for(const letter of letters){
  assert.ok(letter.subject.startsWith(args.subject))
  assert.ok(pupils.every(pupil=>letter.to[0]===pupil.email||!JSON.stringify(letter).includes(pupil.email)),'nobody sees another address')
 }
 assert.deepEqual(done(await call(start,args)),sent,'the same call answers with the same receipt')
 assert.equal((await call(start,{...args,content:'Changed'})).code,'idempotency_conflict')
 await settle()
 assert.equal(carrying(args.content).length,pupils.length,'and sends nothing twice')
 // That yes covered that text and those people. The next message asks again, and a no sends nothing.
 assert.equal(await standing(start+'.once'),undefined)
 const another=await ask(start,{people:[pupils[0].id],subject:'Bring a coat',content:'Bring a coat on Friday. '+run,idempotency_key:randomUUID()})
 assert.deepEqual(another.view.summary.target,{id:pupils[0].id,name:'Pupil 1'})
 assert.equal((await answer(another,'reject')).data.approval.state,'rejected')
 await settle()
 assert.equal(carrying('Bring a coat').length,0)
 const nobody=await call(start,{people:[alone.contact],subject:'Hello',content:'Hello again',idempotency_key:randomUUID()})
 assert.equal(nobody.code,'recipient_unavailable')

 // A customer of the shop who never wrote. The owner is asked about this one person, also where the policy lets outside
 // messages go by themselves, and only the yes adds them. Whoever asked for no mail stays refused.
 const newcomer=`paula-${run}@example.test`,contacts=()=>app.first('SELECT count(*) n FROM contacts WHERE lower(email)=?',newcomer)
 const introduce=(email,content)=>({new_person:{email,name:'Paula Lamp',known_from:'Bought a lamp in the shop on 3 April'},subject:'Your lamp ships',content:`${content} ${run}`,idempotency_key:randomUUID()})
 const leftOut=async args=>(await rpc('tools/call',{name:start,arguments:args})).data.result._meta['com.runeditrun/error'].skipped.map(person=>person.reason)
 assert.deepEqual(await leftOut({people:[newcomer],subject:'Your lamp ships',content:'Your lamp ships.',idempotency_key:randomUUID()}),['not_found'])
 assert.deepEqual(await leftOut(introduce(alone.from,'Hello again.')),['do_not_write'])
 const allowed=autonomousPolicy()
 await adopt({...allowed,rules:[...allowed.rules,{id:'outside-limit',class:'external',seed:'happytohelp',do:'autonomous',max_per_day:1000}]})
 const refusedPerson=await ask(start,introduce(newcomer,'Your lamp ships on Tuesday.'))
 assert.equal((await answer(refusedPerson,'reject')).data.approval.state,'rejected')
 assert.equal((await contacts()).n,0,'a no adds nobody')
 const lamp=introduce(newcomer,'Your lamp ships on Monday.'),asked=await ask(start,lamp)
 assert.deepEqual(asked.view.summary.recipients,[newcomer])
 for(const shown of [lamp.content,'Bought a lamp in the shop on 3 April',newcomer])assert.ok(asked.view.summary.items.some(item=>item.includes(shown)),'the owner reads '+shown)
 assert.equal((await contacts()).n,0,'nobody is added before the yes')
 assert.equal((await answer(asked)).data.approval.state,'executed')
 const added=done(await call(start,lamp))
 await settle()
 assert.equal((await contacts()).n,1)
 assert.deepEqual(carrying(lamp.content).map(letter=>letter.to),[[newcomer]])
 assert.deepEqual(done(await call(start,lamp)),added)
 await settle()
 assert.equal(carrying(lamp.content).length,1,'and is written to once')
 // An address a teammate chose for somebody here is that person: the owner is not told of a stranger, and nobody is added.
 const chosen=`chosen-${run}@example.test`,known=(await native(P+'/contacts',{body:{name:'Known Person',email:`known-${run}@example.test`}})).data.id
 await native(`${P}/contacts/${known}`,{method:'PUT',body:{provided_email:chosen}})
 const same=await ask(start,introduce(chosen,'Your chair ships on Monday.'))
 assert.deepEqual([same.view.summary.target.id,same.view.summary.recipients],[known,[chosen]])
 assert.ok(!same.view.summary.items.some(item=>item.includes('has never written here')))
 assert.equal((await answer(same,'reject')).data.approval.state,'rejected')
 // What the owner reads is what the agent wrote, and whoever was erased is not brought back.
 const turned=introduce(`turned-${run}@example.test`,'Your chair ships.')
 turned.new_person.name='Paula \u202egnihtemos'
 assert.equal((await call(start,turned)).code,'invalid_arguments')
 await native(`${P}/contacts/${added.started[0].id}/erase`,{body:{}})
 assert.deepEqual(await leftOut(introduce(newcomer,'Hello again.')),['unavailable'])
 await adopt()

 // A message that still waits its turn is not sent to a person who asks for that meanwhile, nor after agents were paused.
 const limit=outboundNoticesPerProjectMinute=>app.configure({RATE_LIMITS:JSON.stringify({outboundNoticesPerProjectMinute})})
 const queued=async(people,content)=>{
  await limit(1)
  // The limit counts fixed clock minutes. Mark the next one spent, so a minute that turns here frees nothing. Write the
  // row itself: the scheduled pass removes an ended minute's row, and with none left the first message would go.
  const next=(Math.floor(Date.now()/60000)+1)*60000
  await app.db.prepare("INSERT INTO abuse_counters(key,window_start,used,expires_at) VALUES(?,?,1,?) ON CONFLICT(key) DO UPDATE SET window_start=excluded.window_start,used=1,expires_at=excluded.expires_at")
   .bind('rate:outboundNoticesPerProjectMinute:'+createHash('sha256').update(project).digest('hex'),next,next+60000).run()
  const args={people:people.map(pupil=>pupil.id),subject:'Friday class',content:`${content} ${run}`,idempotency_key:randomUUID()}
  assert.equal((await answer(await ask(start,args))).data.approval.state,'executed')
  const {operation:id}=done(await call(start,args));await settle()
  assert.equal(carrying(args.content).length,0,'over the limit it waits')
  return async()=>{await limit(60);await settle();return Object.fromEntries(done(await call(operation,{id})).operation.people.map(person=>[person.id,person.email_status.state]))}
 }
 const [stays,leaves]=pupils.slice(5,7),released=await queued([stays,leaves],'Bring your own mat.')
 const asks=await receive('pupil-7','No more messages please.')
 assert.equal(asks.contact,leaves.id)
 done(await call(mark,{id:leaves.id,do_not_write:true,message_id:asks.message,idempotency_key:randomUUID()}))
 const states=await released()
 assert.equal(states[stays.id],'sent');assert.notEqual(states[leaves.id],'sent')
 assert.deepEqual(carrying('Bring your own mat.').map(letter=>letter.to),[[stays.email]])
 const resumed=await queued([stays],'The room is cold.')
 await adopt(autonomousPolicy(),{paused:true})
 await limit(60);await settle()
 await adopt()
 assert.ok(!['queued','sent'].includes((await resumed())[stays.id]),'a pause ends it, and it is not sent later')
 assert.equal(carrying('The room is cold.').length,0)

 // They write again. A deliberate answer reaches them and carries the mark.
 const again=await receive('alone','One question after all: is my towel back?')
 const direct=done(await call(reply,await answerArgs(again.id,'Yes, your towel is back. '+run)))
 assert.match(direct.message.do_not_write,/asked not to be written to/)
 await settle()
 assert.equal(to(alone.from).length,heard+1)
 // The automatic mail another person gets when their ticket closes is not sent to them.
 const close=async id=>done(await call(status,{id,version:(await ticketOf(id)).ticket_version,status_id:'closed',idempotency_key:randomUUID()}))
 const neighbour=await receive('neighbour','Is my towel back?')
 await settle()
 const before=to(neighbour.from).length
 await close(neighbour.id);await close(again.id)
 await settle()
 assert.equal(to(neighbour.from).length,before+1)
 assert.equal(to(alone.from).length,heard+1,'automatic mail leaves them alone')
 // A direct reply on the closed ticket is a deliberate act as well, and carries the mark on its follow-up.
 const followed=done(await call(reply,{...await answerArgs(again.id,'Your towel arrives on Monday. '+run),follow_up:true}))
 assert.match(followed.message.do_not_write,/asked not to be written to/)
 await settle()
 assert.equal(to(alone.from).length,heard+2)
 // Taking it back is one act, for an agent or a teammate, and a teammate can set it again.
 assert.equal(done(await call(mark,{id:alone.contact,do_not_write:false,idempotency_key:randomUUID()})).do_not_write,null)
 const path=`${P}/contacts/${alone.contact}/do-not-write`
 await native(path,{method:'PUT',body:{message_id:alone.message}})
 assert.equal((await ticketOf(alone.id)).do_not_write.message_id,alone.message)
 await native(path,{method:'DELETE'})
 await receive('alone','And thank you.')
 await settle()
 assert.equal(to(alone.from).length,heard+3,'confirmations resume')

 // An answer lost after the message was saved is found again, not sent again.
 const lost={people:[pupils[3].id,pupils[4].id],subject:'Bring a towel',content:'Please bring a towel. '+run,idempotency_key:randomUUID()}
 const {path:losing,view}=await ask(start,lost)
 assert.equal((await app.call(losing+'/approve',{body:{revision:view.revision,summary_sha256:view.summary_sha256,yes:view.yes},headers:{Origin:app.origin,Cookie:'h2h_session='+owner.token,
  'x-test-fault':'db-once','x-test-statement':'^SELECT id FROM conversation_outbox WHERE project_id'}})).data.approval.state,'executed')
 const found=done(await call(start,lost))
 assert.deepEqual([found.started.map(person=>person.id),found.skipped],[lost.people,[]])
 await settle()
 assert.equal(carrying(lost.content).length,2)
 // An agent that lost sight of that call tries with a new key. Nobody gets it twice, and it reads whose email nobody can vouch for.
 await app.db.prepare("UPDATE email_deliveries SET state='uncertain' WHERE id=?").bind(`message:${found.started[1].message_id}:notification`).run()
 assert.deepEqual((await leftOut({...lost,idempotency_key:randomUUID()})).sort(),['already_written','may_have_it'])
 await settle()
 assert.equal(carrying(lost.content).length,2)

 // Erasing one person clears them from the class receipt and leaves the others. A waiting ask that names them ends unsent,
 // and one prepared while the erasure starts is not saved.
 const late=(...ids)=>({people:ids,subject:'Room change',content:'We are in room 4. '+run,idempotency_key:randomUUID()})
 const waitingAsk=await ask(start,late(pupils[1].id,pupils[2].id)),racing=late(pupils[1].id)
 const raced=await rpc('tools/call',{name:start,arguments:racing},undefined,{'x-test-statement':'INSERT INTO agent_door_approvals',
  'x-test-before-statement':`UPDATE contacts SET metadata_json=json_set(metadata_json,'$.is_erasing',1) WHERE id='${pupils[1].id}'`})
 assert.ok(raced.status>=400||raced.data.error||raced.data.result?.isError,JSON.stringify(raced.data))
 await app.db.prepare("UPDATE contacts SET metadata_json=json_remove(metadata_json,'$.is_erasing') WHERE id=?").bind(pupils[1].id).run()
 await native(`${P}/contacts/${pupils[1].id}/erase`,{body:{}})
 assert.deepEqual((await progress()).map(person=>person.id).sort(),pupils.filter(pupil=>pupil!==pupils[1]).map(pupil=>pupil.id).sort())
 assert.equal((await app.first("SELECT count(*) n FROM h2h_agent_operations op,json_each(op.result_json,'$.notification_recipient_ids') person WHERE person.value=?",pupils[1].id)).n,0)
 assert.notEqual((await answer(waitingAsk)).data.approval?.state,'executed')
 await settle()
 assert.equal(carrying('We are in room 4.').length,0)
 assert.ok(!JSON.stringify(await app.sql('SELECT saved FROM agent_door_approvals')).includes(pupils[1].email))
 await app.configure({RESEND_WEBHOOK_SECRET:undefined,RATE_LIMITS:undefined})
}
