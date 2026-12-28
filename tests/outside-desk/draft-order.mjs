import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

/** A teammate can answer between the last read and acceptance of a private note.
 * Move only the played desk's clock. Repeat the same words in both orders. */
export async function draftOrder({app,played,owner,desks,call,work,setTime}){
 const tool=(verb,args)=>call(work,'outside_desk.'+verb,args)
 const read=async number=>(await tool('read',{number:String(number)})).ticket
 const check=async()=>{assert.equal((await owner(desks+'/look',undefined,'POST')).status,202);await app.drainJobs()}
 const content='Please collect your flute at the side entrance.',other='Reception is open until five.',kind='Instrument collection'
 const write=({id,last_message_id,revision})=>tool('draft',{id,last_message_id,revision,content,kind,rests_on:{answers:[],rules:[]},idempotency_key:randomUUID()})
 const learn=id=>tool('learn',{id,rule:'Check reception hours before offering collection.',idempotency_key:randomUUID()})
 const tickets=[],edge=played.answers,start=played.asked.length
 let at=Date.now()-60000
 const advance=()=>setTime(at+=1000)
 try{
  for(const [order,words,result] of [
   ['before',content,'answered_first'],['before',other,'answered_first'],
   ['after',content,'sent_as_written'],['after',other,'thrown_away'],['tied',other,'unknown'],
  ]){
   advance()
   const number=played.customerOpens('Flute collection','Where can I collect my flute?'),ticket=await read(number)
   const answer=()=>played.staffAnswers(number,words,{author:played.staff[0].id})
   played.answers=async request=>{
    if(request.method==='POST'){
     assert.equal(new URL(request.url).pathname,`/api/v2/tickets/${number}/notes`)
     if(order==='before'){answer();advance()}
     const posted=await edge(request)
     if(order==='after')advance()
     if(order!=='before')answer()
     return posted
    }
    return edge(request)
   }
   advance()
   assert.equal((await write(ticket)).draft?.state,'written')
   played.answers=edge
   assert.deepEqual(played.ticket(number).comments.map(c=>c.public),order==='before'?[true,true,false]:[true,false,true])
   tickets.push({id:ticket.id,number:String(number),result})
  }
  const current=await read(tickets[0].number)
  assert.equal(current.state,'answered')
  assert.equal((await write(current)).refused,'ticket_not_waiting')
  await check()
  const verify=async()=>{
   const {drafts,answers_sent}=await tool('report'),{corrections,kinds}=await tool('list')
   assert.deepEqual([drafts.written,drafts.answered_first,drafts.unknown,drafts.sent_as_written,drafts.sent_changed,drafts.thrown_away,drafts.waiting,answers_sent],[5,2,1,1,0,1,0,0])
   assert.deepEqual(corrections.map(c=>[c.id,c.how,c.person_sent]),[[tickets[3].id,'own_words',other]])
   const named=kinds.find(item=>item.kind===kind)
   assert.deepEqual([named.sent_as_written,named.changed,named.thrown_away],[1,0,1])
   const page=(await owner(desks)).data
   assert.deepEqual(page.report.drafts,drafts)
   for(const {number,result} of tickets)assert.equal(page.recent_drafts.find(row=>row.number===number)?.result,result)
  }
  await verify()
  await app.configure({})
  advance()
  played.staffAnswers(tickets[1].number,content,{author:played.staff[0].id})
  await check()
  await verify()
  for(const {id,result} of tickets)if(result!=='thrown_away')assert.equal((await learn(id)).refused,'no_correction_here')
  const {rule}=await learn(tickets[3].id)
  assert.equal(rule.ticket,tickets[3].id)
  assert.equal((await owner(desks+'/rules/'+rule.id,undefined,'DELETE')).status,200)
  assert.deepEqual(played.asked.slice(start).filter(r=>r.method!=='GET').map(r=>r.path),tickets.map(({number})=>`/api/v2/tickets/${number}/notes`))
 }finally{played.answers=edge;setTime(undefined)}
}
