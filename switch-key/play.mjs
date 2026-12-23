import {randomUUID} from 'node:crypto'
import {openQuillmoor} from './setup.mjs'
import {articles,company,people} from './story.mjs'
import {london,wall,weekday} from './times.mjs'

// Plays the history through the built Worker with its clock moved. Customers write through the mail gateway and the chat
// widget. A teammate does what the history says they did, on the ticket where HappyToHelp shows the message they were
// dealing with. If it shows that message nowhere, the act cannot happen and is recorded as `not_possible`.
const minute=60_000,hour=60*minute
const statusId={solved:'solved',pending:'pending',hold:'on_hold',open:'open'}

export async function play(events,{from=company.from,to=company.to,log=()=>{}}={}){
 const q=await openQuillmoor(london(from+' 07:30')),{app,desk,project,ids,tokens}=q
 const said=new Map(events.map(event=>[event.id,event])),shown=new Map(),mailOf=new Map(),chats=new Map(),results={}
 const mails=()=>app.requests.filter(({url})=>url.startsWith('https://api.resend.com')).map(({body,at})=>({...JSON.parse(body),at}))
 const as=(who,path,options={})=>app.call(path,{token:tokens[who],...options})
 const must=async(who,path,options)=>{const {status,data}=await as(who,path,options);if(status>299)throw new Error(`${path}: ${status} ${JSON.stringify(data).slice(0,400)}`);return data?.data??data}
 const ticket=id=>must('wren',`${desk}/conversations/${id}/ticket`)
 // A merged ticket is read-only: the act goes to the one it was merged into.
 const living=async id=>(await app.first('SELECT target_id FROM conversation_merges WHERE source_id=? AND undone_at IS NULL',id))?.target_id??id
 const where=async re=>shown.has(re)?living(shown.get(re).conversation):null
 const setStatus=async(who,id,value)=>{
  const now=await ticket(id)
  if(now.status_category===statusId[value])return 'already '+value
  const {status,data}=await as(who,`${desk}/conversations/${id}/ticket`,{method:'PATCH',body:{status_id:statusId[value],expected_ticket_version:now.ticket_version}})
  return status<300?value:`refused ${status}: ${data?.error}`
 }
 const send=async(who,id,text)=>{
  const {revision,last_message_id}=await app.first('SELECT revision,last_message_id FROM conversations WHERE id=?',id)
  const {status,data}=await as(who,`/api/conversations/${id}/messages`,{body:{localId:randomUUID(),content:text,expectedRevision:revision,expectedLastMessageId:last_message_id}})
  return {sent:status<300&&data?.accepted!==false,...(status>299?{refused:`${status}: ${data?.error}`}:{})}
 }
 const threadMail=event=>{
  if(event.answers)return mailOf.get(event.answers)
  return events.filter(e=>e.t===event.t&&(e.kind==='answer')&&e.at<event.at&&mailOf.has(e.id)).map(e=>mailOf.get(e.id)).at(-1)
   ??events.filter(e=>e.kind==='macro'&&e.tickets.includes(event.t)&&e.at<event.at).map(e=>mailOf.get(e.id+':'+e.tickets.indexOf(event.t))).at(-1)
 }
 const acts={
  async ask(event){
   const [name,address]=people[event.who]
   if(event.via==='chat'){
    const {widget_key}=await q.own('/api/identity/projects/'+project)
    const visitor=await app.ok('/api/identity/widget/session',{headers:{Origin:q.origin},body:{widgetKey:widget_key,name,email:address}})
    const {id}=await app.ok('/api/conversations',{token:visitor.token,body:{projectId:project}})
    const sent=await app.ok(`/api/conversations/${id}/messages`,{token:visitor.token,body:{localId:randomUUID(),content:event.text,expectedRevision:0}})
    chats.set(id,visitor.token)
    const last=await app.first("SELECT id FROM messages WHERE conversation_id=? AND actor_role='contact' ORDER BY revision DESC LIMIT 1",id)
    shown.set(event.id,{conversation:id,message:last.id})
    return {lands:sent.accepted?'new':'refused',ticket:id}
   }
   const answered=event.thread?threadMail(event):undefined,first=events.find(e=>e.t===event.t&&e.kind==='ask')
   const subject=event.subject??'Re: '+(answered?.subject??first.subject)
   const text=event.below_quote?`On ${wall(answered.at)}, Quillmoor <${company.help}> wrote:\n> ${event.below_quote}\n\n${event.text}`:event.text
   const addresses=event.to==='both'?[[company.help,company.billing],[company.help,company.billing]]:event.to==='billing'?[[company.help,company.billing]]:[[company.help]]
   const landings=[]
   for(const to of addresses){
    const {status,data}=await app.call('/api/integrations/email/inbound',{token:q.gateway,body:{from:`${name} <${address}>`,to:answered?.reply_to?[[answered.reply_to].flat()[0]]:to,messageId:`<${event.id}@mail.example.com>`,subject,text,
     ...(answered?{inReplyTo:answered.headers?.['Message-ID'],references:answered.headers?.['Message-ID']}:{}),
     headers:{...(answered?.headers?.['Message-ID']?{'In-Reply-To':answered.headers['Message-ID'],References:answered.headers['Message-ID']}:{}),...event.headers}}})
    if(status>299){landings.push({lands:'refused',status,error:data?.error??String(data).slice(0,120)});continue}
    if(data.duplicate){landings.push({lands:'duplicate'});continue}
    if(!data.conversationId){const held=await app.first('SELECT reason FROM suspended_emails ORDER BY rowid DESC LIMIT 1');landings.push({lands:'held',reason:held?.reason});continue}
    const last=await app.first("SELECT id FROM messages WHERE conversation_id=? AND actor_role='contact' ORDER BY revision DESC LIMIT 1",data.conversationId)
    const before=[...shown].filter(([,s])=>s.conversation===data.conversationId).at(-1)?.[0]
    shown.set(event.id,{conversation:data.conversationId,message:last.id})
    landings.push({lands:before?'joined:'+before:'new',ticket:data.conversationId,automatic:!!data.automatic})
   }
   return landings.length===1?landings[0]:{...landings[0],second_copy:landings[1].lands}
  },
  async answer(event){
   const id=event.twin?null:await where(event.re)
   if(!id)return {done:'not_possible',why:event.twin?'there is no second ticket':'the message is in no ticket'}
   const answered=await send(event.who,id,event.text)
   return {done:answered.sent?'sent':'not_sent',ticket:id,...(answered.refused?{refused:answered.refused}:{}),status:answered.sent?await setStatus(event.who,id,event.status):undefined}
  },
  async note(event){
   const id=await where(event.re)
   if(!id)return {done:'not_possible',why:'the message is in no ticket'}
   await must(event.who,`${desk}/conversations/${id}/notes`,{body:{content:event.text}})
   const out={done:'noted',ticket:id}
   if(event.do_not_write){
    const {contact_id}=await app.first('SELECT contact_id FROM conversations WHERE id=?',id)
    const {status,data}=await as('wren',`${q.manage}/contacts/${contact_id}/do-not-write`,{method:'PUT',body:{message_id:shown.get(event.re).message}})
    out.do_not_write=status<300?'marked':`refused ${status}: ${data?.error}`
   }
   if(event.status)out.status=await setStatus(event.who,id,event.status)
   return out
  },
  async status(event){
   const id=await where(event.re)
   return id?{done:'set',ticket:id,status:await setStatus(event.who,id,event.status)}:{done:'not_possible',why:'the message is in no ticket'}
  },
  async merge(event){
   const source=await where(event.re),target=await where(event.re_into)
   if(!source||!target)return {done:'not_possible',why:'a message is in no ticket'}
   if(source===target)return {done:'nothing_to_do',why:'both messages are already in one ticket',ticket:target}
   const [s,t]=[await ticket(source),await ticket(target)]
   await must(event.who,`${desk}/conversations/${target}/merge`,{body:{source_id:source,source_version:s.ticket_version,target_version:t.ticket_version}})
   return {done:'merged',ticket:target}
  },
  async macro(event){
   const found=(await Promise.all(event.re.map(where))).filter(Boolean),tickets=[]
   for(const id of found)tickets.push({id,expected_version:(await ticket(id)).ticket_version})
   const before=mails().length
   const {results:applied}=await must(event.who,`${desk}/macros/${q.macro.id}/apply`,{body:{version:q.macro.version,command_id:randomUUID(),tickets}})
   const out={done:'sent',applied:applied.map(({status,reason})=>reason?status+': '+reason:status),mail_by_applying:mails().length-before,sent:[]}
   for(const [index,id] of found.entries()){
    const {sent,refused}=await send(event.who,id,event.text)
    out.sent.push(sent?'sent':refused)
    await setStatus(event.who,id,event.status)
    mailOf.set(event.id+':'+index,mails().findLast(mail=>mail.text?.includes(event.text)))
   }
   return out
  },
  async article(event){
   const row=articles.find(({slug})=>slug===event.slug),id=q.articleIds[event.slug]
   const {status,data}=await as('wren',`/api/knowledge/${project}/articles`,{body:{id,slug:row.slug,title:row.title,content:event.text,status:'published'}})
   return status<300?{done:'changed'}:{done:'refused',why:`${status}: ${data?.error}`}
  },
 }
 try{
  const mailsBefore=mails().length
  let now=london(from+' 07:30'),day='',ticks=0
  const tick=async at=>{app.setClock(at);await app.tick();ticks++}
  const newDay=async()=>{const date=wall(now).slice(0,10);if(date===day)return;day=date;await q.signIn();await q.rota(weekday(now));log(date,ticks)}
  const passTo=async until=>{
   while(now<until){
    const h=Number(wall(now).slice(11,13)),office=h>=8&&h<18&&!['sat','sun'].includes(weekday(now)),next=now+(office?20*minute:2*hour)
    if(next>=until-3*minute){now=until;break}
    now=next
    app.setClock(now);await newDay();await tick(now+5000)
   }
   app.setClock(now);await newDay()
  }
  for(const event of [...events].sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id))){
   await passTo(london(event.at))
   const before=mails().length
   results[event.id]=await acts[event.kind](event)
   if(event.kind==='answer'&&results[event.id].done==='sent'){
    await tick(now+3000)
    const mail=mails().slice(before).find(mail=>mail.text?.includes(event.text));if(mail)mailOf.set(event.id,mail)
   }
   for(const later of [5000,65_000,130_000])await tick(now+later)
  }
  await passTo(london(to+' 18:00'))
  const tables={}
  for(const [name,sql] of Object.entries({
   conversations:'SELECT id,subject,status_category,priority,assigned_to,contact_id,created_at,resolved_at FROM conversations ORDER BY created_at',
   messages:'SELECT id,conversation_id,actor_role,actor_id,content,created_at,local_id FROM messages ORDER BY created_at',
   suspended:'SELECT * FROM suspended_emails',claims:'SELECT * FROM notification_trigger_claims',deliveries:'SELECT * FROM email_deliveries',
   alerts:'SELECT * FROM sla_alerts ORDER BY created_at',runs:'SELECT * FROM workflow_runs',decisions:'SELECT * FROM routing_decisions ORDER BY created_at',
   history:'SELECT * FROM ticket_history ORDER BY at',merges:'SELECT * FROM conversation_merges',followups:'SELECT * FROM ticket_followups'}))tables[name]=await app.sql(sql)
  await q.signIn()
  const page=[]
  for(let number=1;;number++){const part=await must('wren',`${desk}/switch-on?days=90&view=not_looked&page=${number}`);page.push(...part.turns);if(!part.more&&part.turns.length<20||!part.turns.length)break}
  return {results,shown:Object.fromEntries(shown),mails:mails().slice(mailsBefore),tables,page,ids,ticks,
   other_requests:[...new Set(app.requests.map(({url})=>new URL(url).host))]}
 }finally{await app.close()}
}
