import assert from 'node:assert/strict'
import {nativeHarness} from './harness.mjs'
import {root,json,review,apply,undo,state} from './journey-kit.mjs'
import {correctedFile} from './corrected-file.mjs'
import {assertBusinessEquality} from './business-equality.mjs'

// Keep the same admin session while the owner narrows its role in Settings.
export async function adminReviewAccess(h,actor){
 const completed=await apply(h,await review(h,'zendesk',correctedFile(true),'corrected.ndjson',actor),actor)
 const path=`${root}/${completed.id}/review-again`,request=json({fingerprint:completed.plan.fingerprint})
 assert.equal((await h.raw(path,request)).response.status,404,'the owner is not the original reviewer')
 const management='/api/management/projects/p',role={name:'History reviewer',base:'admin',permissions:[]}
 const {data}=await h.call(management+'/roles',json(role))
 await h.call(management+'/agents/'+actor,{...json({role:data.id}),method:'PUT'})
 const denied=await h.raw(path,{...request,actor})
 assert.equal(denied.response.status,403)
 assert.equal(denied.data.permission,'data.import')
 assert.equal(h.queued.length,0)
 assert.equal((await state(h,completed,actor)).latestReviewId,completed.id)
 await h.call(management+'/roles/'+data.id,{...json({...role,permissions:['data.import']}),method:'PUT'})
 const fresh=await h.call(path,{...request,actor})
 await h.drain()
 assert.notEqual(fresh.data.id,completed.id)
 assert.equal((await state(h,fresh.data,actor)).state,'ready')
 assert.equal((await state(h,completed,actor)).state,'completed')
}

/** The same upload can be reviewed again after undo. A review is disposable,
 * an approved journal is not, and erasure must cover every generation. */
export async function reviewAgainJourney(){
 const h=await nativeHarness(),body=correctedFile(true)
 const repeat=async()=>{
  const response=await h.raw(root+'?vendor=zendesk',{method:'POST',headers:{'X-Import-Filename':'B.ndjson'},body})
  assert.equal(h.lastWrites,0)
  assert.equal(h.queued.length,0)
  return response
 }
 const again=(run,actor='owner',fingerprint=run.plan.fingerprint)=>h.raw(`${root}/${run.id}/review-again`,{...json({fingerprint}),actor})
 try{
  const before=await h.snapshot()
  const first=await review(h,'zendesk',body,'B.ndjson')
  assert.equal((await again(first)).response.status,409)
  await apply(h,first)
  await undo(h,first)
  assertBusinessEquality(before,await h.snapshot())
  assert.equal((await repeat()).data.data.state,'undone')
  assert.equal((await again(first,'foreign')).response.status,404)
  assert.equal((await again(first,'operator')).response.status,403)
  assert.equal((await again(first,'owner','wrong')).response.status,409)
  const requests=await Promise.all([again(first),again(first)])
  assert.deepEqual(requests.map(r=>r.response.status).sort(),[201,409])
  assert.equal(h.queued.length,1)
  await h.drain()
  const abandoned=(await repeat()).data.data
  assert.equal(abandoned.state,'ready')
  await h.call(`${root}/${abandoned.id}/discard`,json({}))
  assert.equal((await repeat()).data.data.id,first.id)
  assertBusinessEquality(before,await h.snapshot())
  const next=await again(first)
  assert.equal(next.response.status,201)
  await h.drain()
  const second=await state(h,next.data.data)
  assert.equal(second.reviewNumber,2)
  assert.notEqual(second.plan.fingerprint,abandoned.plan.fingerprint)
  const files=await h.files
  for(const run of [first,second]){
   const original=await files.get(`move-in/p/${run.id}/original`)
   assert.deepEqual(Buffer.from(await original.arrayBuffer()),body)
  }
  await apply(h,second)
  const saved=await h.snapshot(),keys=async()=>(await files.list({prefix:'move-in/'})).objects.map(o=>[o.key,o.version])
  const stored=await keys()
  assert.equal((await repeat()).data.alreadyImported,true)
  assertBusinessEquality(saved,await h.snapshot())
  assert.deepEqual(await keys(),stored)
  for(const [number,publicText,privateText] of [['7312','Cedar','Check inventory privately'],['73120012','Elm','Control team only']]){
   const ticket=second.plan.decisions.find(d=>d.kind==='ticket'&&d.sourceId===number).targets[0]
   const contact=(await h.call('/api/dashboard/projects/p/conversations/'+ticket.id)).data.contact_id
   await h.contactSession('visitor'+number,'p',contact)
   const actor='visitor'+number,thread=await h.call(`/api/conversations/${ticket.id}/messages`,{actor})
   assert.ok(JSON.stringify(thread).includes(publicText))
   assert.ok(!JSON.stringify(thread).includes(privateText))
   assert.equal((await again(second,actor)).response.status,403)
  }
  const buyer=second.plan.decisions.find(d=>d.kind==='user'&&d.sourceId==='31').targets[0]
  await h.call(`/api/management/projects/p/contacts/${buyer.id}/erase`,json({}))
  for(const run of [first,second]){
   const gone=await state(h,run)
   assert.equal(gone.state,'erased')
   assert.equal(gone.plan,null)
   assert.equal((await again(run)).response.status,410)
  }
  assert.equal((await repeat()).response.status,410)
  assert.deepEqual(await keys(),[])
  assert.equal(h.outbound,0)
 }finally{await h.close()}
}
