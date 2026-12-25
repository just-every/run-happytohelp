import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {seconds,signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {shop} from './ask-owner.mjs'

const headers={'Rer-Business-Today':'v1','Rer-Native-Approval-Press':'v1'}
const preview={press:true,headers}
const reply='happytohelp.conversations.reply'
const publish='happytohelp.articles.publish'

function answers({app,context}){
 const {issuer,installationId,kid,privateKey}=context.signer
 const sign=({business,actor,owner,id,decision,native_owner,tool,rule,summary_sha256,effect},view,choice={})=>{
  const iat=seconds()
  return signJws(privateKey,kid,'rer-native-approval-press+jwt',{v:1,iss:issuer,aud:app.origin,sub:installationId,
   business,manager:actor,owner,approval:id,decision,native_owner,tool,rule,summary_sha256,effect,
   jti:randomUUID(),iat,exp:iat+60,standing:view.standing,version:view.press.version,answer:'yes',...choice})
 }
 const press=async(signed,extra={})=>app.call('/api/rer/native-approval-press',{body:{signed},...extra})
 return {sign,press}
}

export async function nativePressJourney(t){
 const s=await shop(t),{app,owner,today,call,write,args,view,mailed,f}=s,{sign,press}=answers(s)
 const ask=async(name,value)=>(await call(name,value)).request.arguments
 const text='Please leave your parcel at reception.'
 const ticket=await write('west'),request=await ask(reply,await args(ticket,text,'Check the address first.'))
 const ordinary=await today(request)
 assert.equal(ordinary.headers.get('Rer-Native-Approval-Press'),'v1')
 assert.ok(!ordinary.data.press&&!ordinary.data.ask.text&&!ordinary.data.ask.to&&!JSON.stringify(ordinary.data).includes(text))
 for(const change of [{headers},{press:true}]){
  const response=await today(request,change)
  assert.equal(response.status,401)
  assert.ok(!JSON.stringify(response.data).includes(text))
 }
 const {data:one}=await today(request,preview)
 const given=one.press.preview
 assert.deepEqual([given.kind,given.to],['reply',['west@example.test','Widget chat: Customer']])
 assert.ok(given.subject.startsWith('Order of west')&&given.text.includes(text),JSON.stringify(given))
 assert.equal(one.standing,false)
 const signed=await sign(request,one)
 for(const invalid of [signed.slice(0,-8),await sign(request,one,{note:'Not with yes'}),await sign(request,one,{exp:seconds()-1})]){
  assert.equal((await press(invalid)).status,401)
 }
 assert.equal((await press(signed,{token:owner.token})).status,401)
 assert.equal((await press(await sign(request,one,{standing:true}))).data.status,'changed')
 await app.db.prepare('UPDATE conversations SET revision=revision+1 WHERE id=?').bind(ticket).run()
 assert.equal((await press(signed)).data.status,'changed')
 const updated=(await today(request,preview)).data
 assert.notEqual(updated.press.version,one.press.version)
 assert.ok(updated.press.notices.length>one.press.notices.length)
 assert.equal((await view(request.id)).state,'pending')
 const receipt=await press(await sign(request,updated))
 assert.deepEqual([receipt.data.status,receipt.data.standing],['executed',false])
 assert.ok(!JSON.stringify(receipt.data).includes(text))
 assert.equal(await mailed(text),1)
 const kind='Collecting a parcel'
 const named=async(customer,kind,first=false)=>({...await args(await write(customer),'Your parcel is ready, '+customer+'.'),kind,ask_for_kind:first})
 const offer=await ask(reply,await named('lee',kind,true)),review=(await today(offer,preview)).data
 assert.ok(review.standing&&review.press.allows.includes(kind))
 const accepted=await press(await sign(offer,review))
 assert.deepEqual([accepted.data.status,accepted.data.standing],['executed',true])
 const [permission]=(await s.person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at)
 assert.equal(permission.kind,kind)
 assert.equal((await call(reply,await named('jen',kind))).receipt.standing_approval,permission.id)
 const mill=await ask(reply,{...await args(await write('mill'),'We collect it on Friday.'),ask_for_address:true})
 assert.ok(!(await today(mill,preview)).data.press,'a yes to one address is given on the page that names it')
 const other=await named('kai','Requesting a return',true),heldKind=await ask(reply,other)
 const declineKind=await sign(heldKind,(await today(heldKind,preview)).data,{answer:'no',note:'Check our return window.'})
 assert.equal((await press(declineKind)).data.status,'rejected')
 assert.equal(await mailed(other.content),0)
 assert.equal((await call(reply,other)).error.owner_note,'Check our return window.')
 const doubt=await ask(reply,await args(await write('sam'),'You may return it.','It is late.')),why='Opened strings never come back.'
 assert.equal((await press(await sign(doubt,(await today(doubt,preview)).data,{answer:'no',note:why}))).data.status,'rejected')
 const {tickets}=(await call('happytohelp.conversations.list',{needs_reply:true})).content.owner_answers,told=tickets.find(row=>row.owner_note===why)
 assert.equal((await call('happytohelp.conversations.read',{id:told.id})).content.ticket.asked_owner[0].owner_note,why,'the list and the ticket say why, for whichever session comes next')
 await s.person('/agents/api/standing/'+permission.id+'/take-back',{})
 const markdown='# Packing a parcel\n\n'+('Keep the label dry. '.repeat(1700))+'\n\nEnd of article.'
 const article=async slug=>{
  const {id}=await app.ok('/api/knowledge/'+owner.projectId+'/articles',{token:owner.token,body:{title:'Packing a parcel',summary:'Postage',slug,content:markdown,status:'draft'}})
  const {source_revision}=(await call('happytohelp.articles.read',{id})).content.article
  const value={id,source_revision,idempotency_key:randomUUID()}
  const request=await ask(publish,value),{data}=await today(request,preview)
  assert.equal(data.press.preview.markdown,markdown)
  assert.equal(data.standing,true)
  return {request,data,value}
 }
 const no=await article('later'),note='Please add the international label first.'
 const decline=await sign(no.request,no.data,{answer:'no',note})
 const result=await press(decline)
 assert.equal(result.data.status,'rejected')
 assert.ok(!JSON.stringify(result.data).includes(note))
 assert.equal((await press(decline)).data.status,'already_rejected')
 assert.equal((await call(publish,no.value)).error.owner_note,note)
 const yes=await article('ship'),beside=[await article('wrap'),await article('weigh'),await article('seal')],send=await sign(yes.request,yes.data)
 const decided=await press(send)
 assert.deepEqual([decided.data.status,decided.data.standing],['executed',true])
 assert.equal((await press(send)).data.status,'already_executed')
 const [grant]=(await s.person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at)
 // That yes let the kind go while others he had read beside it wait. Each covers its own words now, and the private read shows a
 // Business that asks exactly the offer he read, so his other answers in the same form still count.
 const online=async slug=>(await app.call('/api/knowledge/public/'+owner.projectId+'/articles/'+slug)).status===200
 const [wrap,weigh,seal]=beside,batch={press:true,headers:{...headers,'Rer-Native-Approval-Batch':'v1'}},now=[]
 for(const item of beside){
  const plain=(await today(item.request)).data,{data}=await today(item.request,batch),{version,allows}=item.data.press
  assert.deepEqual([plain.standing,'batch' in plain,data.standing,data.press.allows],[false,false,false,undefined])
  assert.deepEqual([data.batch,data.press.preview],[{grant:yes.request.id,version,allows},item.data.press.preview])
  now.push(data)
 }
 assert.equal((await press(await sign(wrap.request,wrap.data))).data.status,'changed')
 const also=await press(await sign(wrap.request,now[0]))
 assert.deepEqual([also.data.status,also.data.standing],['executed',false])
 assert.equal((await press(await sign(weigh.request,now[1],{answer:'no'}))).data.status,'rejected')
 await s.person('/agents/api/standing/'+grant.id+'/take-back',{})
 assert.equal((await press(await sign(seal.request,now[2]))).data.status,'changed','a yes he took back carries no other answer')
 assert.deepEqual([await online('wrap'),await online('weigh'),await online('seal')],[true,false,false])
 assert.equal((await s.person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at).length,0)
 assert.equal((await press(send)).data.standing,false)
 // An older Business reads the lasting offer for each of them. A yes he takes back while the second is published stops it all the same.
 const [open,late]=[await article('open'),await article('late')]
 assert.equal((await press(await sign(open.request,open.data))).data.status,'executed')
 const [again]=(await s.person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at)
 const plain=(await today(late.request,{press:true,headers:{'Rer-Native-Approval-Press':'v1'}})).data
 assert.equal(plain.standing,true)
 const stopped=await press(await sign(late.request,plain),{headers:{'x-test-statement':'INSERT INTO knowledge_articles',
  'x-test-before-statement':`UPDATE agent_door_standing_approvals SET revoked_at='2026-12-25T00:00:00Z',revoked_by='owner' WHERE id='${again.id}'`}})
 assert.equal(stopped.data.status,'failed')
 assert.deepEqual([await online('open'),await online('late')],[true,false])
 assert.ok(!(await s.person('/agents/api/standing')).data.standing.some(row=>!row.revoked_at))
 // A yes that carried nothing out leaves the request waiting. Only the private offer marks that, so that his Business selects nothing
 // for him. Each return gives another version, also where both read the same, and an answer to an earlier offer does nothing.
 const cut=await article('cut'),dry=await article('dry'),offers=[cut.data]
 for(const turn of [1,2]){
  const lost=await press(await sign(cut.request,offers.at(-1)),{headers:{'x-test-fault':'db-interrupt','x-test-statement':'INSERT INTO agent_door_usage'}})
  assert.equal(lost.data.status,'uncertain','yes '+turn)
  // A minute of silence, and the end of the decision lease it held.
  await app.db.batch([app.db.prepare("UPDATE agent_door_approvals SET approvals=json_set(approvals,'$[#-1].at',?) WHERE id=?").bind(new Date(Date.now()-65_000).toISOString(),cut.request.id),
   app.db.prepare('UPDATE agent_door_state SET decision_until=1 WHERE decision_lock IS NOT NULL')])
  offers.push((await today(cut.request,preview)).data)
 }
 const [before,once,twice]=offers.map(item=>item.press)
 // A version before 0.4.128 could give a request back and write no reason. That yes is not selected again either.
 const bare=await article('bare')
 await app.db.prepare('UPDATE agent_door_approvals SET version=2 WHERE id=?').bind(bare.request.id).run()
 const old=(await today(bare.request,preview)).data
 assert.deepEqual([old.press.returned,old.press.version===bare.data.press.version],[true,false])
 assert.equal((await press(await sign(bare.request,bare.data))).data.status,'changed')
 assert.equal((await press(await sign(bare.request,old,{answer:'no'}))).data.status,'rejected')
 assert.deepEqual([before.returned,once.returned,twice.returned,'returned' in dry.data.press],[undefined,true,true,false])
 assert.equal(new Set([before.version,once.version,twice.version]).size,3)
 assert.deepEqual({...twice,version:once.version},once)
 assert.ok(!('returned' in (await today(cut.request)).data))
 for(const stale of offers.slice(0,2))assert.equal((await press(await sign(cut.request,stale))).data.status,'changed')
 assert.equal((await press(await sign(dry.request,dry.data))).data.status,'executed')
 const both=(await today(cut.request,batch)).data
 assert.deepEqual([both.standing,both.press.returned,both.batch],[false,true,{grant:dry.request.id,version:twice.version,allows:twice.allows,notices:twice.notices}])
 assert.deepEqual([await online('cut'),await online('dry')],[false,true])
 const fresh=await sign(cut.request,both)
 assert.deepEqual([(await press(fresh)).data.status,(await press(fresh)).data.status,await online('cut')],['executed','already_executed',true])
 await s.person('/agents/api/standing/'+(await s.person('/agents/api/standing')).data.standing.find(row=>!row.revoked_at).id+'/take-back',{})
 // A yes that was refused before it was marked did nothing either, here or on his own page, and is no answer to select again.
 for(const slug of ['lease','page']){
  const item=await article(slug),path='/agents/api/approvals/'+item.request.id,{envelope}=await app.first('SELECT envelope FROM agent_door_state WHERE id=1')
  const {revision,summary_sha256,yes}=await view(item.request.id),signed=await sign(item.request,item.data)
  const lapse=()=>app.db.prepare("UPDATE agent_door_state SET envelope=json_set(envelope,'$.exp',unixepoch()+5) WHERE id=1").run(),renew=()=>app.db.prepare('UPDATE agent_door_state SET envelope=? WHERE id=1').bind(envelope).run()
  await lapse()
  if(slug==='lease')assert.equal((await press(signed)).data.status,'blocked')
  else assert.equal((await s.person(path+'/approve',{revision,summary_sha256,yes})).data.code,'policy_unavailable')
  await renew()
  const {data}=await today(item.request,preview)
  assert.deepEqual([data.state,data.press.returned,data.press.version===item.data.press.version],['pending',true,false])
  assert.equal((await press(await sign(item.request,item.data))).data.status,'changed')
  assert.equal((await s.person(path+'/approve',{revision,summary_sha256,yes})).data.code,'approval_interrupted')
  assert.deepEqual((await today(item.request,preview)).data.press,data.press,'an old answer does not touch the offer he reads now')
  assert.equal(await online(slug),false)
  const chosen=await sign(item.request,data)
  await lapse();assert.equal((await press(chosen)).data.status,'blocked');await renew()
  const next=(await today(item.request,preview)).data
  assert.deepEqual([next.press.returned,next.press.version===data.press.version],[true,false])
  assert.equal((await press(await sign(item.request,data))).data.status,'changed')
  assert.equal((await press(await sign(item.request,next,{answer:'no'}))).data.status,'rejected')
 }
 const last=await article('hold'),held=await sign(last.request,last.data)
 await f.revokeConsent(s.context.consent)
 assert.equal((await press(held)).data.status,'blocked')
 assert.equal((await view(last.request.id)).state,'expired')
 assert.equal((await app.call('/api/knowledge/public/'+owner.projectId+'/articles/hold')).status,404)
}
