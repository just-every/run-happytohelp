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
 assert.deepEqual(one.press.preview,{kind:'reply',to:['west@example.test','Widget chat: Customer'],subject:'Order of west',text})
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
 const other=await named('kai','Requesting a return',true),heldKind=await ask(reply,other)
 const declineKind=await sign(heldKind,(await today(heldKind,preview)).data,{answer:'no',note:'Check our return window.'})
 assert.equal((await press(declineKind)).data.status,'rejected')
 assert.equal(await mailed(other.content),0)
 assert.equal((await call(reply,other)).error.owner_note,'Check our return window.')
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
 const yes=await article('ship'),send=await sign(yes.request,yes.data)
 const decided=await press(send)
 assert.deepEqual([decided.data.status,decided.data.standing],['executed',true])
 assert.equal((await press(send)).data.status,'already_executed')
 const [grant]=(await s.person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at)
 await s.person('/agents/api/standing/'+grant.id+'/take-back',{})
 assert.equal((await press(send)).data.standing,false)
 const last=await article('hold'),held=await sign(last.request,last.data)
 await f.revokeConsent(s.context.consent)
 assert.equal((await press(held)).data.status,'blocked')
 assert.equal((await view(last.request.id)).state,'expired')
 assert.equal((await app.call('/api/knowledge/public/'+owner.projectId+'/articles/hold')).status,404)
}
