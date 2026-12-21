import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sha} from '../../journeys/kit/app.mjs'
import {desk,answer} from './publication.mjs'
import {recipients} from './app.mjs'

// The staff transcript answers whether the requester recorded at publication
// had their own copy, from that copy's own claim. Aggregate fields stay as they were.
const aggregate=({state,accepted_copies,primary,requester_rule})=>({state,accepted_copies,primary,requester_rule})
const facts=({detail,...rest})=>{assert.ok(detail);return rest}

export async function requesterCopies(){
 const {app,mail,projectId,receive,reply,get,patch,status,create,sent,native,management}=await desk()
 try{
  const ben=await create('ben@sender.example.test'),cy='cy@sender.example.test',dee='dee@sender.example.test'
  // Contrast A: an answer for Ana, then the ticket moves to Ben. In one history
  // Ana and Cy received copies; in the other Ana's notices were off and Cy and Dee did.
  const story=async(from,cc,quiet)=>{
   const id=await receive({from,cc}),ana=(await get(id)).contact_id
   if(quiet)await app.db.prepare("UPDATE contacts SET metadata_json=json_set(metadata_json,'$.portal_notification_emails',0) WHERE id=?").bind(ana).run()
   await app.scheduled()
   const body=answer('An answer for Ana '+from)
   assert.equal((await reply(id,body)).status,200)
   await app.until(async()=>(await status(id,body.content))?.state==='sent')
   const before=await status(id,body.content)
   await patch(id,{requester_id:ben})
   return {id,ana,body,before,after:await status(id,body.content)}
  }
  const heard=await story('ana@sender.example.test',[cy],false),quiet=await story('quiet@sender.example.test',[cy,dee],true)
  assert.deepEqual(sent(heard.body.content),['ana@sender.example.test',cy])
  assert.deepEqual(sent(quiet.body.content).sort(),[cy,dee])
  assert.deepEqual(aggregate(heard.after),aggregate(quiet.after))
  assert.deepEqual(facts(heard.before.requester_copy),{audience:'included',copy:{state:'sent',primary:true,route:'canonical'},accepted:true,
   current_requester:true,ref:heard.before.requester_copy.ref,transcript_access:true})
  assert.match(heard.before.requester_copy.ref,/^[a-f0-9]{32}$/)
  assert.deepEqual(facts(heard.after.requester_copy),{...facts(heard.before.requester_copy),current_requester:false,transcript_access:false})
  assert.deepEqual(facts(quiet.after.requester_copy),{audience:'excluded',reason:'opted_out',accepted:false,
   current_requester:false,ref:quiet.after.requester_copy.ref,transcript_access:false})
  assert.notEqual(quiet.after.requester_copy.ref,heard.after.requester_copy.ref)
  // Ben is the requester for the next answer. He never wrote, so he has no ref.
  const next=answer('An answer for Ben',2)
  assert.equal((await reply(heard.id,next)).status,200)
  await app.until(async()=>(await status(heard.id,next.content))?.state==='sent')
  assert.deepEqual(facts((await status(heard.id,next.content)).requester_copy),{audience:'included',copy:{state:'sent',primary:true,route:'canonical'},
   accepted:true,current_requester:true,transcript_access:true})

  // Partial failure: the same aggregate whichever copy the provider refused.
  const partial=async(from,refused)=>{
   const id=await receive({from,cc:[cy]});await app.scheduled()
   const body=answer('Partial answer '+from)
   mail.respond=entry=>entry.body.text.includes(body.content)&&recipients(entry.body).includes(refused)?new Response('refused',{status:422}):undefined
   await reply(id,body)
   await app.until(async()=>!['sending',undefined].includes((await status(id,body.content))?.state))
   mail.respond=null
   return status(id,body.content)
  }
  const own=await partial('own@sender.example.test','own@sender.example.test'),other=await partial('other@sender.example.test',cy)
  assert.deepEqual(aggregate(own),{...aggregate(other),primary:own.primary})
  assert.equal(own.accepted_copies,1)
  assert.deepEqual([own.requester_copy.audience,own.requester_copy.copy,own.requester_copy.accepted],['included',{state:'failed',primary:true,route:'canonical'},false])
  assert.deepEqual([other.requester_copy.audience,other.requester_copy.copy,other.requester_copy.accepted],['included',{state:'sent',primary:true,route:'canonical'},true])

  // A lost acknowledgement keeps the requester's copy uncertain. Nothing is resent.
  const lostId=await receive({from:'lost@sender.example.test',cc:[cy]});await app.scheduled()
  const lostBody=answer('An answer whose acknowledgement is lost')
  mail.respond=entry=>{if(recipients(entry.body).includes('lost@sender.example.test'))throw new Error('accepted; response lost')}
  await reply(lostId,lostBody)
  await app.until(async()=>(await status(lostId,lostBody.content))?.state==='uncertain')
  mail.respond=null
  const attempts=mail.attempts
  await app.configure({});await app.scheduled()
  const lost=(await status(lostId,lostBody.content)).requester_copy
  assert.deepEqual([lost.audience,lost.copy,'accepted' in lost],['included',{state:'uncertain',primary:true,route:'canonical'},false])
  assert.equal(mail.attempts,attempts)

  // A verified mailbox merge moves the ticket to the canonical account. The
  // recorded copy stays the original account's and its owner is the requester now.
  const mergeId=await receive({from:'merge@sender.example.test'});await app.scheduled()
  const original=(await get(mergeId)).contact_id,mergeBody=answer('An answer before the merge')
  await reply(mergeId,mergeBody)
  await app.until(async()=>(await status(mergeId,mergeBody.content))?.state==='sent')
  const premerge=await status(mergeId,mergeBody.content)
  const canonical=(await native(management+'/contacts',{name:'Portal customer'})).data.id,token=sha(randomUUID())
  await app.db.batch([
   app.db.prepare("UPDATE contacts SET email='merge@sender.example.test' WHERE id=?").bind(canonical),
   app.db.prepare('INSERT INTO portal_identities VALUES(?,?,?,?)').bind(projectId,'merge@sender.example.test',canonical,Date.now()),
   app.db.prepare("INSERT INTO portal_links VALUES(?,?,?,'/',?,NULL)").bind(sha(token),projectId,'merge@sender.example.test',Date.now()+60000),
  ])
  assert.equal((await app.call('/api/portal/'+projectId+'/access/verify?token='+token)).status,303)
  assert.equal((await get(mergeId)).contact_id,canonical)
  const merged=await status(mergeId,mergeBody.content)
  assert.equal(merged.primary.current_requester,false)
  assert.deepEqual(facts(merged.requester_copy),facts(premerge.requester_copy))
  assert.equal(merged.requester_copy.current_requester,true)
  assert.ok(!JSON.stringify(merged).includes(original)&&!JSON.stringify(merged).includes(canonical))

  // Erasing the former requester leaves their copy unknown on a ticket that
  // stays readable through Ben, with nothing to identify them. Ben's copy stays.
  await native(management+'/contacts/'+heard.ana+'/erase',{})
  const erased=await status(heard.id,heard.body.content)
  assert.deepEqual(aggregate(erased),{...aggregate(heard.after),primary:undefined})
  assert.deepEqual(facts(erased.requester_copy),{audience:'unknown',reason:'unavailable'})
  assert.equal((await status(heard.id,next.content)).requester_copy.audience,'included')
  for(const row of [heard.after,quiet.after,own,other,merged,erased])assert.doesNotMatch(JSON.stringify(row),/@/)
 }finally{await app.close()}
}
