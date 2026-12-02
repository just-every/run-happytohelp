import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import {nativeHarness} from './harness.mjs'
import {apply,encode,review,rows} from './journey-kit.mjs'

export async function zendeskReviewEdges(t){
 const h=await nativeHarness()
 const at='2026-01-04T03:12:00Z',dates={created_at:at,updated_at:at}
 const customer={id:1,role:'end-user',name:'Silva',email:'SILVA@ÉQUINOXE.example.org',verified:true,active:true,suspended:false,...dates}
 const category={id:2,name:'Library',...dates},section={id:3,category_id:2,name:'Repairs',...dates}
 const article={id:4,section_id:3,title:'Repair manual',body:'<p>Maintenance instructions.</p>',draft:false,user_segment_id:null,...dates}
 const subscriptions=['90071992547409931','90071992547409932'].map((id,i)=>({subscription:{id,user_id:1,content_type:'Section',content_id:3,include_comments:false,locale:i?'fr':'en',created_at:at}}))
 const source=[{user:customer},{category},{section},{article}]
 try{
  const imported=await review(h,'zendesk',encode([...source,...subscriptions]),'review.ndjson')
  await apply(h,imported)
  const [contact]=await rows(h,'SELECT id FROM contacts WHERE external_id=?','import:zendesk:1')
  const signIn=async email=>{
   // A locally issued test challenge, redeemed through the native mailbox route.
   const challenge=randomBytes(32).toString('hex'),hash=createHash('sha256').update(challenge).digest('hex')
   await h.db.prepare("INSERT INTO portal_links(token_hash,project_id,email,return_path,expires_at) VALUES(?,'p',?,'/portal/p',?)").bind(hash,email,Date.now()+600000).run()
   const {response}=await h.raw('/api/portal/p/access/verify?token='+challenge)
   assert.equal(response.status,303)
   return {Cookie:response.headers.get('Set-Cookie').split(';')[0]}
  }
  await t.test('reordering two subscriptions keeps the reviewed contact unchanged',async()=>{
   const second=await review(h,'zendesk',encode([...source,...subscriptions.toReversed()]),'reordered.ndjson')
   assert.deepEqual(second.plan.decisions.filter(d=>d.rejection).map(d=>[d.kind,d.rejection]),[])
   await apply(h,second)
  })
  await t.test('a verified internationalized address opens its original customer record',async()=>{
   const email=customer.email.toLowerCase()
   await signIn(email)
   const [identity]=await rows(h,'SELECT contact_id FROM portal_identities WHERE project_id=? AND email=?','p',email)
   assert.equal(identity.contact_id,contact.id)
  })
  await t.test('a customer can remove an imported decimal-string subscription',async()=>{
   // An independent subscriber exercises the normal portal action.
   const other={...customer,id:5,email:'lumi@example.com'}
   const sub={subscription:{...subscriptions[0].subscription,id:'90071992547409933',user_id:5}}
   await apply(h,await review(h,'zendesk',encode([{user:other},{category},{section},{article},sub]),'subscriber.ndjson'))
   const headers=await signIn(other.email)
   const prefs='/api/portal/p/preferences'
   assert.deepEqual((await h.call(prefs,{headers})).followedSections.map(f=>f.id),[sub.subscription.id])
   const result=await h.raw(prefs+'/sections/'+sub.subscription.id+'/unfollow',{method:'POST',headers:{...headers,Origin:'https://app.example','Content-Type':'application/json'},body:'{}'})
   assert.equal(result.response.status,200)
   assert.deepEqual((await h.call(prefs,{headers})).followedSections,[])
  })
  await t.test('a conflicted article cannot publish its proposed new section or category',async()=>{
   const newCategory={...category,id:20},newSection={...section,id:30,category_id:20}
   const second=await review(h,'zendesk',encode([{category:newCategory},{section:newSection},{article:{...article,section_id:30}}]),'relocated.ndjson')
   assert.equal(second.plan.decisions.find(d=>d.kind==='article').rejection,'source_changed_conflict')
   await apply(h,second)
   const containers=await rows(h,"SELECT is_published FROM knowledge_categories WHERE project_id='p' AND slug IN ('import-zendesk-category-20','import-zendesk-section-30')")
   assert.deepEqual(containers.map(c=>c.is_published),[0,0])
  })
  await t.test('a concordant rating supplies details absent from the ticket summary',async()=>{
   const ticket={id:6,requester_id:1,status:'closed',subject:'Meter repaired',satisfaction_rating:{score:'good'},comments:[{id:71,author_id:1,body:'Meter calibrated',created_at:at,public:true}],...dates}
   const rating={id:72,ticket_id:6,requester_id:1,score:'good',comment:'Repair confirmed',...dates}
   const plan=await review(h,'zendesk',encode([...source,...subscriptions,{ticket},{satisfaction_rating:rating}]),'ratings.ndjson')
   const decision=plan.plan.decisions.find(d=>d.kind==='satisfaction_rating')
   assert.equal(decision.carriedWith?.kind,'conversation')
   await apply(h,plan)
   const {history}=await h.call('/api/conversations/'+decision.carriedWith.id+'/imported-history')
   assert.deepEqual(history.satisfaction,{id:'72',score:'good',comment:rating.comment,...dates})
  })
  await t.test('group-scoped records require positive source visibility',async()=>{
   const ticket={id:10,requester_id:1,group_id:21,status:'open',subject:'Alignment',tags:['alignment'],comments:[{id:81,author_id:1,created_at:at,public:true,body:'Check alignment'}],...dates}
   for(const visibility of ['missing group','missing flag',null,'false',false,true]){
    const group={id:21,name:'Instruments',...dates}
    if(visibility!=='missing flag')group.is_public=visibility
    const records=visibility==='missing group'?[]:[{group}]
    const run=await review(h,'zendesk',encode([...source,...subscriptions,...records,{ticket}]),'group-review.ndjson')
    const forKind=k=>run.plan.decisions.find(d=>d.kind===k)
    if(visibility===true){
     assert.equal(forKind('ticket').targets.length,1)
     assert.equal(forKind('group').targets.length,1)
    }else{
     assert.equal(forKind('ticket').rejection,'ticket_group_access_unavailable')
     assert.equal(forKind('tag-name'),undefined)
     if(records.length)assert.equal(forKind('group').targets.length,0)
    }
   }
  })
  await t.test('a restricted macro contributes no native tag',async()=>{
   const macro={id:95,title:'Handoff',restriction:{type:'Group',id:21},actions:[{field:'comment_value',value:'Follow up'},{field:'current_tags',value:'restricted-handoff'}],...dates}
   const run=await review(h,'zendesk',encode([{macro}]),'restricted-macro.ndjson')
   assert.ok(run.plan.decisions.find(d=>d.kind==='macro').rejection)
   assert.equal(run.plan.decisions.some(d=>d.kind==='tag-name'),false)
  })
  assert.equal(h.outbound,0)
 }finally{await h.close()}
}
