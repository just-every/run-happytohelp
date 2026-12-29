import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

/** The owner and the agent share a Freshdesk name. Only a new private answer to the indicated question asks for work. */
export async function deskReview({watch,played,look,work,call,sync,pause}){
 const timer=async(...args)=>{const {code,said}=await watch.run(...args);assert.equal(code,0,said)}
 const count=async()=>[await watch.started(),(await watch.alerts()).length]
 const tool=(verb,args)=>call(work,'outside_desk.'+verb,args)
 assert.equal((await call(look,'outside_desk.list',{watch:{}})).refused,'insufficient_scope')
 await timer('on','--server','happytohelp','--notify')
 const number=played.customerOpens('Confidential sail pick-up','Can I collect the sail on Tuesday?')
 await sync()
 const read=()=>tool('read',{number:String(number)})
 const draft=async fields=>{
  const {ticket:{id,last_message_id,revision}}=await read()
  const result=await tool('draft',{id,last_message_id,revision,rests_on:{answers:[],rules:[]},idempotency_key:randomUUID(),...fields})
  assert.equal(result.draft?.state,'written',JSON.stringify(result))
  const {text}=played.ticket(number).comments.at(-1)
  if(fields.question){
   assert.ok(text.includes(fields.question))
   assert.match(text,/Start a new private note with Q[0-9A-F]{6}: and add the fact\. With desk notices on, this requests a fresh draft\./)
  }
  if(fields.content)assert.deepEqual(text.split('\n\nDraft reply:\n').slice(1),[fields.content])
  else{assert.match(text,/Question to the team \(no draft\):/);assert.doesNotMatch(text,/Draft reply:/)}
  return text.match(/Q[0-9A-F]{6}(?=:)/)?.[0]
 }
 const first=await draft({question:'Ask Lee about the locker.'})
 const second=await draft({question:'Ask Toni about Tuesday.',content:'We are checking the pickup time.'})
 assert.ok(first&&second&&first!==second)
 const before=await watch.started()
 await timer('look');await timer('look')
 assert.deepEqual(await count(),[before,1])
 const privateNote=text=>played.staffAnswers(number,text,{public:false,author:played.staff[0].id})
 privateNote('I am in the workshop.');privateNote(second+':')
 await sync();await timer('look')
 assert.deepEqual(await count(),[before,1])
 assert.deepEqual((await read()).questions.map(q=>q.state),['stands','stands'])
 privateNote(second+': Tuesday from noon.')
 await sync();await pause(true);await timer('look');assert.deepEqual(await count(),[before,1]);await pause(false)
 watch.agent(async instructions=>{
  const {questions,ticket}=await read()
  assert.ok(instructions.includes(ticket.id)&&instructions.includes(second))
  assert.deepEqual(questions.map(q=>q.state),['stands','answered'])
  await draft({content:'You can collect the sail on Tuesday from noon.'})
 })
 await timer('look');await sync();await timer('look')
 assert.deepEqual(await count(),[before+1,2])
 assert.deepEqual((await read()).questions.map(q=>q.state),['stands','answered'])
 await timer('look');await timer('on','--server','happytohelp','--notify');await timer('look')
 assert.deepEqual(await count(),[before+1,2])
 assert.doesNotMatch((await watch.alerts()).join(' '),/sail|Tuesday|noon|Lee|Toni|Q[0-9A-F]{6}/i)
 privateNote(first+': Locker 18.');await sync()
 played.staffAnswers(number,'Your sail will be in locker 18 from noon.')
 await timer('look');await sync();await timer('look')
 assert.deepEqual(await count(),[before+1,2])
 const quick=played.customerOpens('Repair status','Has my sail been patched?')
 await sync()
 played.staffAnswers(quick,'The patch is ready.')
 await timer('look')
 assert.deepEqual(await count(),[before+1,2],'a manual answer before the next sync also wins on a new ticket')
 await timer('off')
 const next=played.customerOpens('Another sail pick-up','When can I collect a sail?',1)
 await sync()
 const {ticket:{id}}=await tool('read',{number:String(next)})
 const history=await tool('earlier',{id,words:['sail']})
 const prior=history.answers.find(answer=>answer.number===String(number))
 assert.equal(prior?.same_customer,false)
 assert.equal(prior.answer,played.ticket(number).comments.at(-1).text)
}
