import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {connectZendesk,holding,keptDesk,stored} from './kept-desk.mjs'
import {playedFreshdesk} from './played-freshdesk.mjs'
import {playedZendesk} from './played-zendesk.mjs'

/** The approval names the requester by email and the outside ticket by id. Both belong to the same erasure. */
export async function rejectedAnswerErasure(vendor){
 const played=(vendor==='Zendesk'?playedZendesk:playedFreshdesk)({closed:0,pending:0,open:2})
 const f=await keptDesk({played}),{app,owner:{projectId,token},tool}=f
 const project='/api/management/projects/'+projectId,contacts=project+'/contacts',headers={Origin:app.origin,Cookie:'h2h_session='+token}
 const create=async body=>(await app.ok(contacts,{token,body})).data.id
 const erase=async id=>{
  const {data}=await app.ok(contacts+'/'+id+'/erase',{token,body:{}})
  assert.deepEqual([data.contact_id,data.runs,data.conversations,data.messages],[id,1,0,0])
  assert.deepEqual((await app.ok(contacts+'/'+id+'/erasure',{token})).data,data)
  const person=(await app.ok(contacts+'/'+id,{token})).data
  assert.deepEqual([person.erasure_pending,person.name,person.email],[0,null,null])
 }
 const view=async path=>(await app.ok(path,{headers})).approval
 const propose=async(number,content)=>{
  const {id,last_message_id,revision}=await f.reads(number),key=randomUUID()
  const args={id,last_message_id,revision,content,rests_on:{answers:[],rules:[]},money:'none'}
  const {refused}=await tool('answer',args,key)
  assert.equal(refused.code,'approval_required')
  const path='/agents/api/approvals/'+refused.approval.id,approval=await view(path)
  assert.equal(approval.state,'pending')
  assert.ok(approval.summary.items.includes(content))
  return {path,approval,args,key}
 }
 try{
  if(vendor==='Zendesk')await connectZendesk(f,played)
  else await app.ok(f.desks+'/freshdesk/connect',{token,body:{account:played.account,key:played.key}})
  await f.settle()
  const [number,other]=played.numbers('new','open').map(String),{customer,subject}=played.ticket(number)
  const ordinary=await create({name:'Ordinary visitor',email:'ordinary@example.test'}),linked=await create(customer)
  const unrelated=await propose(other,'There is another way to sign in.'),content='The inkflower invoice is ready.'
  const {path,approval,args,key}=await propose(number,content),{revision,summary_sha256,yes}=approval,body={revision,summary_sha256,yes}
  assert.ok(approval.summary.recipients.includes(customer.email))
  assert.equal((await app.ok(path+'/reject',{headers,body})).approval.state,'rejected')
  await erase(ordinary)
  assert.equal((await tool('list')).owner_answers.find(row=>row.number===number).answer,'no')
  assert.equal((await tool('answer',args,key)).refused.code,'approval_rejected')
  await erase(linked)

  const check=async()=>{
   const {waiting,owner_answers}=await tool('list')
   assert.deepEqual(waiting.map(row=>row.number),[other])
   assert.deepEqual(owner_answers.map(row=>[row.number,row.answer]),[[other,'waiting']])
   assert.deepEqual(await view(unrelated.path),unrelated.approval)
   assert.equal((await f.reads(other)).subject,played.ticket(other).subject)
   const erased=await view(path)
   assert.deepEqual([erased.state,erased.code,erased.summary],['denied','subject_erased',{}])
   const stale=await app.call(path+'/approve',{headers,body})
   assert.deepEqual([stale.status,stale.data.code],[409,'subject_erased'])
   assert.equal((await tool('read',{id:args.id})).refused.code,'not_found')
   assert.equal((await tool('read',{number})).refused.code,'not_found')
   assert.equal((await tool('answer',args,key)).refused.code,'subject_erased')
   const audit=(await app.ok(project+'/audit?category=erasure',{token})).data
   assert.deepEqual(audit.map(row=>[row.target_id,row.action,row.outcome,row.detail.run]),[linked,ordinary].map(id=>[id,'contact.erased','succeeded',1]))
   const {rows}=await app.ok('/agents/api/audit',{headers})
   const decision=rows.find(row=>row.id===approval.decision_id)
   assert.equal(decision.tool,'happytohelp.outside_desk.answer')
   assert.ok(decision.tombstone.erasure_id)
   assert.equal(decision.idempotency_key,null)
   const tables=await stored(f)
   for(const word of [customer.name,customer.email,subject,content,'Inkflower after restart'])assert.deepEqual(holding(tables,word),[],word)
   assert.deepEqual(await app.sql('SELECT state,subject,customer_name,customer_hash,excerpt FROM outside_tickets WHERE id=?',args.id),
    [{state:'erased',subject:'',customer_name:null,customer_hash:null,excerpt:''}])
   assert.equal((await app.first('SELECT count(*) n FROM outside_writes')).n,0)
   assert.deepEqual(played.asked.filter(row=>row.method!=='GET'&&row.path.includes('/tickets')),[])
   assert.deepEqual(played.unexpected,[])
  }
  await check()
  await app.configure({})
  played.customerWrites(number,'Inkflower after restart')
  await f.look()
  await check()
 }finally{await app.close()}
}
