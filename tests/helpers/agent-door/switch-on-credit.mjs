import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

const page='happytohelp.switch_on.read',dry='happytohelp.switch_on.dry_run',compare='happytohelp.switch_on.compare'
const outside='happytohelp.switch_on.outside',propose='happytohelp.switch_on.propose'
const old='Ask again tomorrow.',reply='We will refund 5 EUR.',why='A synthetic comparison.'

// The dashboard and signed tools must tell the same story, including after reopening the database.
export async function checkCredit(f,{call,record}){
 const {app,owner,native}=f,base=`/api/dashboard/projects/${owner.projectId}/switch-on`
 const create=async content=>{
  const {id}=await f.intake(content)
  const [message]=(await native(`/api/conversations/${id}/messages`)).messages
  assert.equal(message.content,content)
  return {id,message_id:message.id}
 }
 const target=await create('When will it arrive?'),hold=await create('Can someone check?')
 const {message_id}=target
 const person=state=>native(`${base}/${message_id}/outside`,{method:'PUT',body:{state}})
 const answer=(text,at)=>record(outside,{...target,state:'answered',text,at})
 const judge=(verdict='well',better='same')=>record(compare,{...target,verdict,better,why})
 const current=async()=>(await native(base)).turns.find(row=>row.message_id===message_id)
 const filtered=async view=>(await call(page,{view})).turns.map(row=>row.message_id)
 const stored=()=>app.first('SELECT verdict,verdict_of,verdict_why,money FROM switch_on_turns WHERE message_id=?',message_id)
 assert.deepEqual((await record(propose,{...hold,would:'hold',needs:'Ask the owner.'})).recorded,hold)
 assert.deepEqual((await record(compare,{...hold,better:'unknown',why:'No timing evidence.'})).recorded,hold)
 assert.deepEqual((await record(propose,{...target,would:'reply',reply})).recorded,target)
 const manager=(await current()).manager
 assert.deepEqual((await answer(old)).recorded,target)
 assert.deepEqual((await judge()).recorded,target)
 const check=async(state,compared,waiting=false)=>{
  const {turns,totals}=await native(base),row=turns.find(turn=>turn.message_id===message_id)
  assert.deepEqual([row.manager,row.actual.state,row.compared],[manager,state,compared])
  const counts={well:Number(compared?.verdict==='well'),better_same:Number(compared?.better==='same'),money:Number(!!compared?.money),
   wrong:Number(compared?.verdict==='wrong'),money_wrong:Number(compared?.verdict==='wrong'&&compared.money),
   not_judged:Number(!compared?.better),to_compare:Number(waiting),no_answer:Number(!waiting&&!compared?.verdict),hold:1,nobody_can_tell:1}
  for(const [name,value] of Object.entries(counts))assert.equal(totals[name],value,name)
  for(const view of ['well','better_same','money','not_judged','to_compare'])assert.deepEqual(await filtered(view),counts[view]?[message_id]:[],view)
  assert.deepEqual(await filtered('nobody_can_tell'),[hold.message_id])
  const sum=await call(dry,{days:14})
  assert.equal(sum.cases,2)
  assert.equal(sum.examples.some(item=>item.note===why),!!compared)
  assert.ok(sum.examples.some(item=>item.note==='Nobody can tell: No timing evidence.'))
  assert.equal(sum.measures.find(item=>item.label.startsWith('Say something about money'))?.new,compared?.verdict?String(counts.money):undefined)
  assert.ok(sum.headline.includes(`both serve ${counts.better_same} as well`))
  assert.equal(sum.headline.includes('1 as good'),!!counts.well)
 }
 const good={verdict:'well',better:'same',why,money:true}
 await check('answered_outside',good)
 const {widget_key}=await native('/api/identity/projects/'+owner.projectId)
 const visitor=await app.ok('/api/identity/widget/session',{headers:{Origin:app.origin},body:{widgetKey:widget_key}})
 await app.call(`${base}/${message_id}/outside`,{token:visitor.token,method:'PUT',body:{state:null},status:403})
 const limited=await f.bearer(['happytohelp.conversations.read'])
 assert.equal((await record(outside,{...target,state:'not_answered'},limited)).refused,'insufficient_scope')
 assert.equal((await record(compare,{...target,id:hold.id,verdict:'wrong',why})).refused,'not_recorded')
 assert.deepEqual((await current()).compared,good)
 await person(null)
 await app.configure({})
 await check('unknown',null)
 assert.deepEqual(await stored(),{verdict:null,verdict_of:null,verdict_why:'',money:0})
 assert.equal((await judge()).refused,'nothing_to_compare')

 // The same answer again cannot revive its old credit. A fresh verdict recomputes money.
 assert.deepEqual((await answer(old)).recorded,target)
 assert.equal((await current()).compared,null)
 assert.deepEqual((await judge('wrong','old')).recorded,target)
 await check('answered_outside',{verdict:'wrong',better:'old',why,money:true})
 assert.deepEqual((await answer(reply)).recorded,target)
 await check('answered_outside',null,true)
 assert.equal((await current()).actual.outside.text,reply)
 assert.deepEqual((await judge()).recorded,target)
 assert.deepEqual((await answer(reply)).recorded,target)
 await check('answered_outside',{...good,money:false})
 assert.deepEqual((await answer(reply,Date.now())).recorded,target)
 assert.equal((await current()).compared,null,'even a time correction changes the evidence')
 assert.deepEqual((await judge()).recorded,target)
 await person('not_answered')
 await check('not_answered',null)
 assert.deepEqual((await record(compare,{...target,better:'new',why})).recorded,target)
 assert.equal((await answer(old)).refused,'not_recorded')
 assert.equal((await current()).compared.better,'new','a refused edit cannot withdraw a judgement')
 await person(null)
 assert.equal((await current()).compared,null)
 assert.deepEqual((await record(outside,{...target,state:'not_answered',text:'No reply.'})).recorded,target)
 assert.equal((await judge()).refused,'nothing_to_compare')
 await check('not_answered',null)
 await person(null)
 assert.deepEqual((await record(compare,{...target,better:'unknown',why})).recorded,target)
 await person(null)
 assert.equal((await current()).compared.better,'unknown','taking back nothing changes nothing')

 // Either request can win. A verdict on the withdrawn words must never survive both.
 assert.deepEqual((await answer(old)).recorded,target)
 assert.equal((await current()).compared,null)
 const [result]=await Promise.all([judge(),person(null)])
 assert.ok(result.recorded||['nothing_to_compare','not_recorded'].includes(result.refused))
 await check('unknown',null)
 // The journey Worker can also place a correction exactly between readPair and the guarded UPDATE.
 if(app.request){
  assert.deepEqual((await answer(old)).recorded,target)
  const raced=await record(compare,{...target,verdict:'well',better:'same',why},undefined,{
   'x-test-statement':'UPDATE switch_on_turns SET verdict',
   'x-test-before-statement':`UPDATE switch_on_turns SET outside_text='${reply}' WHERE message_id='${message_id}'`})
  assert.equal(raced.refused,'not_recorded')
  assert.equal((await current()).actual.outside.text,reply)
  await check('answered_outside',null,true)
  await person(null)
 }

 // Older versions left this impossible combination behind. Reading must neither count nor rewrite it.
 await app.sql("UPDATE switch_on_turns SET verdict='well',verdict_of=proposed_at,verdict_why=?,money=1 WHERE message_id=?",JSON.stringify({better:'same',why}),message_id)
 const legacy=await stored()
 await check('unknown',null)
 assert.deepEqual(await stored(),legacy)
 assert.deepEqual((await answer(old)).recorded,target)
 assert.equal((await current()).compared,null)
 // When words do exist, old records cannot tell us whether these are the original words.
 await app.sql("UPDATE switch_on_turns SET verdict='well',verdict_of=proposed_at,verdict_why=?,money=1 WHERE message_id=?",legacy.verdict_why,message_id)
 assert.deepEqual((await current()).compared,good)
 assert.deepEqual((await judge()).recorded,target)
 // A native answer arriving later supersedes the outside one.
 await native(`/api/conversations/${target.id}/messages`,{body:{localId:randomUUID(),expectedRevision:1,content:reply}})
 await check('answered_here',null,true)
 assert.deepEqual((await judge()).recorded,target)
 await app.configure({})
 await check('answered_here',{...good,money:false})
 assert.equal(app.requests.length,0)
}
