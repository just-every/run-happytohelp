import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {shop} from './ask-owner.mjs'

const reply='happytohelp.conversations.reply',read='happytohelp.conversations.read',list='happytohelp.conversations.list',unschedule='happytohelp.conversations.unschedule'
const inbound='support-inbound@example.test',hour=3600000

/** A reply an agent schedules asks as a reply does, goes out once at its time, and is not sent when anything it rested on has gone. */
export async function scheduledReplyJourney(t){
 const {f,app,owner,call,person,view,decide,mailed,write,args}=await shop(t)
 const at=ahead=>new Date(Date.now()+ahead).toISOString()
 const due=()=>app.db.prepare("UPDATE workflow_schedules SET due_at=? WHERE state='pending'").bind(Date.now()-1).run()
 const later=async(id,content,ahead=hour,ask_owner)=>({...await args(id,content,ask_owner),send_at:at(ahead)})
 const scheduled=async id=>(await call(read,{id})).content.ticket.scheduled_replies??[]
 const listed=async filter=>(await call(list,{scheduled_reply:filter})).content.conversations.map(row=>row.id)
 const again=(id,name,text)=>app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},
  body:{from:name+'@example.test',to:inbound,messageId:`<${randomUUID()}@example.test>`,subject:'Re: Order',text,conversationId:id}})
 const workflows=id=>app.ok(`/api/dashboard/projects/${owner.projectId}/conversations/${id}/workflows`,{token:owner.token})
 const change=(id,body)=>app.call(`/api/dashboard/projects/${owner.projectId}/workflow-schedules/${id}`,{method:'PATCH',token:owner.token,body})

 // The first one asks, and what the owner reads names the words and the time. His yes lets it wait, and it is sent once.
 const ann=await write('ann'),first=await later(ann,'Your part arrives today.'),held=await call(reply,first)
 assert.ok(held.approval,JSON.stringify(held))
 const {summary}=await view(held.approval)
 assert.ok(summary.items.some(item=>item.includes(first.content))&&summary.items.some(item=>/^Goes out later: .+ \(UTC\)\. If you say yes after that time/.test(item)),JSON.stringify(summary))
 assert.deepEqual(await scheduled(ann),[])
 assert.equal(await decide(held.approval),'executed')
 const {scheduled:waits,operation}=(await call(reply,first)).content
 assert.deepEqual([waits.state,waits.send_at,waits.id],['waiting',first.send_at,operation])
 const repeated=await call(reply,{...first,idempotency_key:randomUUID()})
 assert.equal(repeated.content?.scheduled.id,waits.id,JSON.stringify(repeated))
 const second=await call(reply,await later(ann,'Other words for later.'))
 assert.deepEqual([second.error.code,second.error.scheduled_id],['scheduled_reply_waits',waits.id])
 assert.deepEqual(await listed('waiting'),[ann])
 assert.deepEqual((await call(list)).content.conversations.find(row=>row.id===ann).scheduled_reply,{id:waits.id,send_at:Date.parse(first.send_at),send_at_iso:first.send_at,by:'agent'})
 assert.equal(await mailed(first.content),0)
 // A teammate sees whose it is, and may cancel it but not reword what the owner said yes to.
 const [shown]=(await workflows(ann)).data.schedules
 assert.match(shown.agent,/^Agent door conformance for /)
 assert.equal((await change(waits.id,{body:'Reworded'})).status,409)
 await due()
 assert.equal(await mailed(first.content),1)
 assert.equal(await mailed(first.content),1)
 const transcript=(await call(read,{id:ann})).content,[sent]=transcript.ticket.scheduled_replies,message=transcript.messages.at(-1)
 assert.deepEqual([sent.state,sent.message_id,sent.yours,message.content,message.prepared_by.agent],['sent',message.id,true,first.content,'Agent door conformance'])
 assert.equal((await call(reply,{...first,idempotency_key:randomUUID()})).content.message.id,message.id,'the same words are not sent again')

 // Under the lasting yes nothing is asked. Whatever ends that, or moves the ticket, keeps the words in.
 const stops={
  customer:[id=>again(id,'customer','Never mind, it works now.'),/wrote on the ticket/],
  solved:[id=>app.db.prepare("UPDATE conversations SET status_category='solved' WHERE id=?").bind(id).run(),/ticket changed/],
  teammate:[async(_,row)=>assert.equal((await change(row,{action:'cancel'})).status,200),/teammate/],
  // Marked by a teammate, or on another ticket: this one stays as it was.
  marked:[id=>app.db.prepare("UPDATE contacts SET metadata_json=json_set(coalesce(metadata_json,'{}'),'$.do_not_write',json(?)) WHERE id=(SELECT contact_id FROM conversations WHERE id=?)").bind(JSON.stringify({message_id:id,conversation_id:id,at:Date.now()+1000,by:{type:'user',id:'synthetic'}}),id).run(),/asked not to be written to/],
  stopped:[()=>f.setPaused(true),/paused or stopped/,()=>f.setPaused(false)],
 }
 const kept=[]
 for(const [name,[stop,reason,after]] of Object.entries(stops)){
  const id=await write(name),words=`Your part arrives today, ${name}.`,made=await call(reply,await later(id,words))
  assert.ok(made.content?.scheduled,JSON.stringify(made))
  await stop(id,made.content.scheduled.id)
  await due()
  assert.equal(await mailed(words),0,name)
  await after?.()
  const [row]=await scheduled(id)
  assert.equal(row.state,'cancelled',name)
  assert.match(row.reason,reason)
  if(name!=='teammate')kept.push(id)
 }
 assert.deepEqual((await listed('not_sent')).sort(),kept.sort(),'the agent finds what was not sent')

 // It takes back its own, and nobody else's.
 const bob=await write('bob'),mine=(await call(reply,await later(bob,'Your part arrives on Monday.'))).content.scheduled
 assert.equal((await call(unschedule,{id:bob,scheduled_id:'other',idempotency_key:randomUUID()})).error.code,'not_found')
 assert.equal((await call(unschedule,{id:bob,scheduled_id:mine.id,idempotency_key:randomUUID()})).content.ticket.state,'cancelled')
 const theirs=await app.ok(`/api/dashboard/projects/${owner.projectId}/workflow-schedules`,{token:owner.token,status:201,
  body:{conversation_id:bob,kind:'reply',due_at:Date.now()+hour,timezone:'UTC',body:'A teammate writes later.',owner_id:shown.owner_id}})
 assert.equal((await call(unschedule,{id:bob,scheduled_id:theirs.data.id,idempotency_key:randomUUID()})).error.code,'not_yours')
 assert.equal((await call(reply,await later(bob,'Your part arrives on Tuesday.'))).error.code,'scheduled_reply_waits')
 for(const bad of [{send_at:at(-hour)},{send_at:'tomorrow at nine'},{send_at:at(hour),follow_up:true}])
  assert.equal((await call(reply,{...await args(ann,'Not like this.'),...bad})).error.arguments[0].argument,'send_at')

 // One that needs the owner's own yes always waits for it. A yes in time keeps the time, and a yes after it sends at once.
 const reason='Refunds 12 pounds after the return window.',cat=await write('cat'),early=await later(cat,'We refund 12 pounds on Friday.',hour,reason),asked=await call(reply,early)
 assert.ok(asked.approval,JSON.stringify(asked))
 assert.equal(await decide(asked.approval),'executed')
 const answer=async id=>(await call(read,{id})).content.ticket.asked_owner[0].answer
 assert.equal(await answer(cat),'yes_scheduled')
 const amy=await write('amy'),unmarked=await call(reply,await later(amy,'We refund 14 pounds on Friday.'))
 assert.ok(unmarked.approval,'money waits for his own yes also when it is for later')
 assert.equal(await mailed(early.content),0)
 const dan=await write('dan'),late=await later(dan,'We refund 13 pounds on Friday.',hour,reason),open=await call(reply,late)
 await due()
 assert.equal(await mailed(early.content),1)
 assert.equal(await answer(cat),'yes_sent')
 assert.equal(await mailed(late.content),0,'no yes, no send')
 await app.configure({H2H_LOCAL:'true',H2H_WORKFLOW_NOW:String(Date.now()+2*hour)})
 assert.equal((await call(reply,late)).approval,open.approval,'it still waits for his answer')
 assert.equal(await decide(open.approval),'executed')
 assert.equal(await mailed(late.content),1)
 assert.ok((await call(reply,late)).content.message.id)
 await app.configure({H2H_LOCAL:undefined,H2H_WORKFLOW_NOW:undefined})

 // The owner takes his lasting yes back: what waits under it is not sent.
 const eve=await write('eve'),rests=await call(reply,await later(eve,'Your part arrives in June.'))
 assert.ok(rests.content.scheduled)
 const [grant]=(await person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at)
 await person('/agents/api/standing/'+grant.id+'/take-back',{})
 await due()
 assert.equal(await mailed('Your part arrives in June.'),0)
 assert.match((await scheduled(eve))[0].reason,/yes to replies was taken back/)

 // Erasing the customer leaves none of it.
 const contact=(await app.first('SELECT contact_id FROM conversations WHERE id=?',eve)).contact_id
 await app.ok(`/api/management/projects/${owner.projectId}/contacts/${contact}/erase`,{token:owner.token,body:{}})
 const left=await app.first('SELECT result_json FROM h2h_agent_operations WHERE id=?',rests.content.scheduled.id)
 assert.deepEqual(JSON.parse(left.result_json),{})
}
