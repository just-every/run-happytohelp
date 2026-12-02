import assert from 'node:assert/strict'
import {withHelpScoutDoor} from './helpscout-business.mjs'
import {customer,history,docs} from './helpscout-fixtures.mjs'

const encode = rows => Buffer.from(rows.map(JSON.stringify).join('\n'))
const tally = (input, carried) => ({in:input,carried,reportedNotCarried:input-carried})

export async function helpScoutReview(t){
 await withHelpScoutDoor(async ({h,project,call,ok,upload})=>{
  async function preview(rows,check){
   const plan=await ok('plan',await upload(encode(rows)))
   try{await check(plan)}finally{await ok('cancel',{planId:plan.planId})}
  }
  await t.test('a rejected customer still owns their other email addresses',async ()=>{
   const shared='shared@example.test'
   const multi=customer(10,'primary@example.test'), single=customer(11,shared)
   multi._embedded.emails.push({id:1001,type:'work',value:shared.toUpperCase()})
   const {conversation,page}=history(999,11)
   await preview([multi,single,conversation,page],plan=>{
    assert.deepEqual(plan.entities.counts.customers,tally(2,0))
    assert.deepEqual(plan.entities.counts.conversations,tally(1,0))
    assert.ok(plan.entities.omissions.some(row=>row.sourceId==='11'&&row.reason==='duplicate_source_email'))
   })
  })
  await t.test('a reply or inbound message naming a different customer holds the conversation',async ()=>{
   const reply=history(970),inbound=history(971)
   reply.page._embedded.threads.find(row=>row.type==='message').customer.id=8
   inbound.page._embedded.threads.find(row=>row.type==='customer').createdBy.id=8
   await preview([customer(),customer(8,'second@example.test'),reply.conversation,reply.page,inbound.conversation,inbound.page],plan=>{
    assert.deepEqual(plan.entities.counts.customers,tally(2,2))
    assert.deepEqual(plan.entities.counts.conversations,tally(2,0))
    assert.deepEqual(plan.entities.counts.publicThreads,tally(4,0))
   })
  })
  await t.test('the receipt counts embedded history and attachments once across both representations',async ()=>{
   const first=history(980),second=history(981)
   const embedded=structuredClone(first.page._embedded.threads)
   embedded[0]._embedded={attachments:[{id:777,filename:'receipt.pdf'}]}
   first.conversation._embedded={threads:embedded}
   second.conversation._embedded=structuredClone(second.page._embedded)
   // The complete page is absent for the first case. The second has both copies.
   await preview([customer(),first.conversation,second.conversation,second.page],plan=>{
    assert.deepEqual(plan.entities.counts.publicThreads,tally(4,2))
    assert.deepEqual(plan.entities.counts.privateNotes,tally(2,1))
    assert.deepEqual(plan.entities.counts.attachments,tally(1,0))
    assert.ok(plan.entities.omissions.some(row=>row.sourceId==='980:9803:777'))
   })
  })
  await t.test('the tag inventory retains source IDs even when a name cannot be imported',async ()=>{
   const tags=[{id:65,name:'Long tag '.repeat(14)},{id:66,name:'Priority'},{id:67,name:'PRIORITY'}]
   await preview([{_embedded:{tags},page:{number:1,size:50,totalPages:1,totalElements:3},_links:{self:{href:'https://api.helpscout.net/v2/tags'}}}],plan=>{
    assert.deepEqual(plan.entities.counts.tags,tally(3,1))
    assert.deepEqual(plan.entities.omissions.filter(row=>row.entity==='tags').map(row=>row.sourceId).sort(),['65','67'])
   })
  })
  await t.test('a plan URL with an empty search component returns the same receipt',async ()=>{
   const uploaded=await upload(encode([customer()]))
   const regular=await ok('plan',uploaded)
   try{
    const {response,data}=await call('plan',uploaded,{},'helpscout','?')
    assert.equal(response.status,200)
    assert.deepEqual(data.entities,regular.entities)
   }finally{await ok('cancel',{planId:regular.planId})}
  })
  await t.test('refused site callback settings leave no raw upload in custody',async ()=>{
   const uploaded=await upload(encode([{url:'https://docsapi.helpscout.net/v1/sites/site-a/restricted',body:{enabled:true,callbackConfiguration:{signInUrl:'https://example.test/sign-in'}}}]))
   const refusal=await call('plan',uploaded)
   assert.equal(refusal.response.status,422)
   const stored=await h.db.prepare('SELECT count(*) n FROM ik_door_chunks WHERE upload_id=?').bind(uploaded.uploadId).first()
   assert.equal(stored.n,0)
  })
  await t.test('signed-out readers only receive articles whose source site allowed public access',async ()=>{
   const rows=[],expected=[]
   for(const access of ['public','restricted','unknown','inactive','category-unknown']){
    const siteId='site-'+access, collectionId='collection-'+access
    const [collections,categories,...details]=docs().filter(row=>row.collections||row.categories||row.article)
    Object.assign(collections.collections.items[0],{id:collectionId,siteId})
    // Use separate direct details to avoid overlapping list pagination.
    rows.push(collections.collections.items[0])
    const category=categories.categories.items[0]
    if(access==='category-unknown')delete category.visibility
    rows.push({...category,id:'category-'+access,collectionId})
    const article={...details[0].article,id:'article-'+access,collectionId,categories:['category-'+access],name:access}
    rows.push({article},{site:{id:siteId,status:access==='inactive'?'inactive':'active',hasPublicSite:true}})
    if(access!=='unknown')rows.push({url:'https://docsapi.helpscout.net/v1/sites/'+siteId+'/restricted',body:{enabled:access==='restricted'}})
    if(access==='public')expected.push(access)
   }
   const plan=await ok('plan',await upload(encode(rows)))
   const approval={fingerprint:plan.fingerprint,approvalRecordId:'site-review',approvedAt:new Date().toISOString()}
   let state
   for(let i=0;i<30&&state!=='completed';i++)state=(await ok('apply',{planId:plan.planId,reviewedFingerprint:plan.fingerprint},approval)).job.state
   assert.equal(state,'completed')
   const published=await h.call('/api/knowledge/public/'+project+'/articles')
   assert.deepEqual(published.map(row=>row.title).sort(),expected)
   assert.deepEqual((await h.db.prepare('SELECT title FROM knowledge_articles WHERE project_id=? AND status=? ORDER BY title').bind(project,'draft').all()).results.map(row=>row.title),['category-unknown','inactive','restricted','unknown'])
  })
 })
}
