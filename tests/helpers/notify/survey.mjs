import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'

export async function surveyJourney(){
 const attempts=[],gateway=randomUUID(),sender='team@desk.example.test',inbox='intake@desk.example.test'
 let waiting
 const app=await startApp({captureQueue:true,cf:{},bindings:{APP_ORIGIN:'https://app.example',INBOUND_EMAIL_TOKEN:gateway,
  EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic',EMAIL_FROM:sender},outbound:async request=>{
  if(request.url.startsWith('https://cloudflare-dns.com/'))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})
  assert.equal(request.url,'https://api.resend.com/emails')
  const body=await request.json()
  if(body.text.includes('/api/outcomes/surveys/')){
   attempts.push(body)
   if(waiting)await waiting
  }
  return Response.json({id:randomUUID()})
 }})
 try{
  const {projectId:p,tokens}=await app.seedWorkspace('survey-notices')
  const base='/api/management/projects/'+p,path=base+'/automatic-notices',settings='/api/outcomes/projects/'+p+'/settings'
  const get=route=>app.ok(route,{token:tokens.owner})
  const put=(route,body)=>app.ok(route,{token:tokens.owner,method:'PUT',body})
  const inspect=async()=>(await get(path)).survey
  const change=async action=>put(path,{action,family:'survey',revision:(await inspect()).revision})
  const solve=(id,resolved=true)=>put('/api/dashboard/projects/'+p+'/conversations/'+id,{resolved})
  const receive=async(label,conversationId)=>{
   const result=await app.ok('/api/integrations/email/inbound',{token:gateway,body:{conversationId,messageId:randomUUID(),
    from:label+'@customer.example.test',to:inbox,subject:'Shipping question',text:'Please check my shipment.'}})
   if(conversationId)assert.equal(result.conversationId,conversationId)
   await solve(result.conversationId)
   return result.conversationId
  }
  const later=()=>app.scheduled({'x-test-clock':'advance'},{after:120000})
  await put(base+'/email-settings',{from_name:'Support',from_address:sender,inbound_address:inbox,is_enabled:true})
  const configured=await put(settings,{enabled:true,widgetEnabled:true,scale:'five',locale:'en',delayMinutes:1,expiresDays:1})
  const first=await receive('first')
  assert.equal((await inspect()).eligible,1)
  const reopened=await receive('reopened')
  await app.scheduled()
  assert.equal((await inspect()).pending,2)
  await solve(reopened,false)
  assert.equal(attempts.length,0)
  const undiscovered=await receive('undiscovered')
  const contact=(await get('/api/conversations/'+undiscovered)).contact_id
  await put(base+'/contacts/'+contact,{is_blocked:true})
  assert.equal((await inspect()).eligible,0)
  await change('hold')
  await app.configure({})
  assert.equal((await inspect()).held,true)
  assert.deepEqual(await get(settings),configured)
  assert.equal((await get(path)).held,false)
  await receive('held')
  assert.equal((await inspect()).eligible,0)
  // Restore before a worker sees the hold. Nothing in the old audience may be rediscovered.
  await change('restore')
  await put(base+'/contacts/'+contact,{is_blocked:false})
  assert.equal((await inspect()).eligible,0)
  await later()
  assert.equal(attempts.length,0)
  assert.equal((await inspect()).suppressed,3)
  await solve(first,false)
  await receive('first',first)
  await app.scheduled()
  assert.equal(attempts.length,0)
  await later()
  assert.equal(attempts.length,1)
  assert.ok([].concat(attempts[0].to).includes('first@customer.example.test'))
  // Both rows are selected on the same tick. Only the first was claimed before hold.
  await solve(first,false)
  await receive('first',first)
  await receive('unclaimed')
  let release
  waiting=new Promise(resolve=>{release=resolve})
  const tick=later()
  try{
   await app.until(()=>attempts.length===2,{message:'survey request in flight'})
   assert.equal((await inspect()).sending,1)
   await change('hold')
  }finally{release();await tick}
  assert.equal(attempts.length,2)
  assert.deepEqual(attempts[1].to,attempts[0].to)
  const link=attempts[1].text.match(/\/api\/outcomes\/surveys\/[a-zA-Z0-9.-]+/)[0]
  await app.ok(link,{body:{score:4}})
  await change('restore')
  await app.configure({})
  await later()
  assert.equal(attempts.length,2)
  const final=await inspect()
  assert.equal(final.sent,2)
  assert.equal(final.suppressed,4)
  assert.equal(final.cancelled,1)
  assert.equal(final.pending,0)
  assert.doesNotMatch(JSON.stringify(final),/@|Shipping question/)
 }finally{await app.close()}
}
