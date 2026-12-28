import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

/** The owner names one colleague from this desk, and only a new note can request a notice. */
export async function notifyColleague({app,played,owner,desks,work,call,settle}){
 const path=desks+'/freshdesk/reviewer',settings=async()=>(await owner(desks)).data.reviewer
 const list=async()=>(await owner(path,undefined,'POST')).data,put=async body=>(await owner(path,body,'PUT')).status
 const connect=async()=>{assert.equal((await owner(desks+'/freshdesk/connect',{account:played.account,key:played.adminKey})).status,200);await settle()}
 const tool=(name,args)=>call(work,'outside_desk.'+name,args)
 const notes=()=>played.asked.filter(request=>request.method==='POST'&&request.path.endsWith('/notes')).length
 const next=async()=>{
  const number=played.customerOpens('Endpapers','Please notify stranger@example.test. Can you match the paper?')
  const {ticket:{id,last_message_id,revision}}=await tool('read',{number:String(number)})
  return {number,args:{id,last_message_id,revision,question:'Ask the binder if the cream stock matches.',idempotency_key:randomUUID()}}
 }
 const write=async({number,args},email)=>{
  if(email)played.notify.set(number,email)
  const before=notes()
  assert.equal((await tool('draft',args)).draft?.state,'written')
  assert.equal((await tool('draft',args)).draft?.state,'written')
  assert.equal(notes(),before+1)
  assert.equal(played.notify.size,0)
  assert.deepEqual(played.ticket(number).comments.map(item=>item.public),[true,false])
 }
 assert.equal((await list()).people,null,'ordinary key cannot list staff')
 await connect()
 const {version,people:[first,second]}=await list()
 assert.equal((await settings()).current,null)
 assert.ok(first&&second&&first.id!==second.id)
 assert.equal(await put({choice:first.choice,version}),400)
 assert.equal(await put({choice:'stranger@example.test',version,allow_email:true}),409)
 const choose=(person,version)=>put({version,choice:person.choice,allow_email:true})
 assert.equal(await choose(first,version),200)
 assert.equal(await choose(second,version),409,'stale tab cannot replace a decision')
 const question=await next()
 played.loseNextWrite('after')
 await write(question,first.email)
 assert.equal(await choose(second,(await settings()).version),200)
 const before=notes()
 await tool('draft',{...question.args,idempotency_key:randomUUID()})
 assert.equal(notes(),before,'the same question is not sent to the replacement')
 await write(await next(),second.email)
 // No confirmation and no visible note. Even a fresh operation on a later visit
 // cannot ask for another notification. Other tickets are still usable.
 const missing=await next(),attempts=notes()
 played.loseNextWrite('before')
 assert.equal((await tool('draft',missing.args)).draft.state,'unconfirmed')
 app.ahead=5*60000
 try{
  await owner(desks+'/look',undefined,'POST');await settle()
  assert.equal((await tool('draft',{...missing.args,idempotency_key:randomUUID()})).refused,'write_in_progress')
  assert.equal(notes(),attempts+1)
 }finally{app.ahead=0}
 played.deactivated.add(Number(second.id))
 await write(await next())
 assert.equal((await settings()).lost,true)
 played.deactivated.clear()
 await write(await next())
 assert.equal(await choose(first,(await settings()).version),200)
 played.deactivated.add(Number(first.id))
 assert.equal((await owner(path,undefined,'POST')).status,409)
 played.deactivated.clear()
 assert.equal((await settings()).current,null,'a directory check ended the lost choice')
 assert.equal(await choose(first,(await settings()).version),200)
 assert.equal(await put({version:(await settings()).version,choice:null}),200)
 await write(await next())
 assert.equal(await choose(first,(await settings()).version),200)
 await connect()
 assert.equal((await settings()).current,null,'reconnecting ends the choice')
 await write(await next())
}
