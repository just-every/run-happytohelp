import assert from 'node:assert/strict'

/** The next shift starts without numbers. Identical questions and the same sender
 * do not make a receipt, a substantive reply and silence interchangeable. */
export async function handoff({app,played,owner,desks,call,look,setTime}){
 const tool=(verb,args)=>call(look,'outside_desk.'+verb,args)
 const refresh=async()=>{assert.equal((await owner(desks+'/look',undefined,'POST')).status,202);await app.drainJobs()}
 const start=played.asked.length,at=Math.floor(Date.now()/1000)*1000-120000
 const receipt='We will check the Friday hours and write tomorrow.',answer='The counter closes at six on Friday.'
 const staff={author:played.staff[0].id}
 try{
  setTime(at)
  const numbers=[0,1,2].map(i=>played.customerOpens('Collection','When do you close on Friday?',i))
  const [silent,promise,real]=numbers
  setTime(at+30000)
  played.sets(silent,'pending')
  played.staffAnswers(silent,'The rota is in the office.',{public:false})
  played.staffAnswers(promise,receipt,staff)
  played.staffAnswers(real,answer,staff)
  await refresh()
  await app.configure({})
  const {waiting}=await tool('list',{})
  const {follow_up:view}=await tool('list',{follow_up:'recent'})
  assert.ok(!waiting.some(t=>numbers.includes(+t.number)))
  const find=words=>view.tickets.find(t=>t.messages.at(-1)?.text===words)
  const held=view.tickets.find(t=>t.provider_status==='pending')
  assert.deepEqual([held.number,held.public_reply,held.unanswered_since,held.messages.length],[String(silent),'none_seen',at,1])
  const due=find(receipt),complete=find(answer)
  assert.deepEqual([due.number,complete.number],[String(promise),String(real)])
  for(const t of [due,complete]){
   assert.equal(t.public_reply,'seen')
   assert.equal(t.messages[1].author_id,String(staff.author))
   assert.equal(t.messages[0].id,held.messages[0].id)
  }
  const {ticket}=await tool('read',{number:held.number})
  assert.deepEqual([ticket.account,ticket.state,ticket.public_reply],[played.account,'paused','none_seen'])
  setTime(at+60000)
  played.staffAnswers(promise,answer,staff)
  await refresh()
  const next=(await tool('list',{follow_up:'open'})).follow_up.tickets.find(t=>t.number===due.number)
  assert.deepEqual(next.messages.slice(0,-1),due.messages)
  assert.equal(next.messages.at(-1).text,answer)
  assert.notEqual(next.messages.at(-1).id,due.messages.at(-1).id)
  assert.ok(played.asked.slice(start).every(r=>r.method==='GET'))
  for(const n of numbers)played.solve(n)
 }finally{setTime(undefined)}
}
