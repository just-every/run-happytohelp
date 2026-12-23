#!/usr/bin/env node
import {appendFile,readFile,stat} from 'node:fs/promises'
import {join} from 'node:path'
import {parseArgs} from 'node:util'

const usage=`Usage:
  node scripts/return-to-zendesk.mjs FOLDER          show what would be copied, and change nothing
  node scripts/return-to-zendesk.mjs --send FOLDER   copy it

FOLDER comes from scripts/export-conversations.mjs. A conversation that began in HappyToHelp becomes
a ticket through Zendesk's ticket import, with its true dates and private notes. What was written here on
a ticket that came from Zendesk is added to that ticket as private notes. Nothing is copied twice, so the
same command can run again, also with a later export. It does nothing that a trigger or automation
which is on in Zendesk could mail a customer about, and names the rule.

Set ZENDESK_ORIGIN to https://YOUR-ACCOUNT.zendesk.com and ZENDESK_TOKEN_FILE to a private file that
contains an administrator's "email/token:API_TOKEN" or an OAuth access token.`

const wait=ms=>new Promise(done=>setTimeout(done,ms))
const second=value=>Math.floor(Date.parse(value)/1000)
const stamp=value=>new Date(second(value)*1000).toISOString().replace('.000Z','Z')
/** Zendesk takes 65,535 characters in a comment. */
const longest=60_000
const statuses={new:'new',open:'open',pending:'pending',on_hold:'hold',solved:'solved',closed:'closed'}

async function zendesk(){
 const origin=new URL(process.env.ZENDESK_ORIGIN??'')
 if(origin.href!==origin.origin+'/'||origin.username||origin.password||!(origin.protocol==='https:'||origin.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(origin.hostname)))throw new Error('Set ZENDESK_ORIGIN to https://YOUR-ACCOUNT.zendesk.com.')
 const file=process.env.ZENDESK_TOKEN_FILE
 if(!file||(await stat(file)).mode&0o077)throw new Error('Set ZENDESK_TOKEN_FILE to a file only you can read.')
 const token=(await readFile(file,'utf8')).trim(),authorization=token.includes('/token:')?'Basic '+Buffer.from(token).toString('base64'):'Bearer '+token
 return async function ask(method,path,body,type='application/json'){
  for(;;){
   const response=await fetch(new URL('/api/v2/'+path,origin),{method,redirect:'error',signal:AbortSignal.timeout(120_000),headers:{Authorization:authorization,Accept:'application/json',...(body===undefined?{}:{'Content-Type':type})},...(body===undefined?{}:{body:Buffer.isBuffer(body)?body:JSON.stringify(body)})})
   if(response.status===429){await response.body?.cancel();await wait((Number(response.headers.get('Retry-After'))||60)*1000);continue}
   if(response.status===404&&method==='GET'){await response.body?.cancel();return null}
   if(!response.ok)throw Object.assign(new Error(`Zendesk answered ${response.status} to ${method} ${path.split('?')[0]}: ${(await response.text()).slice(0,500)}`),{status:response.status})
   return response.status===204?{}:response.json()
  }
 }
}
/** Every row of a list, in Zendesk's cursor pages. */
async function all(ask,path,key){
 const rows=[];let after=null
 do{const page=await ask('GET',`${path}${path.includes('?')?'&':'?'}page[size]=100${after?'&page[after]='+encodeURIComponent(after):''}`);if(!page)return null
  rows.push(...page[key]);after=page.meta?.has_more?page.meta.after_cursor:null}while(after)
 return rows
}

/** A rule that is switched on and writes to a customer, or asks them for a rating. */
const mailsCustomer=rule=>rule.active!==false&&rule.actions.some(({field,value})=>{
 const to=String(Array.isArray(value)?value[0]:value)
 return ['notification_user','notification_sms_user'].includes(field)?!['current_user','assignee_id','all_agents'].includes(to)&&!/^\d+$/.test(to):field==='satisfaction_score'&&to==='offered'||field==='tweet_requester'
})

/** A trigger that speaks up only for a public comment or a new ticket says nothing about a private note. */
const quietOnNotes=rule=>(rule.conditions?.all??[]).some(({field,operator,value})=>operator!=='is_not'&&(field==='comment_is_public'&&['true','requester_can_see_comment'].includes(String(value))||field==='update_type'&&value==='Create'))

/** What a private note names in its first line: a message, the files of one, how its mail went, or a whole conversation. */
const firstLine=comment=>comment.public===false?/^[^\n]{0,600}\[happytohelp:((?:message|files|mail|conversation)\/[^\]\s]{1,300})\]/.exec(String(comment.plain_body??comment.body??'').trimStart()):null
const markOf=comment=>firstLine(comment)?.[1]
/** An answer whose mail had not left is a private note there, never words the customer has read. */
const notYet='Not sent yet.'
const mailWords={waiting:mail=>[notYet,`${mail.copies_left?`Its mail had left for ${mail.copies_left} of its readers only.`:'Its mail had not left when this was copied.'} HappyToHelp ${mail.tried_until?`tries again until ${stamp(mail.tried_until)}`:'was sending it'}, so it can still arrive. See there whether it left before you write the same.`],
 not_sent:()=>['Not sent.','No mail of it left, and HappyToHelp does not try again. The customer may not know this yet.'],
 unknown:()=>['Perhaps not sent.','Nobody knows whether its mail left. Ask the mail provider before you write the same.']}
const oneLine=value=>String(value).replace(/\s+/g,' ').trim().slice(0,200)
const roles={customer:'customer',staff:'team',agent:'agent',ai:'AI reply',automatic:'automatic',unknown:'team'}
const writer=({kind,name,email,agent})=>agent?`${oneLine(agent)} for ${oneLine(name??email??'the team')}`:oneLine(name||email||'')||'unnamed'

async function main(){
 const {values,positionals:[folder,...others]}=parseArgs({allowPositionals:true,options:{send:{type:'boolean'},help:{type:'boolean',short:'h'}}})
 if(values.help){console.log(usage);return}
 if(!folder||others.length)throw new Error(usage)
 const taken=JSON.parse(await readFile(join(folder,'export.json'),'utf8'))
 if(!taken.complete)throw new Error('The export is not finished. Run scripts/export-conversations.mjs again with the same folder.')
 // A stopped export can hold a conversation twice. The later line is the newer one.
 const conversations=[...new Map((taken.conversations?await readFile(join(folder,'conversations.ndjson'),'utf8'):'').split('\n').filter(Boolean).map(line=>{const row=JSON.parse(line);return [row.id,row]})).values()]
 const ask=await zendesk(),send=!!values.send,me=(await ask('GET','users/me.json'))?.user
 if(me?.role!=='admin')throw new Error('Zendesk lets only an administrator import tickets. Use an administrator’s credential.')
 const mailing=[]
 for(const kind of ['triggers','automations']){
  const rules=await all(ask,kind+'/active.json',kind)
  if(!rules)throw new Error(`Zendesk does not show its ${kind}, so nobody can say whether a copy would mail a customer.`)
  for(const rule of rules)if(mailsCustomer(rule))mailing.push({kind:kind.slice(0,-1),id:rule.id,title:rule.title,stops:kind==='triggers'&&!quietOnNotes(rule)?'everything':'new and solved tickets'})
 }
 const inTheWay=new Set()
 const quiet=what=>{
  const stopping=mailing.filter(rule=>rule.stops==='everything'||what!=='note'),rules=stopping.map(rule=>`"${rule.title}"`)
  for(const rule of stopping)inTheWay.add(rule)
  if(send&&rules.length)throw Object.assign(new Error(`Not copied, because Zendesk could mail the customer about it. Switch off ${rules.join(', ')} there, run this again, and switch on again after it.`),{status:400})
 }

 const people=new Map(),created=[],count={new_tickets:0,tickets_added_to:0,messages:0,private_notes:0,files:0,already_there:0,not_sent_yet:0,statuses:0},tickets=[],failed=[]
 async function owns(user,email){
  if(user.email?.toLowerCase()===email)return true
  return (await all(ask,`users/${user.id}/identities.json`,'identities')??[]).some(row=>row.type==='email'&&row.value?.toLowerCase()===email)
 }
 async function known({id,email}){
  const wanted=email?.trim().toLowerCase(),found=(await ask('GET','users/search.json?'+(wanted?'query='+encodeURIComponent(`email:"${wanted}"`):'external_id='+encodeURIComponent('happytohelp:'+id))))?.users??[]
  for(const user of found)if(wanted?await owns(user,wanted):user.external_id==='happytohelp:'+id)return user
 }
 /** The person in Zendesk. A person Zendesk has is used as they are; a new one gets no welcome or verification mail. */
 async function customer(person){
  const key=person.email?.trim().toLowerCase()||person.id
  if(!people.has(key)){
   let user=await known(person)
   if(!user){
    if(!send)user={id:null}
    else try{user=(await ask('POST','users.json',{user:{name:oneLine(person.name||person.email||'Customer from HappyToHelp'),...(person.email?{email:person.email.trim()}:{}),role:'end-user',external_id:'happytohelp:'+person.id,skip_verify_email:true}})).user}catch(error){
     // Zendesk's search can lag behind somebody it has just taken in.
     if(error.status!==422)throw error
     await wait(10_000);user=await known(person);if(!user)throw error
    }
    created.push(person.email??person.name??person.id)
   }
   people.set(key,user)
  }
  return people.get(key)
 }
 /** A teammate who has a seat in Zendesk. Anybody else's words go in under the administrator, and the note says whose they are. */
 async function teammate({name,email}){
  if(!email)return
  const key='team:'+email.trim().toLowerCase()
  if(!people.has(key)){const user=await known({email});people.set(key,user&&user.role!=='end-user'?user:null)}
  return people.get(key)??undefined
 }
 async function uploads(list){
  const tokens=[]
  for(const file of list){
   if(send)tokens.push((await ask('POST','uploads.json?filename='+encodeURIComponent(file.filename),await readFile(join(folder,'files',encodeURIComponent(file.id))),file.content_type)).upload.token)
   count.files++
  }
  return tokens.length?{uploads:tokens}:{}
 }
 const words=text=>{if(text.length>longest)throw Object.assign(new Error('One message is longer than a Zendesk comment can be. Copy this conversation by hand.'),{status:400});return text}

 /** What the team must know that no comment says: what is still open, and who really wrote. */
 function openNote(conversation,unnamed,closed){
  const day=taken.taken_at.slice(0,10),lines=[]
  if(closed)lines.push(`Goes on from ticket ${closed}, which is closed.`)
  if(conversation.merged_into)lines.push(`It was merged there into conversation ${conversation.merged_into}.`)
  if(conversation.came_from?.product!=='zendesk'&&conversation.requester?.email&&!conversation.requester.address_proven)lines.push('Nothing in HappyToHelp proved that this person owns the address. Check before you say anything personal.')
  if(conversation.came_from?.product!=='zendesk'&&conversation.requester&&!conversation.requester.email)lines.push('This customer gave no email address, so an answer from here reaches nobody.')
  if(conversation.also_in_it.length)lines.push('Also in this conversation: '+conversation.also_in_it.map(row=>[row.name,row.email].filter(Boolean).map(oneLine).join(' ')).join(', ')+'.')
  for(const asked of conversation.asked_owner??[])if(asked.answer!=='yes_sent')lines.push(`The owner was asked (${oneLine(asked.reason)}) and the answer is ${asked.answer}. The words were: ${oneLine(asked.words)}`)
  for(const fact of conversation.facts??[])if(!fact.told||fact.kind==='promise'||fact.due&&fact.due.slice(0,10)>=day)lines.push(`${oneLine(fact.kind)}${fact.due?', due '+fact.due:''}: ${oneLine(fact.text)}${fact.amount?` (${fact.amount} ${fact.currency})`:''}. Said by ${oneLine(fact.source)} on ${fact.happened_at}.`)
  for(const message of unnamed)lines.push(`The ${message.private?'note':'message'} of ${stamp(message.written_at)} was written by ${writer(message.author)} (${roles[message.author.kind]}).`)
  return lines.length?`Copied from HappyToHelp on ${day}: what no message says. [happytohelp:conversation/${conversation.id}]\n${lines.join('\n')}`.slice(0,longest):null
 }

 /** Every later run finds a copy by its mark. Make sure of it with the first one, before there are many. */
 let found=false
 async function findable(mark,id){
  for(let attempt=1;!found;attempt++){
   found=((await ask('GET','tickets.json?external_id='+encodeURIComponent(mark)))?.tickets??[]).some(row=>row.id===id)
   if(!found&&attempt===6)throw Object.assign(new Error(`Zendesk does not find ticket ${id} by its external_id, so a later run could copy it again. Look at it before you copy more.`),{stop:true})
   if(!found)await wait(attempt*2000)
  }
 }
 async function copy(conversation){
  const mark=conversation.mark,from=conversation.came_from?.product==='zendesk'?String(conversation.came_from.ticket_id):null
  const here=conversation.messages.filter(row=>!row.erased&&row.brought_from?.product!=='zendesk')
  const original=from?(await ask('GET',`tickets/${encodeURIComponent(from)}.json`))?.ticket:null
  const copies=((await ask('GET','tickets.json?external_id='+encodeURIComponent(mark)))?.tickets??[]).filter(row=>row.external_id===mark&&row.status!=='deleted'&&row.id!==original?.id)
  const marked=new Set(),said=[],unsent=new Set()
  for(const ticket of [original,...copies])if(ticket&&ticket.status!=='deleted')for(const comment of await all(ask,`tickets/${ticket.id}/comments.json`,'comments')??[]){const id=markOf(comment);if(id){marked.add(id);if(firstLine(comment)[0].startsWith(notYet))unsent.add(id)}else if(ticket!==original)said.push({at:second(comment.created_at),private:comment.public===false})}
  // A message goes over with its time to the second. Each comment there stands for one message here.
  const missing=here.filter(row=>{
   if(marked.has('message/'+row.id))return false
   const index=said.findIndex(line=>line.at===second(row.written_at)&&line.private===(row.private||row.author.kind==='automatic'&&!row.author.id))
   if(index>=0)said.splice(index,1)
   return index<0
  }).sort((a,b)=>Date.parse(a.written_at)-Date.parse(b.written_at))
  count.already_there+=here.length-missing.length
  count.not_sent_yet+=missing.filter(row=>row.mail).length
  // What became of an answer that was copied before its mail had left. The copy itself is not made again.
  const settled=here.filter(row=>unsent.has('message/'+row.id)&&row.mail?.state!=='waiting'&&!marked.has('mail/'+row.id))
  // Files go on as notes of their own, because Zendesk's import is not known to take them.
  const unfiled=here.filter(row=>row.files.length&&!marked.has('files/'+row.id))
  const files=async id=>{for(const message of unfiled){
   const tokens=await uploads(message.files)
   if(send)await ask('PUT',`tickets/${id}.json`,{ticket:{comment:{body:`Files from HappyToHelp, sent with the ${message.private?'private note':'message'} of ${stamp(message.written_at)}. [happytohelp:files/${message.id}]`,public:false,author_id:me.id,...tokens}}})
  }}
  const open=[...copies,original].filter(row=>row&&!['closed','deleted'].includes(row.status)).sort((a,b)=>b.id-a.id)[0]
  const status=conversation.merged_into?'closed':statuses[conversation.status]
  const author=async message=>message.author.id?customer(message.author):message.author.kind==='customer'?conversation.requester&&customer(conversation.requester):teammate(message.author)
  const tally=message=>{count[message.private?'private_notes':'messages']++}
  const unsentNote=message=>{const [state,meaning]=mailWords[message.mail.state](message.mail);return `${state} ${writer(message.author)} (${roles[message.author.kind]}) wrote this answer in HappyToHelp on ${stamp(message.written_at)}. [happytohelp:message/${message.id}]\n${meaning}\n\n${words(message.text)}`}
  if(!open){
   if(!missing.length)return tickets.push({conversation:conversation.id,ticket:(copies[0]??original)?.id??null,new:false,messages:0})
   quiet('new ticket')
   const requester=conversation.requester?await customer(conversation.requester):me,comments=[],unnamed=[]
   for(const message of missing){
    const by=await author(message),machine=message.author.kind==='automatic'&&!message.author.id
    if((!by&&!machine||message.author.agent)&&!message.mail)unnamed.push(message)
    comments.push({author_id:(by??me).id,value:message.mail?unsentNote(message):machine?`Automatic, ${stamp(message.written_at)}. [happytohelp:message/${message.id}]\n${words(message.text)}`:words(message.text),created_at:stamp(message.written_at),public:!message.private&&!machine&&!message.mail});tally(message)
   }
   const note=marked.has('conversation/'+conversation.id)?null:openNote(conversation,unnamed,original?.id)
   if(note)comments.push({author_id:me.id,value:note,created_at:stamp(taken.taken_at),public:false})
   // A closed ticket takes no more notes, so one with files goes over as solved. Zendesk closes it later by itself.
   const assignee=conversation.assigned_to&&await teammate(conversation.assigned_to),state=status==='closed'&&unfiled.length?'solved':status
   let ticket={id:null}
   if(send){
    ({ticket}=await ask('POST','imports/tickets.json',{ticket:{external_id:mark,...(conversation.subject?{subject:conversation.subject}:{}),requester_id:requester.id,submitter_id:requester.id,status:state,priority:conversation.priority,tags:conversation.tags.map(tag=>tag.trim().replace(/\s+/g,'_')),
     ...(assignee||['solved','closed'].includes(status)?{assignee_id:(assignee??me).id}:{}),created_at:stamp(missing[0].written_at),updated_at:stamp(conversation.updated_at),...(conversation.solved_at&&['solved','closed'].includes(status)?{solved_at:stamp(conversation.solved_at)}:{}),comments}}))
    // The second switch recognises a message by its time, so make sure that Zendesk kept every one.
    const kept=(await all(ask,`tickets/${ticket.id}/comments.json`,'comments')??[]).map(row=>`${second(row.created_at)} ${row.public!==false}`).sort(),given=comments.map(row=>`${second(row.created_at)} ${row.public}`).sort()
    if(JSON.stringify(kept)!==JSON.stringify(given))throw Object.assign(new Error(`Zendesk did not keep the dates or the privacy of the messages on ticket ${ticket.id}. Look at it before you copy more.`),{stop:true})
    await findable(mark,ticket.id)
   }
   await files(ticket.id);count.new_tickets++
   return tickets.push({conversation:conversation.id,ticket:ticket.id,new:true,messages:missing.length,status:state})
  }
  const asked=missing.some(row=>row.author.kind==='customer'&&!row.private),later=conversation.status_changed_here_at&&Date.parse(conversation.status_changed_here_at)>Date.parse(open.updated_at)
  const change=(asked||later)&&status!==open.status&&!(status==='new'||status==='closed'&&open.status==='solved')?{status:status==='closed'?'solved':status,...(['solved','closed'].includes(status)&&!open.assignee_id?{assignee_id:me.id}:{})}
   :asked&&status==='new'&&!['new','open'].includes(open.status)?{status:'open'}:{}
  const note=missing.length&&!marked.has('conversation/'+conversation.id)?openNote(conversation,[],null):null
  if(missing.length||unfiled.length||settled.length||change.status)quiet(change.status==='solved'?'solved':'note')
  const update=ticket=>send?ask('PUT',`tickets/${open.id}.json`,{ticket}):null
  for(const message of missing){
   // Private, whoever wrote it: a public comment on a ticket that exists can be mailed to its customer.
   await update({comment:{body:message.mail?unsentNote(message):`Copied from HappyToHelp. ${writer(message.author)} (${roles[message.author.kind]}) ${message.private?'left a private note':message.author.kind==='customer'?'wrote':'wrote to the customer'} on ${stamp(message.written_at)}. [happytohelp:message/${message.id}]\n${words(message.text)}`,public:false,author_id:me.id}});tally(message)
  }
  for(const message of settled)await update({comment:{body:`The answer of ${stamp(message.written_at)} ${{undefined:'has left HappyToHelp since, so the customer was mailed.',not_sent:'never left HappyToHelp, and it is not tried again.',unknown:'may have left HappyToHelp. Ask the mail provider.'}[message.mail?.state]} [happytohelp:mail/${message.id}]`,public:false,author_id:me.id}})
  await files(open.id)
  if(note)await update({comment:{body:note,public:false,author_id:me.id}})
  if(change.status){await update(change);count.statuses++}
  if(missing.length)count.tickets_added_to++
  tickets.push({conversation:conversation.id,ticket:open.id,new:false,messages:missing.length,...(change.status?{status:change.status}:{})})
 }

 let stopped=false
 for(const conversation of conversations)for(let attempt=1;!stopped;attempt++){
  const before={...count}
  // A cut connection may or may not have written. Asking Zendesk again what it holds settles that before the next try.
  try{await copy(conversation);break}catch(error){
   Object.assign(count,before)
   stopped=!!error.stop
   if(attempt<4&&!stopped&&!(error.status>=400&&error.status<500&&error.status!==409)){await wait(attempt*3000);continue}
   failed.push({conversation:conversation.id,reason:error.message});break
  }
 }
 if(send&&tickets.length)await appendFile(join(folder,'returned.ndjson'),tickets.map(row=>JSON.stringify(row)+'\n').join(''),{mode:0o600})
 console.log(JSON.stringify({sent:send,...(stopped?{stopped:true}:{}),conversations:conversations.length,...count,people_created:created.length,...(inTheWay.size?{switch_off_first:[...inTheWay]}:{}),
  ...(taken.left_out.length?{left_out:taken.left_out}:{}),...(taken.held_mail?{held_mail:taken.held_mail}:{}),failed,tickets},null,2))
 if(failed.length)process.exitCode=1
}
main().catch(error=>{console.error(error.message);process.exitCode=1})
