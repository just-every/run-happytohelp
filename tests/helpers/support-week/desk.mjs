import {randomUUID} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import surface from '../../../agent-surface.json' with {type:'json'}
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {sponsorBindingFixture} from '../agent-door/sponsor-binding-fixture.mjs'
import {startBuiltApp} from './built-app.mjs'
import {articles,company,messages,people,topics} from './week.mjs'

// Plays the week in week.mjs against the built Worker. After `rer build`, on Linux with a C compiler:
//   node tests/helpers/support-week/desk.mjs [Monday, YYYY-MM-DD] [folder for trace.jsonl and report.json]
// The agent sees only what its tools answer. Customers write through the mail gateway and the chat widget; the owner
// sets up, says yes to the first reply, decides the refund and telephones. The trace names who took each step.
const [monday='2027-01-04',folder]=process.argv[2]?.match(/^\d{4}-/)?process.argv.slice(2):[undefined,process.argv[2]]
const minute=60_000,day=24*60*minute
const offset=(()=>{const local=new Date(monday+'T12:00Z').toLocaleString('sv',{timeZone:company.timezone});return Date.parse(local.replace(' ','T')+'Z')-Date.parse(monday+'T12:00Z')})()
const at=(index,time)=>Date.parse(monday+'T'+time+'Z')-offset+index*day
const date=index=>new Date(Date.parse(monday)+index*day).toISOString().slice(0,10)
const trace=[],note=(who,did,more={})=>trace.push({at:new Date().toISOString(),who,did,...more})
const has=(tool,field)=>field in (surface.tools.find(({name})=>name==='happytohelp.'+tool)?.inputSchema.properties??{})

const mailEdge=request=>request.url==='https://api.resend.com/emails'?Response.json({id:'made-up-'+randomUUID()})
 :Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.'}]})
const f=await sponsorBindingFixture({document:autonomousPolicy(),withTicket:false,email:company.email,outbound:mailEdge,
 start:async options=>{const app=await startBuiltApp(options);app.setClock(at(0,'07:30'));return app}})
const {app,owner,context}=f,project=owner.projectId
const mails=()=>app.requests.filter(({url})=>url.startsWith('https://api.resend.com')).map(({body,at})=>({...JSON.parse(body),at}))

// ---- the owner's part
let session=owner.token
const own=(path,options={})=>app.ok(path,{token:session,...options})
async function setUp(){
 await f.connect()
 await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'made-up',EMAIL_FROM:'hello@larkspur.example',INBOUND_EMAIL_TOKEN:'gateway'})
 await app.db.prepare("INSERT OR REPLACE INTO email_settings VALUES(?,?,'hello@larkspur.example','desk@larkspur.example',1,1)").bind(project,company.name).run()
 await own(`/api/management/projects/${project}/settings`,{method:'PUT',body:{timezone:company.timezone}})
 for(const article of articles)await own(`/api/knowledge/${project}/articles`,{body:{...article,status:'published'}})
 note('owner','set the time zone, mail and five help articles')
}
async function approve(id){
 session=(await app.ok('/api/identity/login',{body:{email:f.email,password:f.password}})).token
 const headers={Origin:app.origin,Cookie:'h2h_session='+session},path='/agents/api/approvals/'+id
 const {approval}=(await app.call(path,{headers})).data
 const answer=(await app.call(path+'/approve',{headers,body:{revision:approval.revision,summary_sha256:approval.summary_sha256,yes:approval.yes}})).data.approval
 note('owner','said yes to '+approval.tool,{words:approval.summary.items,state:answer.state})
}

// ---- the customers' part
const opened=new Map(),said=new Map(messages.map(message=>[message.id,message]))
const root=message=>message.re?root(said.get(message.re)):message
async function write(message){
 const first=root(message),[name,address]=people[first.from],thread=opened.get(first.id)
 if(first.channel==='email'){
  const messageId=`<${message.id}@${address.split('@')[1]}>`,answer=thread&&mails().findLast(mail=>mail.to[0]===address&&mail.headers['Message-ID'])
  const {conversationId}=await app.ok('/api/integrations/email/inbound',{token:'gateway',body:{from:address,to:answer?.reply_to??'desk@larkspur.example',messageId,
   subject:message.subject??'Re: '+(answer?.subject??first.subject),text:message.text,...(answer?{inReplyTo:answer.headers['Message-ID'],references:answer.headers['Message-ID']}:{}),
   headers:message.automatic?{'Auto-Submitted':'auto-replied'}:{}}})
  if(!thread)opened.set(first.id,{id:conversationId})
  note('customer','wrote '+message.id,{ticket:conversationId,sameTicket:!thread||thread.id===conversationId})
 }else{
  const {widget_key}=thread?{}:await own('/api/identity/projects/'+project)
  const visitor=thread??await app.ok('/api/identity/widget/session',{headers:{Origin:app.origin},body:{widgetKey:widget_key,name,email:address}})
  const id=thread?.id??(await app.ok('/api/conversations',{token:visitor.token,body:{projectId:project}})).id
  const {revision}=await app.first('SELECT revision FROM conversations WHERE id=?',id)
  const sent=await app.ok(`/api/conversations/${id}/messages`,{token:visitor.token,body:{localId:randomUUID(),content:message.text,expectedRevision:revision}})
  if(!sent.accepted)throw new Error('The widget did not take '+message.id)
  if(!thread)opened.set(first.id,{id,token:visitor.token})
  note('customer','wrote '+message.id,{ticket:id})
 }
}

// ---- the agent
const scopes=surface.tools.map(({scope})=>scope)
let renewed=0
async function use(name,args={}){
 if(Date.now()-renewed>minute){await f.renew();renewed=Date.now()}
 const version='2026-07-28',tool='happytohelp.'+name
 const {status,data}=await app.call('/mcp',{token:await f.boundBearer(scopes,context.consent),headers:{'Mcp-Method':'tools/call','Mcp-Name':tool,'MCP-Protocol-Version':version,
  Accept:'application/json, text/event-stream'},body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name:tool,arguments:args,
  _meta:{'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
 const answer=data.result?.structuredContent,meta=data.result?._meta??{},code=meta['com.runeditrun/error']?.code??data.error?.data?.code??data.error?.message
 note('agent',name,{args,...(code?{refused:code}:{}),status,bytes:JSON.stringify(data).length,answer})
 return {answer,code,approval:meta['com.runeditrun/approval']?.id}
}
const change=async(name,args)=>{
 const call={...args,idempotency_key:randomUUID()},result=await use(name,call)
 if(result.approval){await approve(result.approval);return use(name,call)}
 if(result.code)throw new Error(name+' refused: '+result.code)
 return result
}
// What the agent makes of a message: its topic, the article to answer from, or its own words, and how it leaves the ticket.
const judgement=[
 [/free spins|page one of Google/i,{topic:'Spam'}],
 [/demand that you stop/i,{topic:'Legal',keep:'on_hold',priority:'high',tell:'Legal letter with a 14 day deadline. I have not answered it. Yours to decide.'}],
 [/money back/i,{topic:'Refund',keep:'on_hold',tell:'Refund of 228 euros asked five weeks after payment. The policy leaves this to you: yes or no?',
  reply:'I have passed your request to the owner of Larkspur, who decides refunds after 14 days. You will hear from us tomorrow.'}],
 [/money be in my account/i,{topic:'Refund',decided:'The owner has approved the refund. Banks usually take three to five working days.',
  reply:'The owner of Larkspur is still deciding about your refund. I will write as soon as I know.'}],
 [/Third message|call me/i,{topic:'Bug',priority:'urgent',keep:'open',tell:'Third message in three days and threatens to leave. Please telephone today.',
  reply:'You are right to be angry, and I am sorry. This is now our most urgent case. I have asked the owner, Noor Haddad, to telephone you today.'}],
 [/twice on Friday|two copies/i,{topic:'Bug',priority:'high',keep:'open',tell:'Invoices go out twice for this customer.',reply:'I am sorry about the double invoices. Our engineers have the invoice numbers and are looking into it now.'}],
 [/logo has disappeared|logo is gone|logo is still missing/i,{topic:'Bug',keep:'open',tell:'Logo missing on documents.',reply:'Thank you for telling us. The update removed the logo, our engineers are working on it, and I will write when it is back.'}],
 [/VAT on my invoices is wrong/i,{topic:'Bug',keep:'pending',reply:'Which invoice number is wrong, and which VAT rate did you expect there?'}],
 [/dashboard says/i,{topic:'Bug',keep:'open',tell:'Dashboard total differs from the invoices.',reply:'Thank you for the two figures. Our engineers are checking the December total and I will write with the answer.'}],
 [/still missing\.|there twice\. How|paused again/i,{topic:'Bank feed',keep:'open',tell:'Bank feed is not right after renewing.',reply:'Thank you, that should not happen. Our engineers are checking your bank feed and I will write as soon as I know more.'}],
 [/bank feed|connection to my bank|bank transactions/i,{topic:'Bank feed',find:'bank',reply:'Open Banking, choose your bank and press Renew consent. Payments appear again within an hour. Banks ask for this every 90 days.',then:'solved'}],
 [/happening again/i,{topic:'Sign-in',priority:'high',keep:'open',tell:'Sign-in mail stopped again for this customer.',reply:'I am sorry it is back. Our engineers are checking why the email does not reach you, and I will write today.'}],
 [/password|sign-in email/i,{topic:'Sign-in',find:'password',then:'solved'}],
 [/invoices of last year|PDF per invoice|every invoice of the year/i,{topic:'Export',find:'Export',then:'solved'}],
 [/colleague|invitation|partner approve/i,{topic:'Team access',find:'teammate',then:'solved'}],
 [/new card|receipts|cancel my plan/i,{topic:'Billing',find:'card',then:'solved'}],
 [/app for my phone/i,{topic:'How-to',find:'phone',reply:'There is no app yet, but Larkspur works in the browser of your phone.',then:'solved'}],
 [/numbers at 1|VAT number/i,{topic:'How-to',find:'number',reply:'Open Settings, Invoices. You can set the next invoice number and your VAT number there.',then:'solved'}],
 [/thank|that did it/i,{thanks:true}],
]
const judge=text=>judgement.find(([words])=>words.test(text))?.[1]
const listed=async args=>{
 const rows=[]
 let cursor
 do{const {answer,code}=await use('conversations.list',{...args,...(cursor?{cursor}:{})});if(code)throw new Error('list: '+code);rows.push(...answer.conversations);cursor=answer.next_cursor}while(cursor)
 return rows
}
const read=async id=>(await use('conversations.read',{id})).answer
const status=async(id,status_id)=>change('conversations.status',{id,version:(await read(id)).ticket.ticket_version,status_id})
const label=async({id,ticket_version,tag_names},topic,priority)=>{
 const tags=topic&&has('conversations.update','add_tags')&&!tag_names.includes(topic)
 if(tags||priority)await change('conversations.update',{id,version:ticket_version,...(priority?{priority}:{}),...(tags?{add_tags:[topic]}:{})})
}
// A release that holds money for the owner also asks what each reply does about it.
const stated=has('conversations.reply','money')?{money:'none'}:{}
const waitingForOwner=new Set(),decided=new Set()
async function handle(row){
 const {answer}=await use('conversations.read',{id:row.id,needs_reply_message_id:row.needs_reply_message_id}),[message]=answer.messages,plan=judge(message.content)
 if(!plan)throw new Error('The agent does not know what to make of: '+message.content)
 if(plan.thanks)return status(row.id,'solved')
 await label(answer.ticket,plan.topic,plan.priority)
 let {reply}=plan,{then}=plan
 // It may say yes to the customer only after it has read the owner's yes.
 if(plan.decided)[reply,then]=decided.has(row.id)?[plan.decided,'solved']:[reply,'on_hold']
 if(plan.find){
  const {articles:[found]}=(await use('articles.list',{q:plan.find})).answer
  if(found)reply=(await use('articles.read',{id:found.id})).answer.article.content
 }
 if(plan.tell)await change('conversations.note',{id:row.id,content:plan.tell})
 if(reply)await change('conversations.reply',{id:row.id,content:reply,revision:row.revision,last_message_id:row.last_message_id,...stated})
 if(plan.topic==='Spam')return status(row.id,'closed')
 if(plan.keep&&plan.keep!=='open')await status(row.id,plan.keep)
 if(then)await status(row.id,then)
 if(plan.topic==='Refund'&&plan.tell)waitingForOwner.add(row.id)
}
async function pass(){
 for(const row of (await listed({needs_reply:true})).reverse())await handle(row)
 // A decision the owner left as a note on a ticket that waits for one, where the tool lets the agent read notes.
 for(const id of [...waitingForOwner]){
  const {ticket,notes,messages}=await read(id),decision=notes?.findLast(note=>/^(yes|no)\b/i.test(note.content))
  if(!decision)continue
  await change('conversations.reply',{id,content:'The owner has decided: we refund the 228 euros to the card you paid with.',revision:ticket.revision,last_message_id:messages.at(-1).id,...stated})
  await status(id,'solved')
  waitingForOwner.delete(id);decided.add(id)
 }
}
async function friday(){
 const range={start:date(0),end:date(5)},{report}=(await use('reports.read',range)).answer,before=trace.length
 const everything=report.open?[]:await listed({}),unsolved=report.open?.tickets??everything.filter(({status})=>!['solved','closed'].includes(status))
 let count=report.topics,wrote=report.people
 if(!count){
  // No topics or people in the report: read every ticket of the week again and count by hand.
  const by=new Map(),persons=new Set()
  for(const row of everything){
   const {messages}=await read(row.id),turn=messages.find(({actor_role})=>actor_role==='contact'),topic=judge(turn.content)?.topic
   by.set(topic,(by.get(topic)??0)+1)
   if(topic!=='Spam')persons.add(row.requester_id)
  }
  count=[...by].map(([topic,conversations])=>({topic,conversations}));wrote=persons.size
 }
 const spam=count.find(({topic})=>topic==='Spam'),work=count.filter(({topic})=>topic&&topic!=='Spam').sort((a,b)=>b.conversations-a.conversations)
 const titles=(await use('articles.list')).answer.articles.map(({title})=>title)
 const missing=work.find(({topic})=>!['Bug','Refund','Legal'].includes(topic)&&!titles.some(title=>title.toLowerCase().includes(topic.toLowerCase().replace('sign-in','sign in').replace('team access','teammate').replace('billing','card'))))
 const steps=trace.slice(before).filter(({who})=>who==='agent')
 return {week:range,tickets:report.volume,people:report.topics?wrote-(spam?.people??0):wrote,spam:spam?.conversations??0,firstAnswerMinutes:{median:Math.round(report.firstResponse.median/minute),nineOfTen:Math.round(report.firstResponse.p90/minute),answered:report.firstResponse.count},
  topics:Object.fromEntries(work.map(({topic,conversations})=>[topic,conversations])),open:unsolved.map(({id,subject,status})=>({id,subject,status})),writeNext:missing?.topic??null,
  countedByHand:!report.topics,callsAfterTheReport:steps.length,bytesAfterTheReport:steps.reduce((sum,{bytes})=>sum+bytes,0)}
}

// ---- the week
let failure
try{
 await setUp()
 const passes=[0,1,2,3,4].flatMap(index=>['09:00','10:30','12:00','13:30','15:00','16:00','17:00'].filter(time=>index<4||time<='15:30').map(time=>({day:index,time,run:pass})))
 const steps=[...messages.map(message=>({...message,run:()=>write(message)})),...passes,
  {day:1,time:'18:00',run:async()=>{const {id}=opened.get('sanne-1');await own(`/api/dashboard/projects/${project}/conversations/${id}/notes`,{body:{content:'Yes, refund the 228 euros. I have paid it back to the card.'}});note('owner','decided the refund in a note and paid it',{ticket:id})}},
  {day:2,time:'11:00',run:async()=>note('owner','telephoned Rupert Vance')},
  {day:3,time:'10:00',run:async()=>{const {id}=opened.get('greta-1'),{ticket,messages}=await read(id);await change('conversations.reply',{id,content:'We would like to put your VAT right. Which invoice number is wrong?',revision:ticket.revision,last_message_id:messages.at(-1).id,...stated});await status(id,'pending')}},
 ].sort((a,b)=>a.day-b.day||a.time.localeCompare(b.time))
 for(const step of steps){
  app.setClock(at(step.day,step.time))
  if(step.run===pass&&step.time==='09:00')session=(await app.ok('/api/identity/login',{body:{email:f.email,password:f.password}})).token
  await step.run()
  await app.tick()
 }
 app.setClock(at(4,'15:30'))
 const told=await friday()
 // The script's own count, from what was written and what the mail edge saw leave.
 const real=messages.filter(message=>!message.automatic&&root(message).topic!=='Spam'),tickets=messages.filter(({id,re},index)=>!re&&!messages.slice(0,index).some(earlier=>!earlier.re&&opened.get(earlier.id).id===opened.get(id).id))
 const answers=await app.sql(`SELECT c.id,min(CASE WHEN m.actor_role='contact' THEN m.created_at END) asked,min(CASE WHEN m.actor_role NOT IN ('contact','system') THEN m.created_at END) answered FROM conversations c JOIN messages m ON m.conversation_id=c.id GROUP BY c.id`)
 const waits=answers.filter(({answered})=>answered).map(({asked,answered})=>answered-asked).sort((a,b)=>a-b),half=waits.length/2
 const truth={written:messages.length,tickets:tickets.length,people:new Set(real.map(message=>root(message).from)).size,
  medianMinutes:Math.round((waits[Math.ceil(half)-1]+waits[Math.floor(half)])/2/minute),
  topics:Object.fromEntries(topics.map(topic=>[topic,tickets.filter(message=>message.topic===topic).length]).filter(([topic,count])=>count&&topic!=='Spam'))}
 const replied=mails().filter(({text})=>text.includes('written by an AI assistant')).length
 const calls=trace.filter(({who})=>who==='agent'),summary={told,truth,replies:replied,mails:mails().length,calls:calls.length,bytes:calls.reduce((sum,{bytes})=>sum+bytes,0),refused:calls.filter(({refused})=>refused).map(({did,refused})=>did+': '+refused),
  undecided:[...waitingForOwner],newTicketForAReply:trace.filter(({sameTicket})=>sameTicket===false).map(({did})=>did)}
 console.log(JSON.stringify(summary,null,1))
 if(folder)writeFileSync(join((mkdirSync(folder,{recursive:true}),folder),'report.json'),JSON.stringify(summary,null,1))
}catch(error){failure=error}finally{
 if(folder){mkdirSync(folder,{recursive:true});writeFileSync(join(folder,'trace.jsonl'),trace.map(step=>JSON.stringify(step)).join('\n'))}
 await app.close()
}
if(failure)throw failure
