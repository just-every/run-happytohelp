import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {lostResponse} from '../email/app.mjs'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {autonomousPolicy,seconds,signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const reply='happytohelp.conversations.reply',start='happytohelp.conversations.start',read='happytohelp.conversations.read',integrations='happytohelp.integrations.read',list='happytohelp.conversations.list',withdraw='happytohelp.conversations.withdraw',leave='happytohelp.people.do_not_write',setStatus='happytohelp.conversations.status',draft='happytohelp.conversations.draft'
const publish='happytohelp.articles.publish',update='happytohelp.conversations.update'
const resend='https://api.resend.com/emails',inbound='support-inbound@example.test'

export async function shop(t,startApp,{fresh=false,mailFixture=()=>Response.json({id:'fixture-'+randomUUID()})}={}){
 const f=await sponsorBindingFixture({document:autonomousPolicy(),withTicket:false,start:startApp,fresh,
  outbound:request=>request.url===resend?mailFixture(request):Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})})
 const {app,owner,context}=f
 t.after(()=>app.close())
 await f.connect();await f.adopt()
 if(!fresh){
  await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:'support@example.test',INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
  await app.db.prepare("INSERT OR REPLACE INTO email_settings VALUES(?,'Support','support@example.test',?,1,1)").bind(owner.projectId,inbound).run()
 }
 const call=async(name,args={},version='2026-07-28',held,requestState)=>{
  const response=await app.call('/mcp',{token:held??await f.boundBearer([read,reply,start,integrations,list,leave,setStatus,draft,publish,update,'happytohelp.articles.read'],context.consent),
   headers:{'Mcp-Method':'tools/call','Mcp-Name':name,'MCP-Protocol-Version':version,Accept:'application/json, text/event-stream'},
   body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,...(requestState&&{requestState}),_meta:{'io.modelcontextprotocol/protocolVersion':version}}}})
  assert.ok(response.data.result,JSON.stringify(response.data))
  const {structuredContent,_meta:meta}=response.data.result,error=meta['com.runeditrun/error']
  return {content:structuredContent,error,approval:(meta['com.runeditrun/approval']??error?.approval)?.id,words:meta['com.happytohelp/approval'],request:meta['com.runeditrun/business-request']??error?.business_request,text:response.data.result.content,receipt:meta['com.runeditrun/receipt'],review:meta['com.runeditrun/review'],state:response.data.result.requestState}
 }
 const person=(path,body)=>app.call(path,{body,headers:{Origin:app.origin,Cookie:'h2h_session='+owner.token}})
 const view=async id=>(await person('/agents/api/approvals/'+id)).data.approval
 const answer=async(id,more={},verb='approve')=>{
  const {revision,summary_sha256,yes,returned}=await view(id)
  return person(`/agents/api/approvals/${id}/${verb}`,{revision,summary_sha256,yes,again_from:returned?.again_from,...more})
 }
 const decide=async(id,verb)=>(await answer(id,{},verb)).data.approval.state
 const settle=async()=>{for(let i=0;i<2;i++){await app.drainJobs();await app.scheduled()}}
 const mailed=async text=>{await settle();return app.requests.filter(request=>request.url===resend).map(request=>JSON.parse(request.body)).filter(item=>item.text?.includes(text)).length}
 const write=async name=>(await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},
  body:{from:name+'@example.test',to:inbound,messageId:`<${randomUUID()}@example.test>`,subject:'Order of '+name,text:'Can you help me with my order?'}})).conversationId
 const args=async(id,content,ask_owner,money='none')=>{
  const {ticket}=(await call(read,{id})).content
  return {id,content,revision:ticket.revision,last_message_id:ticket.last_message_id,money,idempotency_key:randomUUID(),...(ask_owner&&{ask_owner})}
 }
 /** What the owner can read afterwards: each question and each answer about money, oldest first. */
 const moneyLog=async()=>(await app.db.prepare("SELECT action,outcome,target_id,detail_json FROM audit_events WHERE action LIKE 'agent.money_%' ORDER BY rowid").all()).results
  .map(({detail_json,...row})=>({...row,...JSON.parse(detail_json)}))
 return {moneyLog,f,app,owner,context,call,person,view,answer,decide,mailed,write,args,...businessToday(app,context)}
}

/** The owner's Business reads one request with its own signed pull, as each look at his Today does. */
export function businessToday(app,context){
 const today=async(c,{headers={'Rer-Business-Today':'v1'},...claims}={})=>{
  const {issuer,installationId,kid,privateKey}=context.signer,iat=seconds()
  const pull=await signJws(privateKey,kid,'rer-native-approval-read+jwt',{v:1,iss:issuer,aud:app.origin,sub:installationId,business:context.business,
   manager:c.actor,owner:c.owner,approval:c.id,decision:c.decision,jti:randomUUID(),iat,exp:iat+60,...claims})
  return app.call('/api/rer/native-approval-read',{body:{pull},headers:{'Rer-Native-Approval-Owner-Authority':'v1','Rer-Native-Approval-Policy-Change':'v1','x-test-meter-d1':'1',...headers}})
 }
 // Its words while it waits, and only its state when it is over. `standing`: whether a yes also covers later ones of its kind.
 const shows=async(request,state,standing=false)=>{
  const c=request.arguments,{status,data,headers}=await today(c,{press:true,headers:{'Rer-Business-Today':'v1','Rer-Native-Approval-Press':'v1'}})
  assert.deepEqual([status,data.state,data.standing,'ask' in data,headers.get('x-test-d1-writes'),headers.get('Rer-Native-Approval-Policy-Change')],[200,state,standing,state==='pending','0','v1'],JSON.stringify(data))
  for(const key of ['business','owner','installation','native_owner','actor','tool','rule','decision','summary_sha256','effect','policy','classes'])assert.deepEqual(data[key],c[key],key)
  return data.ask
 }
 return {today,shows}
}

/** A held reply names the hour after which a yes comes too late. The clock ends nothing: the owner reads it before his yes, and the agent is asked to write again. */
async function untilTheHour({call,args,person,view,mailed,today},ticket){
 const given=async(content,runs_out_at)=>({...await args(ticket,content,'Gives a free day.'),runs_out_at}),header='Rer-Native-Approval-Runs-Out'
 assert.equal((await call(reply,await given('No zone.','2026-12-26T22:00'))).error.arguments[0].argument,'runs_out_at')
 const at=new Date(Date.now()+3000).toISOString(),text='You may keep it until tonight.',{approval:id,request}=await call(reply,await given(text,at)),early=await view(id)
 const told=await today(request.arguments,{headers:{[header]:'v1'}}),untold=await today(request.arguments)
 assert.deepEqual([told.data.runs_out_at,told.headers.get(header),untold.data.runs_out_at,untold.headers.get(header)],[at,'v1',undefined,null])
 await new Promise(done=>setTimeout(done,Date.parse(at)-Date.now()+50))
 const [asked]=(await call(read,{id:ticket})).content.ticket.asked_owner;assert.deepEqual([asked.answer,asked.runs_out_at],['waiting',at]);assert.match(asked.next,/has passed.*withdraw.*as things stand now/)
 // His page was open before the hour: he is shown it again, and the yes he then gives sends these words.
 const yes=(shown,more={})=>person(`/agents/api/approvals/${id}/approve`,{revision:shown.revision,summary_sha256:shown.summary_sha256,yes:shown.yes,again_from:shown.returned?.again_from,...more})
 const again=await yes(early);assert.deepEqual([again.status,again.data.approval.time_passed.passed,await mailed(text)],[409,at,0]);assert.match((await person('/agents/approvals/'+id)).data,/data-time-passed[\s\S]*data-approval-action="approve"/)
 assert.equal((await yes(again.data.approval,{passed:at})).data.approval.state,'executed');assert.equal(await mailed(text),1)
}
/** A reply marked with ask_owner waits for a yes of its own, and that yes allows nothing else. */
export async function askOwnerJourney(t){
 const s=await shop(t),{f,app,owner,call,person,view,answer,decide,mailed,write,args,today,shows,moneyLog}=s
 // Any held call says once how the owner hears of it, and asks him once: the same call read again passes on the same request.
 // A write is known again by its key, a read by the state its answer gave.
 const repeat=(name,value,held)=>call(name,value,undefined,undefined,value.idempotency_key?undefined:held.state)
 const holds=async(name,value,standing)=>{
  const held=await call(name,value),again=await repeat(name,value,held)
  assert.ok(held.approval,JSON.stringify(held))
  assert.match(held.words.tell_owner,/does not know yet.*on his Today, once.*native_approval\.reference.*already done that.*do not do it again/)
  assert.match(held.words.after_approval,/^Nothing more is needed from you after that/)
  assert.deepEqual([again.approval,again.request],[held.approval,held.request])
  assert.equal(held.request.arguments.id,held.approval)
  const ask=await shows(held.request,'pending',standing)
  return {...held,ask}
 }
 // His yes runs it once. The same key returns that result, and Today sees that it is over.
 const ran=async(name,value,held,standing)=>{
  await shows(held.request,'executed',standing)
  const done=await repeat(name,value,held),again=await repeat(name,value,held)
  assert.equal(done.receipt?.approval_id,held.approval,JSON.stringify(done))
  assert.deepEqual(again.content,done.content)
  return done.content
 }
 const runs=async(name,value,held,standing)=>{
  assert.equal(await decide(held.approval),'executed')
  return ran(name,value,held,standing)
 }
 const standing=async()=>(await person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at)
 const permission=async()=>(await call(integrations)).content.replies.state

 // Before any yes: the mark asks for these words alone, and an ordinary first reply still asks afterwards.
 const ann=await write('ann'),reason='Refunds 12 pounds after the return window.'
 assert.equal((await call(reply,await args(ann,'Hello.','   '))).error.arguments[0].argument,'ask_owner')
 const early=await args(ann,'We refund 12 pounds today.',reason),opened=await call(reply,early)
 assert.ok(opened.approval,JSON.stringify(opened))
 assert.match(opened.words.covers,/one reply/)
 assert.match(opened.words.does_not_cover,/no other reply/)
 assert.equal(opened.words.how_to_allow_replies,undefined,'no rule lets a marked reply go')
 const shown=await view(opened.approval)
 assert.deepEqual([shown.yes,shown.standing],['once',undefined])
 const page=(await person('/agents/approvals/'+opened.approval)).data
 for(const text of [reason,early.content,'Your yes sends this reply only.'])assert.ok(page.includes(text),text)
 assert.ok(!page.includes('from now on'))

 // The answer says what puts it on the owner's Today: ids and digests, no words, the same each time.
 const {request}=opened,c=request.arguments
 assert.equal(request.tool,'native_approval.reference')
 assert.deepEqual([c.id,c.summary_sha256,c.url,c.classes],[opened.approval,shown.summary_sha256,'https://support.example.test/agents/approvals/'+opened.approval,[{class:'external',facts:{counterparty:'known',measure:1}}]])
 assert.ok(!JSON.stringify(request).includes('refund'))
 assert.deepEqual(JSON.parse(opened.text[1].text).business_request,request)
 assert.match(opened.words.tell_owner,/native_approval\.reference.*Never make this call again only to deliver the request/)
 assert.deepEqual((await call(reply,early)).request,request)
 const older=await call(reply,early,'2025-11-25')
 assert.deepEqual([older.request,JSON.parse(older.text[0].text).business_request],[request,request])
 const words=await shows(request,'pending')
 assert.ok(words.text.includes(early.content)&&words.subject.startsWith('Order of ann'),JSON.stringify(words));assert.deepEqual([words.to[0],words.more],['ann@example.test',undefined])
 assert.ok(words.lines[0].includes(reason))
 // Nobody else learns that it exists.
 for(const other of [{business:'other'},{owner:'other'},{manager:'other'},{approval:randomUUID()},{decision:randomUUID()}]){
  const {status,data}=await today(c,other);assert.deepEqual([status,data],[404,{code:'native_approval_unavailable'}])
 }
 for(const other of [{sub:'other'},{aud:'https://other.example'},{exp:seconds()-1}])assert.equal((await today(c,other)).status,401)
 assert.ok(!('ask' in (await today(c,{headers:{}})).data))
 assert.equal(await mailed(early.content),0)
 assert.equal(await decide(opened.approval),'executed')
 assert.equal(await mailed(early.content),1)
 await shows(request,'executed')
 assert.deepEqual(await standing(),[])
 assert.equal(await permission(),'first_reply_asks')
 await untilTheHour(s,ann)
 const bob=await write('bob'),plainFirst=await args(bob,'Your parcel is at the depot.'),first=await holds(reply,plainFirst,true)
 assert.ok(first.ask.text.includes(plainFirst.content)&&first.ask.subject.startsWith('Order of bob')&&first.ask.to[0]==='bob@example.test',JSON.stringify(first.ask))
 const ordinary=await view(first.approval)
 assert.equal(ordinary.yes,'standing')
 assert.match(ordinary.standing.words,/still asked about each reply that your manager says gives, promises, refuses or changes money, and about each sum/)
 // It ends on a day he sees before he says yes, and may change.
 const {until,until_choices:days}=ordinary.standing,askPage=(await person('/agents/approvals/'+first.approval)).data
 assert.ok(days.length>1&&days.every(day=>day>new Date().toISOString().slice(0,10)&&askPage.includes(`<option value="${day}"${day===until?' selected':''}>`)),askPage)
 for(const wrong of ['2020-01-01','2999-01-01','soon'])assert.equal((await answer(first.approval,{until:wrong})).data.code,'standing_end_invalid')
 assert.equal(await mailed(plainFirst.content),0)
 assert.equal((await answer(first.approval,{until:days[0]})).data.approval.state,'executed')
 await ran(reply,plainFirst,first,true)
 assert.equal(await mailed(plainFirst.content),1)
 const [grant]=await standing()
 assert.deepEqual([grant.until,grant.ended],[days[0],false])
 assert.equal(await permission(),'allowed')

 // Under the lasting yes an unpublished sum still waits for its own yes, whatever the manager says and whether it marks it or not. Both send once.
 const cat=await write('cat'),plain=await args(cat,'We refund 34 pounds today.'),stopped=await call(reply,plain)
 assert.match(stopped.words.covers,/^HappyToHelp holds this reply for the owner because it names 34 GBP, which is not in your published help articles/)
 assert.equal((await call(reply,plain)).approval,stopped.approval)
 assert.equal((await call(reply,{...plain,idempotency_key:randomUUID()})).error.code,'already_asked')
 assert.ok((await shows(stopped.request,'pending')).lines[0].startsWith('HappyToHelp holds this reply'))
 assert.equal((await view(stopped.approval)).yes,'once')
 assert.equal(await mailed(plain.content),0)
 assert.equal(await decide(stopped.approval),'executed')
 const sent=await call(reply,plain)
 assert.equal(sent.receipt.approval_id,stopped.approval)
 assert.equal((await call(reply,plain)).content.message.id,sent.content.message.id)
 assert.equal(await mailed(plain.content),1)
 const free=await call(reply,await args(await write('cas'),'Your parcel left the depot.'))
 assert.equal(free.receipt.standing_approval,grant.id)

 // A word for money holds nothing. It makes the tool ask the manager once more, with the sentence, and its second answer decides.
 const ela=await write('ela'),button=await args(ela,'You can do that yourself. Open the payment and press Refund.'),doubted=await call(reply,button)
 assert.deepEqual([doubted.error.code,doubted.error.sentence,doubted.approval],['money_look_again','Open the payment and press Refund.',undefined])
 assert.match(doubted.error.reason,/^Nothing was sent.*“Open the payment and press Refund\.”.*speaks of “refund”, and you said none/)
 assert.match(doubted.error.next,/same words and a new idempotency_key.*none.*decides/)
 assert.equal((await call(reply,button)).error.code,'money_look_again','the same call gets the same question')
 assert.equal(await mailed(button.content),0)
 const again={...button,idempotency_key:randomUUID()},{money:_unsaid,...silent}=again
 assert.deepEqual([(await call(reply,silent)).error.code,(await call(reply,{...silent,idempotency_key:randomUUID()})).error.arguments[0].argument],['invalid_arguments','money'])
 const second=await call(reply,{...again,idempotency_key:randomUUID()})
 assert.equal(second.receipt?.standing_approval,grant.id,JSON.stringify(second))
 assert.equal(await mailed(button.content),1)
 // A sentence that only tells how invoices work is no question. The same one beside something the company gives is.
 const lou=await write('lou'),explained=await args(lou,'You can still bill just that client in pounds. This changes that invoice only, so your other invoices stay in Australian dollars.')
 assert.equal((await call(reply,explained)).receipt?.standing_approval,grant.id)
 const given=await call(reply,await args(lou,'This changes that invoice only, and the one from March is cancelled.'))
 assert.deepEqual([given.error.code,given.error.sentence],['money_look_again','This changes that invoice only, and the one from March is cancelled.'])
 // Other words are another question. When the manager now says that they decide, the owner is asked and reads both answers.
 const promise=await args(ela,'We refund the whole month to your card.')
 assert.equal((await call(reply,promise)).error.code,'money_look_again')
 const told=await call(reply,{...promise,money:'decides',idempotency_key:randomUUID()})
 assert.match(told.words.covers,/because your manager says that it gives, promises, refuses or changes money\./)
 assert.ok((await shows(told.request,'pending')).lines.some(line=>/look at the money once more. First it said that it decides nothing about money, then that it gives/.test(line)))
 assert.equal(await decide(told.approval),'executed')
 // The security log keeps the questions and the answers, so that he sees afterwards why a reply went out.
 assert.deepEqual((await moneyLog()).filter(row=>row.target_id===ela).map(({action,outcome,said,first,approved})=>[action,outcome,said,first,approved]),
  [['agent.money_asked','refused','none',undefined,undefined],['agent.money_said','succeeded','none','none',false],
   ['agent.money_asked','refused','none',undefined,undefined],['agent.money_said','succeeded','decides','none',true]])

 const dan=await write('dan'),marked=await args(dan,'We refund 35 pounds today.',reason),held=await call(reply,marked)
 assert.ok(held.approval,JSON.stringify(held))
 assert.equal((await call(reply,marked)).approval,held.approval,'a repeat asks nothing new')
 await shows(held.request,'pending')
 assert.equal((await call(reply,marked,'2025-11-25')).error.code,'approval_required')
 const {ask_owner:_mark,...unmarked}=marked
 assert.equal((await call(reply,unmarked)).error.code,'idempotency_conflict','the mark cannot be dropped under its key')
 assert.equal(await mailed(marked.content),0)
 assert.equal(await decide(held.approval),'executed')
 const done=await call(reply,marked)
 assert.equal(done.receipt.approval_id,held.approval)
 assert.equal((await call(reply,marked)).content.message.id,done.content.message.id)
 assert.equal(await mailed(marked.content),1)
 assert.deepEqual(await standing(),[grant],'the yes he already gave stays as it was')
 const refused=await call(reply,await args(dan,'We refund 36 pounds as well.',reason))
 assert.equal(await decide(refused.approval,'reject'),'rejected')
 await shows(refused.request,'rejected')
 assert.equal(await mailed('We refund 36 pounds'),0)

 // The access that asked can also read it with its key.
 const token=await f.boundBearer([read,reply],f.context.consent),kay=await call(reply,await args(await write('kay'),'We refund 5 pounds.',reason),undefined,token)
 const key=(await f.app.first('SELECT key FROM agent_door_calls WHERE json_extract(outcome,?)=?','$.approval.id',kay.approval)).key
 const found=(await call('native_approval.read',{idempotency_key:key},undefined,token)).content
 assert.deepEqual([found.state,found.business_request],['pending',kay.request])

 // Taking the lasting yes back leaves a marked reply waiting, and its yes does not bring the lasting one back.
 const eve=await write('eve'),waiting=await call(reply,await args(eve,'We refund 37 pounds today.',reason))
 await person('/agents/api/standing/'+grant.id+'/take-back',{})
 assert.equal(await decide(waiting.approval),'executed')
 assert.equal(await mailed('We refund 37 pounds'),1)
 assert.deepEqual(await standing(),[])
 const fay=await write('fay'),later=await call(reply,await args(fay,'Your parcel left today.'))
 assert.equal((await view(later.approval)).yes,'standing')
 assert.equal(await decide(later.approval,'reject'),'rejected')

 // After its last day the next reply asks again, and his yes to that one stands anew. A yes given before end dates existed
 // has none, says so, and goes on.
 const mark=(id,until)=>app.db.prepare("UPDATE agent_door_approvals SET approvals=json_set(approvals,'$[0].until',?) WHERE id=?").bind(until,id).run()
 const lasting=async name=>{
  const asked=await call(reply,await args(await write(name),`Your parcel is with the carrier, ${name}.`))
  assert.ok(asked.approval,JSON.stringify(asked))
  assert.equal(await decide(asked.approval),'executed')
  return asked.approval
 }
 const old=await lasting('lea')
 await mark(old,'2026-01-31')
 const over=(await standing())[0]
 assert.deepEqual([over.until,over.ended,over.in_force,await permission()],['2026-01-31',true,false,'first_reply_asks'])
 assert.ok((await person('/agents/standing/'+over.id)).data.includes('data-standing-state="ended"'))
 const renewed=await lasting('mia'),[now]=await standing()
 assert.deepEqual([(await standing()).length,now.granted_by_approval,now.ended],[1,renewed,false])
 await mark(renewed,null)
 assert.deepEqual([(await standing())[0].until,await permission()],[null,'allowed'])
 assert.ok((await person('/agents/standing/'+now.id)).data.includes('data-standing-until=""'))
 assert.equal((await call(reply,await args(await write('nia'),'Your parcel is at the depot today.'))).receipt.standing_approval,now.id)
 await person('/agents/api/standing/'+now.id+'/take-back',{})
 // A lasting yes counts also when the reply it was given on could not be sent, and the page of that request says so.
 const uma=await write('uma'),unsent=await call(reply,await args(uma,'Your parcel is at the door, uma.'))
 await app.db.prepare("UPDATE conversations SET status_category='closed' WHERE id=?").bind(uma).run()
 assert.equal(await decide(unsent.approval),'refused')
 const [counts]=await standing()
 assert.equal(counts.granted_by_approval,unsent.approval)
 assert.equal((await view(unsent.approval)).lasting_yes.url,'/agents/standing/'+counts.id)
 assert.match((await person('/agents/approvals/'+unsent.approval)).data,/data-lasting-yes>Nothing was sent, but your yes to later ones counts until \d/)
 await person('/agents/api/standing/'+counts.id+'/take-back',{})
 // A cap or a review for everything he runs names no customer sends, so the first reply still asks, and one that waits
 // from before keeps its lasting yes. The cap and the review go on after that yes.
 let earlier=await call(reply,await args(await write('lee'),'Your parcel is due on Monday.'))
 for(const [index,rule] of [{do:'autonomous',max_per_day:50},{do:'autonomous',max:5},{do:'review'}].entries()){
  const open=autonomousPolicy()
  await f.advanceRevision({...open,rules:[...open.rules,{id:'everything',class:'*',seed:'happytohelp',...rule}],reviewers:['role:owner']})
  assert.equal(await permission(),'first_reply_asks')
  const asks=await call(reply,await args(await write('max-'+index),`Your parcel is sorted (${index}).`))
  assert.ok(asks.approval,JSON.stringify([rule,asks]))
  assert.equal((await view(earlier.approval)).yes,'standing')
  assert.equal(await decide(earlier.approval),'executed')
  const [lasting]=await standing(),next=await call(reply,await args(await write('ned-'+index),`Your parcel is loaded (${index}).`))
  assert.deepEqual([next.receipt?.standing_approval,!!next.review],[lasting.id,rule.do==='review'],JSON.stringify([rule,next]))
  assert.equal(await permission(),rule.do==='review'?'allowed_with_review':'allowed')
  await person('/agents/api/standing/'+lasting.id+'/take-back',{})
  earlier=asks
 }
 assert.equal(await decide(earlier.approval,'reject'),'rejected')
 await f.advanceRevision(autonomousPolicy())
 // The first article, a conversation the agent starts and a change that makes a workflow write to the customer wait for him alike.
 const native=(path,body)=>app.ok(path,{token:owner.token,body})
 const guide={title:'Returns',slug:'returns',status:'draft',
  content:'<p>Send it back within 30 days &amp; keep the slip.</p><ol><li>Print <a href="/label">the label</a>.</li><li>Drop it off.</li></ol><!-- ask Kim -->'},{id:article}=await native(`/api/knowledge/${owner.projectId}/articles`,guide)
 const {source_revision}=(await call('happytohelp.articles.read',{id:article})).content.article,publication={id:article,source_revision,idempotency_key:randomUUID()}
 const page2=()=>app.call(`/api/knowledge/public/${owner.projectId}/articles/returns`)
 const article1=await holds(publish,publication,true)
 // He reads the draft as plain text, with its steps and links, also on the approval page. What goes out is the draft itself.
 const plain1=['Send it back within 30 days & keep the slip.',' 1. Print the label (/label).',' 2. Drop it off.','[comment: ask Kim]']
 assert.deepEqual(article1.ask.text.split(/\n+/),plain1)
 assert.match((await person('/agents/approvals/'+article1.approval)).data,/<br>&nbsp;1\. Print the label \(\/label\)\.<br>&nbsp;2\. Drop it off\./)
 assert.ok(article1.ask.lines.some(line=>/written in HTML.*visitors see the HTML tags/.test(line)),JSON.stringify(article1.ask))
 assert.equal((await page2()).status,404)
 await runs(publish,publication,article1,true)
 assert.equal((await page2()).data.content,guide.content)
 // Under that yes the help of a product for invoices goes out by itself.
 const drafted=async(slug,content)=>{
  const {id}=await native(`/api/knowledge/${owner.projectId}/articles`,{title:'Help',slug,content,status:'draft'})
  return {id,source_revision:(await call('happytohelp.articles.read',{id})).content.article.source_revision}
 }
 const publishes=async(slug,content,money='none')=>call(publish,{...await drafted(slug,content),money,idempotency_key:randomUUID()})
 for(const [slug,content] of [['cancel','You can cancel under Settings. Then open the invoice and send it again.'],['bills','A credit note reverses a bill you have sent. Enter the discount on the invoice line.'],
  ['refund-customer','If your customer sends goods back, open the payment and choose Refund.'],['rechnung','Öffnen Sie die Rechnung und wählen Sie Stornieren. Die Gutschrift finden Sie unter Belege.']]){
  const free=await publishes(slug,content)
  assert.equal(free.content?.article.status,'published',JSON.stringify([slug,free]))
 }
 // A sentence that looks as if it states something about money makes the tool ask once. The manager's second answer decides, for this
 // article and these words, and both answers stand in the log.
 for(const [slug,sentence,step='Open the invoice under Settings.'] of [['refunds','If you cancel within 14 days, we refund the whole amount'],['raise','Our prices rise in March'],
  ['payout','Payouts reach your bank account within two days'],['erstattung','Wir erstatten den Rest Ihres Abos','Öffnen Sie die Rechnung.']]){
  const draft=await drafted(slug,step+'\n\n'+sentence+'.'),first={...draft,...(slug==='raise'?{}:{money:'none'}),idempotency_key:randomUUID()}
  for(let i=0;i<2;i++){
   const {error}=await call(publish,first)
   assert.deepEqual([error.code,error.sentence],['money_look_again',sentence],JSON.stringify([slug,error]))
  }
  assert.equal((await app.call(`/api/knowledge/public/${owner.projectId}/articles/${slug}`)).status,404)
  const again={...draft,money:slug==='payout'?'decides':'none',idempotency_key:randomUUID()},second=await call(publish,again)
  if(slug==='payout'){
   assert.ok((await view(second.approval)).summary.items.some(item=>/look at the money once more\. First it said that it decides nothing/.test(item)))
   assert.equal(await decide(second.approval,'reject'),'rejected')
  }else assert.equal(second.content?.article.status,'published',JSON.stringify([slug,second]))
  assert.deepEqual((await moneyLog()).filter(row=>row.target_id===draft.id).map(({action,said,first,tool})=>[action,said,first,tool]),
   [['agent.money_asked',slug==='raise'?'nothing':'none',undefined,publish],...slug==='payout'?[]:[['agent.money_said','none',slug==='raise'?'nothing':'none',publish]]])
 }
 // What the manager says decides about money waits, and so does a sum that no published article names, whatever it says.
 for(const [slug,sentence,money] of [['wallet','Your wallet stays shut for the first month','decides'],['price','The Team plan costs €29 a month','none']]){
  const held=await publishes(slug,'Open the invoice under Settings.\n\n'+sentence+'.',money)
  assert.ok(held.words?.covers.includes(money==='none'?`in the sentence “${sentence}”`:'your manager says that it gives'),JSON.stringify([slug,held]))
  // It also says how the owner lets such articles go: to him on the request, to the manager with the rule itself.
  assert.match(held.words.how_to_allow_articles,/settings\/policy.*"class":"money","do":"autonomous","counterparty":"public"/)
  const shown=await view(held.approval)
  assert.equal(shown.yes,'once')
  assert.ok(shown.summary.items.some(item=>/lasting yes to articles.*Business policy.*settings\/policy/.test(item)),JSON.stringify(shown.summary))
  assert.equal(await decide(held.approval,'reject'),'rejected')
 }
 // A page whose tags hide words from a reader is asked and shown as it is stored.
 const secret='<p>Open the invoice.</p><script>We refund 500 EUR',hides=await publishes('hidden',secret)
 assert.ok(hides.approval,JSON.stringify(hides))
 assert.equal((await view(hides.approval)).summary.items.at(-1),secret)
 assert.equal(await decide(hides.approval,'reject'),'rejected')
 const letter={people:['bob@example.test'],subject:'Friday class',content:'The class moves to Friday.',idempotency_key:randomUUID()},started=await holds(start,letter,false)
 assert.ok(started.ask.text.includes(letter.content));assert.deepEqual(started.ask.to,['bob@example.test'])
 assert.equal(await mailed(letter.content),0)
 await runs(start,letter,started,false)
 assert.equal(await mailed(letter.content),1)
 const rules=`/api/dashboard/projects/${owner.projectId}/workflow-rules`,notice='We look at it first.'
 const {rule}=await native(rules,{name:'Urgent',kind:'event',event_kind:'changed',conditions:{all:[{field:'priority',op:'eq',value:'high'}]},actions:[{type:'notify',kind:'customer_update',message:notice}]})
 await native(`${rules}/${rule.id}/publish`,{})
 const change={id:fay,version:(await call(read,{id:fay})).content.ticket.ticket_version,priority:'high',idempotency_key:randomUUID()},noticed=await holds(update,change,true)
 assert.ok(noticed.ask.lines.some(line=>line.includes(notice)),JSON.stringify(noticed.ask))
 assert.equal(await mailed(notice),0)
 await runs(update,change,noticed,true)
 assert.equal(await mailed(notice),1)
 for(const row of await standing())await person('/agents/api/standing/'+row.id+'/take-back',{})

 // His own rule that names customer sends and lets them go is his yes: a first ask already waiting still sends on his
 // yes, for those words only.
 const own=rule=>{const policy=autonomousPolicy();policy.rules.push({id:'own-rule',class:'external',...rule});return f.advanceRevision(policy)}
 const hal=await write('hal'),pending=await call(reply,await args(hal,'Your parcel is due on Tuesday.'))
 assert.ok(pending.approval,'the open policy alone still asks')
 await own({do:'autonomous'})
 assert.equal((await view(pending.approval)).yes,'once')
 assert.equal(await decide(pending.approval),'executed')
 assert.equal(await mailed('due on Tuesday'),1)
 assert.equal(await permission(),'allowed')

 // A policy that decides replies itself, by name, limit or review, cannot let a marked one pass.
 for(const [index,rule] of [{do:'autonomous'},{do:'autonomous',max_per_day:20,seed:'happytohelp'},{do:'review'}].entries()){
  await own(rule)
  if(index)await shows(kay.request,'pending')
  const id=await write('gus-'+index),free=await call(reply,await args(id,`Your parcel is packed (${index}).`))
  assert.ok(free.content?.message.id,JSON.stringify(free))
  const words=`We refund 38 pounds today (${index}).`,asked=await call(reply,await args(id,words,reason))
  assert.ok(asked.approval,JSON.stringify(asked))
  await shows(asked.request,'pending')
  assert.equal(await mailed(words),0)
  assert.equal(await decide(asked.approval),'executed')
  assert.equal(await mailed(words),1)
  assert.deepEqual(await standing(),[])
 }
 // Neither can a rule for customer messages let a message go that the manager starts and says gives money.
 await own({do:'autonomous',max_per_day:20,seed:'happytohelp'})
 const opening={people:['gus-0@example.test'],subject:'Your order',money:'none',idempotency_key:randomUUID()}
 assert.ok((await call(start,{...opening,content:'Your parcel left today.'})).content?.started.length)
 const voucher={...opening,content:'You get a voucher from us.'}
 assert.equal((await call(start,{...voucher,idempotency_key:randomUUID()})).error.sentence,voucher.content)
 const credit=await call(start,{...voucher,money:'decides',idempotency_key:randomUUID()})
 assert.match(credit.words.covers,/holds this message/)
 assert.ok((await shows(credit.request,'pending')).text.includes('You get a voucher from us.'))
 assert.equal(await decide(credit.approval),'executed')
 await shows(credit.request,'executed')
 assert.equal(await mailed('You get a voucher'),1)
 // Only his own rule about money lets a small sum go, and a sum split over replies is one sum.
 const small=autonomousPolicy();small.rules.push({id:'own-rule',class:'external',do:'autonomous'},{id:'small-money',class:'money',do:'autonomous',max:{amount:20,currency:'GBP'}})
 await f.advanceRevision(small)
 const oda=await write('oda'),part=await call(reply,await args(oda,'We refund £12 today.'))
 assert.ok(part.content?.message.id,JSON.stringify(part))
 assert.deepEqual((await moneyLog()).filter(row=>row.target_id===oda).map(({said,rule,approved})=>[said,rule,approved]),[['none','small-money',false]])
 for(const words of ['We refund another £12 today.','We refund £5 and next month is free.','We cannot refund £5.','We refund 5 euros today.'])
  assert.ok((await call(reply,await args(oda,words))).approval,words)
 assert.ok((await call(reply,await args(oda,'You get 10% off your next order.','','decides'))).approval)
 // A sum that the customer wrote is only repeated, so the manager's second answer lets it go, unless the sentence gives it.
 const ian=await write('ian')
 await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},
  body:{from:'ian@example.test',to:inbound,messageId:`<${randomUUID()}@example.test>`,subject:'Re: Order',text:'My order shows £48.50. What is in it?',conversationId:ian}})
 const listed=await args(ian,'Your order of £48.50 holds two books.')
 assert.match((await call(reply,listed)).error.reason,/names 48\.5 GBP/)
 assert.ok((await call(reply,{...listed,idempotency_key:randomUUID()})).content?.message.id)
 assert.match((await call(reply,await args(ian,'We refund the £48.50.'))).words.covers,/names 48\.5 GBP/)
 // A rule with a limit frees no article about money, for a price is no single sum. His rule for the public does, and frees no reply.
 const prices=rule=>{const policy=autonomousPolicy();policy.rules.push({id:'article-prices',class:'money',do:'autonomous',counterparty:'public',...rule});return f.advanceRevision(policy)}
 await prices({max:{amount:1000,currency:'EUR'}})
 const dear=await publishes('team-price','The Team plan costs €29 a month.')
 assert.match(dear.words.covers,/holds this article/)
 await prices({})
 const priced=await publishes('solo-price','The Solo plan costs €12 a month.')
 assert.equal((await view(priced.approval)).yes,'standing','the rule is no yes to articles as such')
 assert.equal(await decide(priced.approval),'executed')
 const freed=await publishes('duo-price','The Duo plan costs €17 a month.')
 assert.equal(freed.content?.article.status,'published',JSON.stringify(freed))
 assert.match((await call(reply,await args(oda,'We refund €12 today.','','decides'))).words.covers,/holds this reply/)
 for(const row of await standing())await person('/agents/api/standing/'+row.id+'/take-back',{})
 // A currency without a sum is no money while the reply only says where to press. Beside a number, or given to the customer, it is.
 await own({do:'autonomous'})
 const press=await call(reply,await args(oda,'Yes, a client in Canada can be billed in Canadian dollars. Press the currency and pick CAD.'))
 assert.ok(press.content?.message.id,JSON.stringify(press))
 assert.match((await call(reply,await args(oda,'That is thirty dollars.'))).words.covers,/because it names a sum in words/)
 assert.match((await call(reply,await args(oda,'We will send you the dollars tomorrow.'))).error.reason,/because it names a currency, and you said none/)
 // A company can have every mention of money held, whatever its manager says. That is off until a rule of its policy says so for these
 // replies: a rule for money as a whole is about payments, and one for the public is about articles.
 const mentions=async()=>(await call(integrations)).content.replies.mentions_of_money,pressRefund='Open the payment and press Refund.'
 assert.match(await mentions(),/holds nothing by itself.*settings\/policy.*"id":"money-words","class":"money","do":"approval","seed":"happytohelp"/)
 const every=rule=>{const policy=autonomousPolicy();policy.rules.push({id:'own-rule',class:'external',do:'autonomous'},{id:'money-words',class:'money',do:'approval',approver:['role:owner'],wait:'P30D',...rule});return f.advanceRevision(policy)}
 for(const [rule,replies,article] of [[{seed:'happytohelp'},true,true],[{counterparty:'known'},true,false],[{counterparty:'public'},false,true],[{agent:'somebody-else',seed:'happytohelp'},false,false]]){
  await every(rule)
  const said=await call(reply,await args(oda,pressRefund+' '+JSON.stringify(rule))),paged=await publishes('press-'+randomUUID().slice(0,8),pressRefund)
  assert.equal(/policy rule money-words holds every mention of money/.test(said.words?.covers),replies,JSON.stringify([rule,said]))
  assert.equal(/policy rule money-words holds every mention of money/.test(paged.words?.covers),article,JSON.stringify([rule,paged]))
  assert.equal(/^The company's policy rule money-words holds each reply/.test(await mentions()),replies)
  assert.ok((await call(reply,await args(oda,`Your parcel left today (${JSON.stringify(rule)}).`))).content?.message.id,'words without money go')
 }
 // His policy may ask him each time. One that blocks replies ends the request.
 await own({do:'approval',approver:['role:owner'],wait:'P1D'})
 const each=await call(reply,await args(await write('ivy'),'We refund 39 pounds today.',reason))
 await shows(each.request,'pending')
 // A reply without the mark waits under that rule alone: one yes sends it, and the next one asks again.
 const kim=await write('kim'),ruled=await args(kim,'Your parcel is in Perth.'),asked=await holds(reply,ruled)
 assert.ok(asked.request.arguments.rule==='own-rule'&&asked.ask.text.includes(ruled.content))
 for(const other of [{business:'other'},{owner:'other'},{manager:'other'},{approval:randomUUID()},{decision:randomUUID()}]){
  const {status,data}=await today(asked.request.arguments,other);assert.deepEqual([status,data],[404,{code:'native_approval_unavailable'}])
 }
 for(const other of [{sub:'other'},{aud:'https://other.example'},{exp:seconds()-1}])assert.equal((await today(asked.request.arguments,other)).status,401)
 // Stop only holds it back. Without a Business nothing is read.
 await f.setPaused(true)
 for(const item of [each,asked])assert.equal((await today(item.request.arguments)).status,404)
 await f.setPaused(false)
 await shows(each.request,'pending')
 await shows(asked.request,'pending')
 assert.equal(await mailed(ruled.content),0)
 await runs(reply,ruled,asked)
 assert.equal(await mailed(ruled.content),1)
 const next=await holds(reply,await args(kim,'It arrives on Monday.'))
 assert.equal(await decide(next.approval,'reject'),'rejected')
 await shows(next.request,'rejected')
 const moved=await holds(reply,await args(kim,'It arrives on Tuesday.'))
 await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},
  body:{from:'kim@example.test',to:inbound,messageId:`<${randomUUID()}@example.test>`,subject:'Re: Order',text:'Any news?',conversationId:kim}})
 await shows(moved.request,'ended')
 // His rule for small sums frees no reply from a yes that something else asks for: such a request reaches Today too.
 const smallSums=[{id:'small-money',class:'money',do:'autonomous',max:{amount:20,currency:'GBP'}}],base=autonomousPolicy()
 await f.advanceRevision({...base,rules:[...base.rules,...smallSums]})
 const weighed=await holds(reply,await args(await write('lou'),'We refund £3 today.'),true)
 assert.equal(await decide(weighed.approval,'reject'),'rejected')
 await f.advanceRevision({...base,rules:[...base.rules,...smallSums,{id:'own-rule',class:'external',do:'approval',approver:['role:owner'],wait:'P1D'}]})
 const sum=await args(await write('max'),'We refund £4 today.'),summed=await holds(reply,sum)
 await runs(reply,sum,summed)
 assert.equal(await mailed(sum.content),1)
 // A read that a rule holds shows what it asks for.
 await own({class:'standard',do:'approval',approver:['role:owner'],wait:'P1D'})
 const looked=await holds(read,{id:kim})
 assert.ok(looked.ask.lines.some(line=>line.includes(kim)),JSON.stringify(looked.ask))
 assert.match(looked.words.after_approval,/requestState/)
 assert.equal((await runs(read,{id:kim},looked)).ticket.id,kim)
 const uri=`happytohelp://projects/${owner.projectId}/conversations/${kim}`
 const resource=async requestState=>(await app.call('/mcp',{token:await f.boundBearer([read],f.context.consent),
  headers:{'Mcp-Method':'resources/read','Mcp-Name':uri,'MCP-Protocol-Version':'2026-07-28',Accept:'application/json, text/event-stream'},
  body:{jsonrpc:'2.0',id:randomUUID(),method:'resources/read',params:{uri,...(requestState&&{requestState}),_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28'}}}})).data
 const {data:shut}=(await resource()).error
 assert.equal(shut.code,'approval_required',JSON.stringify(shut))
 assert.match(shut.tell_owner,/on his Today, once/)
 assert.deepEqual((await resource(shut.requestState)).error.data.business_request,shut.business_request)
 assert.deepEqual((await shows(shut.business_request,'pending')).lines,[uri])
 assert.equal(await decide(shut.approval.id),'executed')
 assert.ok((await resource(shut.requestState)).result.contents)
 await own({do:'approval',approver:['role:editor'],wait:'P1D'})
 const others=await call(reply,await args(await write('jon'),'We refund 40 pounds today.',reason))
 assert.ok(others.approval)
 assert.equal(others.request,undefined,'somebody else has to answer too')
 assert.match(others.words.tell_owner,/need of kind company_review/)
 const unasked=await call(reply,await args(await write('lea'),'Your parcel is in Hobart.'))
 assert.ok(unasked.approval)
 assert.equal(unasked.request,undefined,'an editor answers this one')
 assert.match(unasked.words.tell_owner,/need of kind company_review/)
 await own({do:'blocked'})
 await shows(kay.request,'ended')
 await f.detach()
 assert.equal((await today(each.request.arguments)).status,404)
}

/** A yes to one kind of reply sends that kind alone, also where the owner's policy asks him each time. */
export async function oneKindJourney(t){
 const {f,app,owner,call,person,view,answer,decide,mailed,write,args,shows}=await shop(t),kind='Where is my parcel',ask={kind,ask_for_kind:true}
 let customers=0
 const send=async(content,more={kind})=>call(reply,{...await args(await write('kind-'+ ++customers),content),...more})
 const asks=async(content,more)=>{const held=await send(content,more);assert.ok(held.approval,JSON.stringify(held));assert.equal(await mailed(content),0);return held}
 const goes=async(content,more)=>{const sent=await send(content,more);assert.ok(sent.content?.message?.id,JSON.stringify(sent));assert.equal(await mailed(content),1);return sent}
 const known=async(name=kind)=>(await call(integrations)).content.replies.kinds.find(row=>row.kind===name)
 const standing=async()=>(await person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at),back=id=>person('/agents/api/standing/'+id+'/take-back',{})
 // Two sent by his yes and one declined make the record. The first of them asks for every ordinary reply, and he sends only that one.
 for(const [index,verb] of ['approve','approve','reject'].entries()){
  const held=await asks(`Your parcel is on its way (${index}).`)
  assert.equal((await view(held.approval)).yes,'standing')
  assert.equal((await answer(held.approval,{},verb)).data.approval.state,verb==='approve'?'executed':'rejected')
  for(const row of await standing())await back(row.id)
 }
 assert.deepEqual(await known(),{kind,yes_to_kind:'not_asked',sent_as_written:2,changed:0,thrown_away:1,sent_without_asking:0})
 const only=await asks('Your parcel is in Leeds.',ask),page=(await person('/agents/approvals/'+only.approval)).data
 assert.match(only.words.covers,/later answers of the kind “Where is my parcel”/)
 await shows(only.request,'pending',true)
 const [counted]=(await app.db.prepare('SELECT count(*) FILTER(WHERE message_id IS NOT NULL AND approved=1) sent,count(*) FILTER(WHERE declined=1) declined FROM answer_kind_marks').all()).results
 assert.deepEqual([counted.sent,counted.declined],[2,1])
 for(const text of ['2 sent as written, 0 changed before sending, 1 declined or not used','value="once"','Send only this one','What still asks you'])assert.ok(page.includes(text),text)
 assert.equal((await answer(only.approval,{yes:'once'})).data.approval.state,'executed')
 assert.deepEqual([await mailed('Your parcel is in Leeds.'),(await standing()).length,(await known()).yes_to_kind],[1,0,'only_that_one'])

 // The kind stands: it goes by itself, and everything else asks as before.
 const {approval}=await asks('Your parcel is in York.',ask)
 assert.equal(await decide(approval),'executed')
 const [yes]=await standing(),free=await goes('Your parcel is in Hull.')
 assert.deepEqual([yes.kind,yes.in_force,free.receipt.standing_approval,(await known()).yes_to_kind,(await known()).until],[kind,true,yes.id,'stands',yes.until])
 await asks('We open at nine.',{kind:'Opening hours'})
 await asks('We are looking into it.',{})
 await asks('We refund 34 pounds today.')
 await asks('Your parcel is in Bath.',{kind,ask_owner:'Is that so?'})
 // Words written before the customer wrote again are not sent.
 const id=await write('later'),old=await args(id,'Your parcel is in Kent.')
 await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},
  body:{from:'later@example.test',to:inbound,messageId:`<${randomUUID()}@example.test>`,subject:'Re: Order',text:'It is here, but broken.',conversationId:id}})
 assert.equal((await call(reply,{...old,kind})).error.code,'revision_conflict')
 assert.equal(await mailed('Your parcel is in Kent.'),0)
 // The owner finds it under Agents with what went out, and on the ticket itself.
 assert.match((await person('/agents')).data,/Replies here: “Where is my parcel”<\/a>.*data-kind-sent="1"/s)
 assert.ok((await person('/agents/standing/'+yes.id)).data.includes('1 answer went out under it.'))
 const ticket=await app.first('SELECT conversation_id id FROM messages WHERE id=?',free.content.message.id),{data:{messages}}=await app.ok(`/api/dashboard/projects/${owner.projectId}/conversations/${ticket.id}/buckets/${ticket.id}`,{token:owner.token})
 assert.deepEqual([messages.at(-1).prepared_by.kind,messages.at(-1).prepared_by.without_asking],[kind,true])
 // After its last day it asks again. So it does as soon as he takes it back.
 await app.db.prepare("UPDATE agent_door_approvals SET approvals=json_set(approvals,'$[0].until','2026-01-31') WHERE id=?").bind(approval).run()
 assert.equal((await known()).yes_to_kind,'ended')
 assert.equal(await decide((await asks('Your parcel is in Ripon.',ask)).approval),'executed')
 await goes('Your parcel is in Selby.')
 await back((await standing())[0].id)
 assert.equal((await known()).yes_to_kind,'taken_back')
 await asks('Your parcel is in Whitby.')

 // Under a policy that asks each time he can say yes to the kind too. A limit, a review, a block and a Stop hold it.
 const own=rule=>{const policy=autonomousPolicy();policy.rules.push({id:'own-rule',class:'external',...rule});return f.advanceRevision(policy)},each={do:'approval',approver:['role:owner'],wait:'P1D'}
 await own(each)
 const ruled=await asks('Your parcel is in Derby.',ask)
 assert.equal((await view(ruled.approval)).yes,'standing')
 assert.equal(await decide(ruled.approval),'executed')
 await goes('Your parcel is in Stoke.')
 assert.equal((await standing())[0].in_force,true)
 await asks('We open at ten.',{kind:'Opening hours'})
 const editor=await own({...each,approver:['role:editor']}).then(()=>asks('Your parcel is in Crewe.',ask))
 assert.match(editor.words.kind_not_asked,/asks somebody besides the owner/)
 await own({do:'approval',approver:['role:owner'],wait:'P1D',max_per_day:1000,seed:'happytohelp'})
 assert.equal((await standing())[0].in_force,false)
 await asks('Your parcel is in Chester.')
 await own({do:'review'})
 assert.ok((await goes('Your parcel is in Lincoln.')).review)
 await own({do:'blocked'})
 assert.equal((await send('Your parcel is in Truro.')).error.code,'policy_blocked')
 await own(each)
 await f.setPaused(true)
 assert.equal((await call(reply,{...old,kind,idempotency_key:randomUUID()})).error.code,'agents_paused')
 await f.setPaused(false)
 await goes('Your parcel is in Dover.')
}

/** The owner's answer to a marked reply is kept while the ticket goes on. */
export async function keptAnswerJourney(t){
 const {app,owner,context,call,person,view,decide,mailed,write,args,today,shows}=await shop(t),reason='Refunds 12 pounds after the return window.'
 const again=(id,name,text)=>app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},
  body:{from:name+'@example.test',to:inbound,messageId:`<${randomUUID()}@example.test>`,subject:'Re: Order',text,conversationId:id}})
 const open=async name=>{
  const id=await write(name),marked=await args(id,`We refund 12 pounds to ${name}.`,reason),{approval,request}=await call(reply,marked)
  assert.ok(approval)
  return {id,marked,approval,request}
 }
 const yes=(id,{revision,summary_sha256,yes,ticket_since,returned},headers={})=>app.call(`/agents/api/approvals/${id}/approve${ticket_since?'?seen='+encodeURIComponent(ticket_since.seen):''}`,
  {body:{revision,summary_sha256,yes,again_from:returned?.again_from},headers:{Origin:app.origin,Cookie:'h2h_session='+owner.token,...headers}})
 const asked=async id=>(await call(read,{id})).content.ticket.asked_owner
 const requests=async id=>(await app.first("SELECT count(*) n FROM agent_door_approvals WHERE json_extract(saved,'$.args.id')=?",id)).n
 const fresh=value=>({...value,idempotency_key:randomUUID()})
 const queue=async()=>(await call(list,{needs_reply:true})).content
 const unacted=async()=>((await queue()).owner_answers?.tickets??[]).map(item=>[item.id,item.answer]).sort()
 // An ordinary reply counts only for the ticket it was written to. His page shows what the customer wrote since, and why nothing went.
 const zoe=await write('zoe'),lasting=await call(reply,await args(zoe,'Your parcel left today.'))
 const yan=await write('yan'),plain=await call(reply,await args(yan,'You can use it until the end of the month.'))
 await again(yan,'yan','And how long do you keep my <i>data</i>?')
 const moot=(await person('/agents/approvals/'+plain.approval)).data
 for(const text of ['data-before-answer','And how long do you keep my &lt;i&gt;data&lt;/i&gt;?'])assert.ok(moot.includes(text),text)
 assert.ok(!moot.includes('?seen='))
 assert.equal(await decide(plain.approval),'refused')
 assert.match((await view(plain.approval)).not_sent,/something new had arrived/)
 assert.equal(await decide(lasting.approval),'executed')

 // A saved draft is named on the ticket until a reply deletes it. Ticket and list give the same address.
 const {ticket}=(await call(read,{id:yan})).content
 assert.deepEqual([ticket.draft_waiting,ticket.url],[undefined,(await queue()).conversations.find(item=>item.id===yan).url])
 assert.ok(ticket.url.endsWith('/conversations/'+yan))
 assert.ok((await call(draft,{id:yan,content:'We keep it for 30 days.',draft_id:null,revision:ticket.revision,last_message_id:ticket.last_message_id,idempotency_key:randomUUID()})).content)
 assert.ok((await call(read,{id:yan})).content.ticket.draft_waiting.saved_at>0)
 assert.ok((await call(reply,await args(yan,'We keep it for 30 days after that.'))).content.message.id)
 assert.equal((await call(read,{id:yan})).content.ticket.draft_waiting,undefined)

 // He is shown what was said since, a yes to an older state is not used, and two yeses send once.
 const ann=await open('ann'),before=await view(ann.approval),unmoved=(await shows(ann.request,'pending')).lines.length
 assert.ok((await call(reply,await args(ann.id,'I have asked.'))).content.message.id)
 await again(ann.id,'ann','Any news <b>today</b>?')
 assert.equal((await call(reply,ann.marked)).approval,ann.approval,'the same call still waits')
 assert.deepEqual((await call(reply,ann.marked)).request,ann.request)
 // Today keeps the same words, and says that his page shows something new.
 const moved=await shows(ann.request,'pending')
 assert.ok(moved.text.includes(ann.marked.content));assert.equal(moved.lines.length,unmoved+1)
 assert.match(moved.lines.at(-1),/Something new is on the ticket/)
 for(const other of [fresh(ann.marked),await args(ann.id,ann.marked.content,reason)])assert.equal((await call(reply,other)).error.code,'already_asked')
 const page=(await person('/agents/approvals/'+ann.approval)).data
 for(const text of ['I have asked.','Any news &lt;b&gt;today&lt;/b&gt;?','/approve?seen=','The ticket or the company policy changed'])assert.ok(page.includes(text),text)
 for(const old of [before,{...before,ticket_since:undefined}]){
  const refused=await yes(ann.approval,old)
  assert.deepEqual([refused.status,refused.data.code,refused.data.approval.state],[409,'approval_effect_changed','pending'])
  assert.deepEqual(refused.data.approval.ticket_since.messages.map(message=>[message.from,message.text]),[['Your manager','I have asked.'],['Customer','Any news <b>today</b>?']])
 }
 assert.equal(await mailed(ann.marked.content),0)
 await shows(ann.request,'pending')
 const now=await view(ann.approval)
 assert.ok(now.returned,'the request says that his yes did nothing')
 await Promise.all([yes(ann.approval,now),yes(ann.approval,now)])
 assert.equal((await view(ann.approval)).state,'executed')
 await shows(ann.request,'executed')
 assert.equal(await mailed(ann.marked.content),1)
 const done=await call(reply,ann.marked)
 assert.equal((await call(reply,fresh(ann.marked))).content.message.id,done.content.message.id)
 assert.equal(await mailed(ann.marked.content),1)
 const [sent]=await asked(ann.id)
 assert.deepEqual([sent.answer,sent.words,sent.reason],['yes_sent',ann.marked.content,reason])
 assert.match(sent.next,/reply was sent.*customer wrote after you asked/)
 // Its mail can still wait for the provider, or end without leaving. Then the agent is not told that it was sent.
 const mail=(state,error)=>app.db.prepare('UPDATE email_deliveries SET state=?,error=? WHERE id=?').bind(state,error,`message:${done.content.message.id}:notification`).run()
 await mail('sending','The mail provider refused this email for now; it will be sent again automatically')
 assert.match((await asked(ann.id))[0].next,/has not left yet.*Do not send it again/)
 await mail('failed','The mail provider refused this email for 23 hours; it is not sent again')
 const [refused]=await asked(ann.id)
 assert.equal(refused.answer,'yes_not_sent')
 assert.match(refused.next,/its mail did not leave.*only if they still need it/)
 await mail('sent',null)

 // Words that show no money go out unread only when the manager has said that they do nothing about it.
 const pat=await write('pat')
 await again(pat,'pat','Can I get my money back?')
 const {money:_said,...unclear}=await args(pat,'It will be with you on Monday.'),{error:unsaid}=await call(reply,unclear)
 assert.deepEqual([unsaid.code,unsaid.arguments[0].argument],['invalid_arguments','money'])
 assert.ok((await call(reply,{...unclear,money:'decides',idempotency_key:randomUUID()})).approval)
 const agreed=await call(reply,await args(pat,'Yes, that is done.'))
 assert.match(agreed.error.reason,/“Yes, that is done\.”.*it answers a customer who asked for money/)
 assert.ok((await call(reply,await args(pat,'Which order is it?'))).content.message.id)
 assert.match((await call(reply,await args(pat,'We refund it today.','','decides'))).words.covers,/holds this reply/)

 // His no takes no searching: the queue names the ticket, also after 'I have asked' took it out of the rows. A yes that was
 // sent is not named. It is found on the ticket and by the same call too, also after the customer wrote again.
 const bob=await open('bob')
 assert.ok((await call(reply,await args(bob.id,'I have asked.'))).content.message.id)
 assert.deepEqual(await unacted(),[])
 assert.equal(await decide(bob.approval,'reject'),'rejected')
 assert.ok(!(await queue()).conversations.some(item=>item.id===bob.id))
 assert.deepEqual(await unacted(),[[bob.id,'no']])
 await again(bob.id,'bob','Any news?')
 for(const other of [bob.marked,fresh(bob.marked),await args(bob.id,bob.marked.content,'For another reason.')]){
  const {error}=await call(reply,other)
  assert.deepEqual([error.code,error.answer],['approval_rejected','no'])
  assert.match(error.next,/do not ask the same again/)
 }
 assert.equal((await asked(bob.id))[0].answer,'no')
 assert.equal(await requests(bob.id),1)
 assert.ok((await call(reply,await args(bob.id,'Sorry, we have looked at this again and cannot do more.'))).content.message.id)
 assert.deepEqual(await unacted(),[])

 // A yes that can no longer send the words is kept: the manager reads it and asks nothing twice.
 const people=async(id,change)=>app.db.prepare(`UPDATE contacts SET ${change} WHERE id=(SELECT contact_id FROM conversations WHERE id=?)`).bind(id).run()
 const stops={
  closed:async id=>{await app.db.prepare("UPDATE conversations SET status_category='closed' WHERE id=?").bind(id).run()},
  reader:id=>people(id,"email='other@example.test'"),
  unwanted:async id=>{
   await again(id,'unwanted','I use another tool now. Please do not write to me again.')
   const {ticket}=(await call(read,{id})).content
   assert.ok((await call(leave,{id:ticket.contact_id,do_not_write:true,message_id:ticket.last_message_id,idempotency_key:randomUUID()})).content)
   // His page says so before he answers, and what his yes would do.
   const {first,note}=(await view((await asked(id))[0].approval_id)).ticket_since
   assert.match(first,/no more mail/)
   assert.match(note,/sends nothing.*not to write/)
  },
  meanwhile:async()=>{},
 }
 const kept={}
 for(const [name,stop] of Object.entries(stops)){
  const item=kept[name]=await open(name)
  await stop(item.id)
  // Before he answers: words that a yes can no longer send have left his Today, and the manager may ask afresh.
  await shows(item.request,name==='meanwhile'?'pending':'ended')
  assert.equal((await asked(item.id))[0].answer,name==='meanwhile'?'waiting':'no_answer')
  const race=name==='meanwhile'?{'x-test-statement':'INSERT INTO messages','x-test-before-statement':`UPDATE conversations SET revision=revision+1 WHERE id='${item.id}'`}:{}
  const {data}=await yes(item.approval,await view(item.approval),race)
  assert.equal(data.approval.state,'refused',name)
  await shows(item.request,'refused')
  assert.match(data.approval.yes_kept,/^Your yes is kept/)
  assert.ok((await person('/agents/approvals/'+item.approval)).data.includes('data-yes-kept'))
  assert.equal(await mailed(item.marked.content),0,name)
  const [said]=await asked(item.id)
  assert.equal(said.answer,'yes_not_sent')
  assert.match(said.next,name==='unwanted'?/no more mail.*Do not write to them/:/He said yes.*[Dd]o not ask him the same again/)
  assert.equal((await call(reply,item.marked)).error.code,'owner_said_yes')
  assert.equal((await call(reply,fresh(item.marked))).error.code,'owner_said_yes')
  assert.equal(await requests(item.id),1)
 }
 // Each is named until it is dealt with: by a reply, by the follow-up of a closed ticket, or by solving it. A customer who
 // wants no more mail needs nothing until they write again. Answering that is still allowed.
 const {unwanted,...needed}=kept,names=items=>items.map(item=>[item.id,'yes_not_sent']).sort()
 assert.deepEqual(await unacted(),names(Object.values(needed)))
 await again(unwanted.id,'unwanted','When does my plan end?')
 assert.deepEqual(await unacted(),names(Object.values(kept)))
 assert.ok((await call(reply,await args(unwanted.id,'It ends on Friday.'))).content.message.id)
 const followUp=await call(reply,{...await args(kept.closed.id,'Sorry for the wait, we will write again tomorrow.'),follow_up:true})
 assert.ok(followUp.content?.message.id,JSON.stringify(followUp))
 assert.ok((await call(reply,await args(kept.meanwhile.id,'Sorry for the wait.'))).content.message.id)
 await app.db.prepare("UPDATE conversations SET status_category='solved',resolved_at=? WHERE id=?").bind(Date.now()+1000,kept.reader.id).run()
 assert.deepEqual(await unacted(),[])

 // Solved before he answered: it is named once he has, and solving it again takes it off.
 const solve=async id=>assert.ok((await call(setStatus,{id,version:(await call(read,{id})).content.ticket.ticket_version,status_id:'solved',idempotency_key:randomUUID()})).content)
 const sam=await open('sam')
 await solve(sam.id)
 assert.equal(await decide(sam.approval,'reject'),'rejected')
 assert.deepEqual(await unacted(),[[sam.id,'no']])
 await solve(sam.id)
 assert.deepEqual(await unacted(),[])

 // The manager takes back its own question while it waits, never another agent's and never one he has answered.
 const wes=await open('wes'),back=(id,approval_id,idempotency_key=randomUUID())=>call(withdraw,{id,approval_id,idempotency_key})
 const mine=context.agentId
 context.agentId=randomUUID()
 assert.equal((await back(wes.id,wes.approval)).error.code,'not_found')
 context.agentId=mine
 assert.equal((await back(yan,wes.approval)).error.code,'not_found')
 assert.equal((await back(sam.id,sam.approval)).error.code,'already_answered')
 const stale=await view(wes.approval),key=randomUUID(),taken=await back(wes.id,wes.approval,key)
 assert.equal(taken.content.withdrawn.approval_id,wes.approval)
 assert.deepEqual((await back(wes.id,wes.approval,key)).content,taken.content)
 await shows(wes.request,'withdrawn')
 assert.equal((await yes(wes.approval,stale)).status,409)
 assert.equal(await mailed(wes.marked.content),0)
 assert.equal((await asked(wes.id))[0].answer,'withdrawn')
 assert.equal((await call(reply,wes.marked)).error.code,'withdrawn_by_agent')
 assert.deepEqual(await unacted(),[])
 assert.ok((await call(reply,fresh(wes.marked))).approval,'the same words may be asked again')

 // A customer whose data is erased: nothing of the request can be read.
 const una=await open('una')
 await shows(una.request,'pending')
 await app.ok(`/api/management/projects/${owner.projectId}/contacts/${(await app.first('SELECT contact_id FROM conversations WHERE id=?',una.id)).contact_id}/erase`,{token:owner.token,body:{}})
 const {status,data}=await today(una.request.arguments)
 assert.deepEqual([status,data],[404,{code:'native_approval_unavailable'}])
 await answeredCopies(t)
}

/** One approved reply, one transcript turn, but each recipient gets a separate provider decision. */
async function answeredCopies(t){
 const attempts=[],accepted=[],responses=new Map()
 const {app,owner,write,call,args,decide,answer,view,shows,f,context}=await shop(t,undefined,{mailFixture:async request=>{
  const {to:[to]}=await request.json()
  attempts.push(to)
  if(responses.get(to)==='failed')return Response.json({message:'Refused'},{status:422})
  if(responses.get(to)==='pending')return new Response(null,{status:429})
  accepted.push(to)
  return responses.get(to)==='unknown'?lostResponse():Response.json({id:randomUUID()})
 }})
 const dashboard='/api/dashboard/projects/'+owner.projectId
 const readOnly=async id=>{
  const {ticket,messages}=(await call(read,{id},undefined,await f.boundBearer([read],context.consent))).content
  assert.equal(ticket.requester,undefined)
  const [item]=ticket.asked_owner
  assert.doesNotMatch(JSON.stringify(item),/@example\.test|notification:|provider_id/)
  return {item,messages,requester:ticket.requester_id,scheduled:ticket.scheduled_replies?.[0]}
 }
 const cases=[
  ['one','accepted','failed','partial'],['two','failed','accepted','partial'],
  ['both','accepted','accepted','accepted'],['neither','failed','failed','failed'],
  ['lost','unknown','accepted','unknown'],['held','pending','accepted','pending'],
 ]
 const samples={}
 // The queue names each approved reply whose mail needs somebody, with the same outcome and the same next step as its ticket.
 const queued=async()=>{
  const {owner_answers}=(await call(list,{needs_reply:true})).content
  assert.doesNotMatch(JSON.stringify(owner_answers),/@example\.test|Your parcel/)
  const entries=Object.fromEntries((owner_answers?.tickets??[]).map(({id,answer,mail,next})=>[id,{answer,mail,next}])),needs={}
  for(const {id} of Object.values(samples)){
   const {item:{answer,mail,next}}=await readOnly(id)
   if(['failed','partial','unknown'].includes(mail.state))needs[id]={answer,mail,next}
  }
  assert.deepEqual(entries,needs)
  return Object.keys(needs).length
 }
 for(const [label,requester,cc,state] of cases)for(const later of [true,false]){
  const name=(later?'later-':'now-')+label,id=await write(name),from=name+'@example.test',other=name+'-cc@example.test'
  await app.ok(dashboard+'/conversations/'+id+'/participants',{token:owner.token,body:{email:other}})
  responses.set(from,requester);responses.set(other,cc)
  const value={...await args(id,'Your parcel is ready, '+name+'.','Check this exception.'),...(later?{send_at:new Date(Date.now()+3600000).toISOString()}:{})}
  const {approval,request}=await call(reply,value)
  assert.deepEqual((await view(approval)).summary.recipients,[from,other])
  await shows(request,'pending')
  const before=attempts.length,taken=accepted.length
  assert.equal(await decide(approval),'executed')
  if(later){
   const waiting=await readOnly(id)
   assert.deepEqual([waiting.item.answer,waiting.item.mail.state,waiting.messages.length,attempts.length],['yes_scheduled','scheduled',1,before])
   await app.db.prepare('UPDATE workflow_schedules SET due_at=? WHERE id=?').bind(Date.now()-1,waiting.scheduled.id).run()
   await app.scheduled()
  }
  const {item,messages,scheduled}=await readOnly(id)
  assert.deepEqual(attempts.slice(before),[from,other])
  assert.deepEqual(accepted.slice(taken),[from,other].filter(to=>['accepted','unknown'].includes(responses.get(to))))
  assert.equal(messages.length,2)
  assert.deepEqual([item.mail.state,item.mail.requester,item.mail.cc[cc]],[state,requester,1],name)
  assert.equal(item.answer,state==='accepted'?'yes_sent':state==='failed'?'yes_not_sent':later&&state==='pending'?'yes_scheduled':'yes_unknown')
  if(later)assert.equal(scheduled.state,({accepted:'sent',partial:'failed',failed:'failed',pending:'sending',unknown:'uncertain'})[state])
  assert.match(item.next,/Do not send it again/)
  if(state==='partial'||state==='unknown')assert.match(item.next,/check each copy/)
  if(item.mail.copies.accepted)assert.match(item.next,/does not confirm receipt/)
  samples[name]={id,item,value,message:messages[1].id}
 }
 const size=async()=>[attempts.length,accepted.length,(await app.first('SELECT count(*) n FROM agent_door_approvals')).n,(await app.first('SELECT count(*) n FROM messages')).n]
 const before=await size()
 assert.deepEqual(before,[24,14,12,24])
 await app.configure({})
 for(const {id,item} of Object.values(samples))assert.deepEqual((await readOnly(id)).item,item)
 assert.equal(await queued(),8)
 assert.deepEqual(await size(),before)
 // Receipt by a server and a bounce are later evidence, separate from acceptance.
 const both=samples['now-both'],primary='message:'+both.message+':notification'
 const {contact_id}=await app.first('SELECT contact_id FROM conversation_participants WHERE conversation_id=?',both.id)
 for(const [id,state] of [[primary,'delivered'],[primary+':contact:'+contact_id,'bounced']]){
  await app.db.prepare('INSERT INTO resend_reply_events(event_hash,delivery_id,state,occurred_at) VALUES(?,?,?,?)').bind(randomUUID(),id,state,Date.now()).run()
 }
 const reported=(await readOnly(both.id)).item
 assert.deepEqual([reported.mail.copies.accepted,reported.mail.requester_delivery,reported.mail.delivered_to_server,reported.mail.bounced],[2,'delivered',1,1])
 assert.match(reported.next,/receiving mail servers.*does not confirm receipt.*Do not send it again/)
 // Each key keeps its own result. A new key on the ticket as it is now, marked or not and now or later, sends nothing twice.
 const one=samples['now-one'],two=samples['now-two']
 for(const sample of [one,two,samples['later-one'],samples['later-two']]){
  const original=await call(reply,sample.value)
  assert.ok(original.content?.message||original.content?.scheduled)
  const {content}=sample.value,fresh=await args(sample.id,content)
  for(const value of [{...sample.value,idempotency_key:randomUUID()},fresh,await args(sample.id,content,'Check this exception.'),{...fresh,idempotency_key:randomUUID(),send_at:new Date(Date.now()+3600000).toISOString()}]){
   const {error,approval}=await call(reply,value)
   assert.deepEqual([error.code,error.uncertain,error.message.id,error.message.email_status.accepted_copies,approval],['reply_unconfirmed',true,sample.message,1,undefined])
   assert.match(error.next,/Do not send these words again.*Ask the owner to check each copy/)
   assert.doesNotMatch(JSON.stringify(error),/@example\.test|already went|nothing more needs/)
  }
 }
 assert.deepEqual(await size(),before)
 // Missing historical evidence never promotes the primary slot to requester or a single failure to total failure.
 await app.db.prepare("DELETE FROM notification_publications WHERE kind='message' AND work_id=?").bind(one.message).run()
 const legacy=(await readOnly(one.id)).item
 assert.deepEqual([legacy.answer,legacy.mail.requester,legacy.mail.cc,legacy.mail.copies.accepted],['yes_unknown','unknown',null,1])
 await app.db.prepare("DELETE FROM email_deliveries WHERE id>?1 AND id<?1||';'").bind('message:'+two.message+':notification').run()
 const gap=(await readOnly(two.id)).item
 assert.deepEqual([gap.answer,gap.mail.copies.unknown],['yes_unknown',1])
 assert.match(gap.next,/Do not send it again/)
 assert.equal(await queued(),8)
 const cancelled=await write('cancelled')
 const later={...await args(cancelled,'Your parcel will be ready tomorrow.','Check this exception.'),send_at:new Date(Date.now()+3600000).toISOString()}
 const {approval}=await call(reply,later)
 assert.equal(await decide(approval),'executed')
 const {scheduled}=await readOnly(cancelled)
 await app.ok(dashboard+'/workflow-schedules/'+scheduled.id,{method:'PATCH',token:owner.token,body:{action:'cancel'}})
 const stoppedSchedule=await readOnly(cancelled)
 assert.deepEqual([stoppedSchedule.item.answer,stoppedSchedule.item.mail.state,stoppedSchedule.messages.length],['yes_not_sent','cancelled',1])
 assert.match(stoppedSchedule.item.next,/cancelled/i)
 // A stored reason can itself advise another reply. The mark takes precedence.
 await app.db.prepare("UPDATE workflow_schedules SET reason='Review the requester and recipients, check prior deliveries and compose a new reply if needed.' WHERE id=?").bind(scheduled.id).run()
 assert.ok((await call(leave,{id:stoppedSchedule.requester,do_not_write:true,message_id:later.last_message_id,idempotency_key:randomUUID()})).content)
 const quietCancellation=(await readOnly(cancelled)).item
 assert.match(quietCancellation.next,/cancelled.*Do not write to them/)
 assert.doesNotMatch(quietCancellation.next,/compose a new reply/)
 await app.db.prepare('DELETE FROM workflow_schedules WHERE id=?').bind(scheduled.id).run()
 const missing=(await readOnly(cancelled)).item
 assert.deepEqual([missing.answer,missing.mail.state],['yes_unknown','unknown'])
 assert.match(missing.next,/Do not write to them/)
 const marked=samples['later-two']
 assert.ok((await call(leave,{id:(await readOnly(marked.id)).requester,do_not_write:true,message_id:marked.value.last_message_id,idempotency_key:randomUUID()})).content)
 const stopped=(await readOnly(marked.id)).item
 assert.deepEqual(stopped.mail,marked.item.mail)
 assert.match(stopped.next,/Do not write to them/)
 assert.doesNotMatch(stopped.next,/Ask the owner|write to the customer again/)
 assert.deepEqual(await size(),[before[0],before[1],before[2]+1,before[3]+1])

 // The primary copy can belong to a participant when the requester opted out.
 const quiet=await write('quiet'),participant='reader@example.test'
 await app.ok(dashboard+'/conversations/'+quiet+'/participants',{token:owner.token,body:{email:participant}})
 await app.db.prepare("UPDATE contacts SET metadata_json=json_set(coalesce(metadata_json,'{}'),'$.portal_notification_emails',0) WHERE id=(SELECT contact_id FROM conversations WHERE id=?)").bind(quiet).run()
 const held=await call(reply,await args(quiet,'Your parcel is at reception.','Check the location.'))
 assert.deepEqual((await view(held.approval)).summary.recipients,[participant])
 assert.equal(await decide(held.approval),'executed')
 const {item:{mail}}=await readOnly(quiet)
 assert.deepEqual([mail.requester,mail.cc.accepted,attempts.slice(before[0])],['excluded',1,[participant]])

 // Two requests with the same words can wait at once. After the first was accepted only for some, a yes to the second sends nothing.
 const pair=await write('pair'),mates=['pair@example.test','pair-cc@example.test'],words='Your parcel left the depot.'
 await app.ok(dashboard+'/conversations/'+pair+'/participants',{token:owner.token,body:{email:mates[1]}})
 responses.set(mates[1],'failed')
 const [second,plain]=[await call(reply,await args(pair,words,'Check the date.')),await call(reply,await args(pair,words))],start=attempts.length
 assert.equal(await decide(plain.approval),'executed')
 assert.equal((await answer(second.approval,{seen:(await view(second.approval)).ticket_since.seen})).data.approval.state,'refused')
 assert.deepEqual(attempts.slice(start),mates)
 const {item:stoppedPair,messages:said}=await readOnly(pair)
 assert.equal(said.length,2)
 assert.match(stoppedPair.next,/were not sent.*Do not send these words again.*Ask the owner to check each copy/)
 // The customer writes again: the same words are a new answer.
 await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},
  body:{from:mates[0],to:inbound,messageId:`<${randomUUID()}@example.test>`,subject:'Re: Order of pair',text:'Has it left?',conversationId:pair}})
 assert.ok((await call(reply,await args(pair,words))).content.message.id)
 assert.deepEqual(attempts.slice(start),[...mates,...mates])
}
