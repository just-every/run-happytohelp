import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const question='Lantern pickup locker?',copy='Use violet hatch.',revision='Bring amber voucher.',actual=copy+' '+revision
const read='happytohelp.switch_on.read',scope='happytohelp.conversations.read'

// At .162 the customer asked. At .645 the team copied part of the answer onto another ticket,
// and at .738 published the rest. The export loses the order. Fractional ISO can do this within a millisecond too.
function history(format,second){
 const intercom=format==='intercom',fractional=format==='fractional'
 const stamp=ms=>{
  if(intercom)return Math.floor(ms/1000)
  const iso=new Date(ms).toISOString()
  return fractional?iso:iso.slice(0,19)+'Z'
 }
 const time=second+(fractional?162:0),step=fractional?1:1000
 const at=ms=>fractional?stamp(time).replace('Z',ms+'Z'):stamp(second+ms)
 const before=stamp(time-step),later=stamp(time+step),early=stamp(second-5000)
 const rows=[]
 function pair(id,body,created_at,answer,updated_at){
  const name='Customer '+id,email='visitor'+id+'@example.test'
  if(intercom){
   const who=String(id)
   rows.push({type:'contact',id:who,name,email,created_at:early,updated_at:early},
    {type:'conversation',id:who,created_at,updated_at,state:'closed',channel:{initial:'messenger'},
     contacts:{type:'contact.list',contacts:[{type:'contact',id:who}]},source:{id:'source-'+id,type:'messenger',body,author:{type:'contact',id:who}},
     conversation_parts:{type:'conversation_part.list',total_count:1,conversation_parts:[
      {type:'conversation_part',id:'reply-'+id,part_type:'comment',body:answer,author:{type:'admin',id:'staff'},created_at:updated_at,updated_at}]}})
  }else rows.push({user:{id,name,email,role:'end-user',created_at:early}},
   {ticket:{id,requester_id:id,subject:body,status:'closed',created_at,updated_at,via:{channel:'email'},comments:[
    {id:id*10,author_id:id,public:true,body,created_at},{id:id*10+1,author_id:99,public:true,body:answer,created_at:updated_at}]}})
 }
 function article(id,title,body,updated_at){
  const fields={title,body,created_at:early,updated_at}
  rows.push(intercom?{type:'article',id:String(id),state:'published',...fields}:{article:{id,draft:false,user_segment_id:null,...fields}})
 }
 if(!intercom)rows.push({user:{id:99,name:'Helper',role:'agent',email:'helper@example.test',created_at:early}})
 pair(1,question,at(162),actual,stamp(second+2000))
 // Counting the two ineligible lantern matches in word frequencies would put Pickup first.
 pair(2,'Lantern locker',early,copy,at(645))
 pair(3,'Lantern',early,'Ask reception.',before)
 pair(4,'Pickup hours',early,'Check opening times.',before)
 pair(5,'Lantern delivery',early,'Later reply.',later)
 article(1,'Lantern locker',revision,at(738))
 article(2,'Lantern','Show receipt.',before)
 article(3,'Pickup hours','Weekdays only.',before)
 article(4,'Lantern delivery','Later article.',later)
 return {rows,time,step}
}

async function importHistory(f,record,vendor,rows){
 const file=Buffer.from(rows.map(row=>JSON.stringify(row)).join('\n')+'\n'),hash=createHash('sha256').update(file).digest('hex')
 const grant=await f.bearer(['happytohelp.import'])
 const move=async(action,args)=>{
  const result=await record('happytohelp.import.'+action,{vendor,...args},grant)
  assert.equal(result.refused,undefined,action+' '+result.refused)
  return result
 }
 const {uploadId}=await move('upload',{name:'chronology.jsonl',bundleSha256:hash,totalBytes:file.length,totalChunks:1,index:0,chunkSha256:hash,base64:file.toString('base64')})
 const plan=await move('plan',{uploadId})
 assert.deepEqual(plan.rejected,[])
 for(let batch=0;;batch++){
  assert.ok(batch<10,'import must finish')
  const {job}=await move('apply',{planId:plan.planId,reviewedFingerprint:plan.fingerprint})
  if(job.state==='completed')break
 }
}

export async function checkChronology(format,f,{call,record}){
 const {app}=f,{rows,time,step}=history(format,Math.floor(Date.now()/1000)*1000-86400000)
 await importHistory(f,record,format==='intercom'?'intercom':'zendesk',rows)
 const target=await app.first('SELECT conversation_id id,id message_id FROM messages WHERE content=?',question)
 const stamps=await app.sql(`SELECT content,created_at FROM messages UNION ALL
  SELECT json_extract(snapshot_json,'$.content') content,created_at FROM knowledge_article_history`)
 const times=new Map(stamps.map(row=>[row.content,row.created_at]))
 assert.deepEqual([question,copy,revision,'Ask reception.','Show receipt.','Later reply.','Later article.'].map(text=>times.get(text)),
  [time,time,time,time-step,time-step,time+step,time+step])
 const {message_id}=target,withArticles=await f.bearer([scope,'happytohelp.articles.read'])
 const blind=async()=>(await call(read,{message_id},withArticles)).turn
 const initial=await blind()
 await app.configure({})
 const turn=await blind()
 assert.deepEqual(turn,initial)
 const {earlier_answers,articles,articles_written_since}=turn.known
 const limited=(await call(read,{message_id},await f.bearer([scope]))).turn.known
 assert.deepEqual(limited,{earlier_answers,articles:[],not_looked_in:['articles']})
 // Use only the two top matches. Reveal the actual reply for comparison after recording.
 const reply=earlier_answers[0].answer+' '+articles[0].content
 assert.deepEqual((await record('happytohelp.switch_on.propose',{...target,would:'reply',reply})).recorded,target)
 const pair=(await call(read,{view:'to_compare'})).turns.find(row=>row.message_id===message_id)
 assert.deepEqual([pair.manager.reply,pair.actual.reply.text,pair.actual.reply.imported],[reply,actual,true])
 const same=reply===pair.actual.reply.text
 assert.deepEqual((await record('happytohelp.switch_on.compare',{...target,better:same?'same':'old',verdict:same?'well':'different',why:same?'Identical instructions.':'The team had more specific instructions.'})).recorded,target)
 assert.deepEqual(await blind(),initial)
 const {totals}=await call(read,{})
 assert.deepEqual(turn.messages.map(message=>message.content),[question])
 assert.ok(earlier_answers.every(item=>item.answered_at<time))
 assert.doesNotMatch(JSON.stringify(turn),/violet|amber|Later reply|Later article/)
 assert.equal(app.requests.length,0)
 assert.deepEqual({format,answers:earlier_answers.map(item=>item.answer),articles:articles.map(item=>item.content),articles_written_since,reply,well:totals.well,better_same:totals.better_same,different:totals.different},
  {format,answers:['Ask reception.','Check opening times.'],articles:['Show receipt.','Weekdays only.'],articles_written_since:2,reply:'Ask reception. Show receipt.',well:0,better_same:0,different:1})
}
