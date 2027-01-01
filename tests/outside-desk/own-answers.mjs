import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

/** The owner's edit replaces the hold, never the yes. Even a preloaded form or
 * resubmission of the old tool call cannot send the first words. */
export async function reviseOwnAnswer({app,played,owner,document,make,call,sync}){
 const external={id:'external',class:'external',do:'approval',approver:['role:owner'],wait:'P1D'}
 const rules=[external,...document.rules]
 assert.equal((await owner('/agents/api/policy',{document:{...document,rules}},'PUT')).status,200)
 const question='Could I get another lamp?',number=played.customerOpens('Broken lamp',question)
 await sync()
 const key=await make('ask'),{ticket}=await call(key,'outside_desk.read',{number:String(number)})
 const {id,last_message_id,revision,customer_email}=ticket,content='We will replace it.'
 const owed={what:'Replace the lamp if available',by:null}
 const args={id,last_message_id,revision,content,then:'pending',owed,ask_owner:'Stock unknown.',rests_on:{answers:[],rules:[]},idempotency_key:randomUUID()}
 const name='happytohelp.outside_desk.answer',protocol='2026-07-28'
 const request=async()=>{const {data}=await app.call('/mcp',{token:key.token,
  headers:{'Mcp-Method':'tools/call','Mcp-Name':name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':protocol},
  body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':protocol,
   'io.modelcontextprotocol/clientInfo':{name:'claude-code'},'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
  return data.result}
 const first=await request(),path=id=>'/agents/api/approvals/'+id
 assert.equal(first.inputRequests,undefined)
 assert.equal(first._meta['com.runeditrun/error'].code,'approval_required')
 const read=async id=>(await owner(path(id))).data.approval
 const old=await read(first._meta['com.runeditrun/approval'].id)
 const list=async()=>call(key,'outside_desk.list')
 const ticketRead=async who=>call(who,'outside_desk.read',{number:String(number)})
 const proposed=await list(),other=await make('ask')
 for(const row of [proposed.owner_answers[0],(await ticketRead(key)).waiting_answers[0]]){
  assert.deepEqual([row.approval_id,row.your_words,row.why_you_asked,row.then,row.owed],[old.id,content,args.ask_owner,args.then,owed])
 }
 assert.equal(proposed.waiting.find(t=>t.id===id).has_draft,false)
 assert.deepEqual(proposed.owed,[])
 assert.deepEqual((await ticketRead(other)).waiting_answers,[])
 const page=(await owner('/agents/together')).data
 for(const text of [question,customer_email,content])assert.ok(page.includes(text))
 const proof=({id,summary_sha256,revision,yes})=>({id,summary_sha256,revision,yes})
 const reply='We will replace it if available.'
 const saved=await owner('/agents/together',{...proof(old),content:reply})
 assert.equal(saved.status,200)
 const next=await read(saved.data.id)
 assert.notEqual(next.id,old.id)
 assert.deepEqual([next.state,next.approvals,next.summary.items.at(-1)],['pending',[],reply])
 const [replacement]=(await ticketRead(key)).waiting_answers
 assert.equal(replacement.owner_revised,true)
 assert.equal(replacement.your_words,undefined)
 assert.equal((await call(key,'outside_desk.withdraw',{id,approval_id:next.id,idempotency_key:randomUUID()})).refused,'not_found')
 const approve=async(row,body=proof(row))=>owner(path(row.id)+'/approve',body)
 assert.equal((await approve(old)).data.approval.state,'rejected')
 assert.equal((await request())._meta['com.runeditrun/error'].code,'approval_rejected')
 assert.equal((await approve(next,proof(old))).status,409)
 assert.equal(played.ticket(number).comments.length,1)
 assert.deepEqual((await list()).owed,[])
 for(let i=0;i<2;i++)assert.equal((await approve(next)).data.approval.state,'executed')
 assert.equal(played.ticket(number).status,'pending')
 const [reminder]=(await list()).owed
 assert.equal(reminder.what,owed.what)
 assert.deepEqual((await call(key,'outside_desk.read',{number:String(number)})).still_owed,[reminder])
 // The reply can leave the local desk before the owner checks the promise.
 await app.sql('UPDATE outside_tickets SET quiet_at=? WHERE id=?',Date.now()-8*86400000,id)
 await sync()
 assert.deepEqual((await list()).owed.map(row=>row.what),[owed.what])
 assert.deepEqual((await call(other,'outside_desk.list')).owed,[])
 const remove={id:reminder.reply_id,version:0,owed:null}
 assert.equal((await owner('/agents/together?reminders=1',remove)).data.saved,true)
 assert.equal((await owner('/agents/together?reminders=1',remove)).status,409)
 assert.deepEqual((await list()).owed,[])
 assert.deepEqual(played.ticket(number).comments.slice(1).map(c=>[c.public,c.text]),[[true,reply]])
}
