import {mkdir,writeFile} from 'node:fs/promises'
import {articles,company,events,macro,people,staff} from './story.mjs'
import {london} from './times.mjs'

// Writes the histories: `node switch-key/make.mjs`. The same input gives the same bytes.
const root=new URL('./history/',import.meta.url),day=86_400_000
const utc=ms=>new Date(ms).toISOString().replace('.000Z','Z')
const zoned=stamp=>{const ms=london(stamp),ahead=Date.parse(stamp.replace(' ','T')+'Z')-ms;return stamp.replace(' ','T')+':00'+(ahead?'+01:00':'+00:00')}
const names={...people,...staff},number=Object.fromEntries(Object.keys(names).map((who,index)=>[who,(who in staff?9000:9100)+index]))
const written=event=>event.below_quote?`On Wed, 28 Oct 2026 at 09:40, ${company.name} <${company.help}> wrote:\n> ${event.below_quote}\n\n${event.text}`:event.text
const lines=rows=>rows.map(row=>JSON.stringify(row)).join('\n')+'\n'
const pretty=value=>JSON.stringify(value,null,1)+'\n'

/** The plain form. It says what was written and done and nothing about what is hard in it. */
export function neutral(list){
 return {company:{...company,note:'Times carry their zone. billing@ is forwarded to help@.'},
  staff:Object.entries(staff).map(([id,[name,email,role]])=>({id,name,email,role})),
  customers:Object.entries(people).filter(([id])=>list.some(event=>event.who===id)).map(([id,[name,email]])=>({id,name,email})),
  articles:articles.map(({slug,title,content})=>({slug,title,content,since:'2026-01-10T09:00:00+00:00'})),
  events:list.map(event=>{
   const ticket=event.t??event.tickets??null,row={id:event.id,at:zoned(event.at)}
   if(event.kind==='ask')return {...row,what:'customer_message',by:event.who,channel:event.via??'email',ticket:event.twin?[event.t,event.twin]:ticket,
    ...(event.via?{}:{to:event.to==='both'?[company.help,company.billing]:[event.to==='billing'?company.billing:company.help]}),
    ...(event.subject?{subject:event.subject}:{}),text:written(event),...(event.headers?{headers:event.headers}:{}),...(event.follows?{follows_ticket:event.follows}:{}),...(event.suspended?{filed_as:'spam'}:{})}
   if(event.kind==='answer')return {...row,what:'public_answer',by:event.who,ticket,text:event.text,ticket_then:event.status}
   if(event.kind==='macro')return {...row,what:'public_answer_to_many',by:event.who,tickets:event.tickets,macro:macro.title,text:event.text,ticket_then:event.status}
   if(event.kind==='note')return {...row,what:'private_note',by:event.who,ticket,text:event.text,...(event.status?{ticket_then:event.status}:{})}
   if(event.kind==='status')return {...row,what:'status',by:event.who,ticket,ticket_then:event.status}
   if(event.kind==='merge')return {...row,what:'merge',by:event.who,ticket,into:event.into}
   return {...row,what:'article_changed',by:event.who,slug:event.slug,text:event.text}
  })}
}

/** The same events as Zendesk gives them: the account's JSON export, and answers of its API for what the export leaves out. */
export function zendesk(list){
 const tickets=new Map(),audits=[],suspended=[],end=london(company.to+' 18:00'),group=700
 let comment=800000,audit=600000
 const via=(channel,from={},to={},rel=null)=>({channel,source:{from,to,rel}})
 const mailVia=(who,to)=>via('email',{address:names[who][1],name:names[who][0]},{address:to,name:company.name})
 const record=(ticket,ms,author,source,changes)=>audits.push({id:++audit,ticket_id:ticket.id,created_at:utc(ms),author_id:author,via:source,metadata:{system:{},custom:{}},
  events:changes.map(change=>({id:++audit,...change}))})
 const say=(ticket,ms,who,text,open,source,changes=[])=>{
  const row={id:++comment,type:'Comment',author_id:number[who],body:text,html_body:`<div class="zd-comment" dir="auto">${text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>')}</div>`,plain_body:text,public:open,attachments:[],created_at:utc(ms)}
  ticket.comments.push({...row,via:source,metadata:{system:{},custom:{}}});ticket.updated_at=utc(ms)
  record(ticket,ms,number[who],source,[{type:'Comment',author_id:number[who],body:text,public:open},...changes])
 }
 const change=(ticket,status,ms)=>{if(!status||ticket.status===status)return [];const previous=ticket.status;ticket.status=status;ticket.solved=status==='solved'?ms:undefined;ticket.updated_at=utc(ms);return [{type:'Change',field_name:'status',value:status,previous_value:previous}]}
 const auto={channel:'rule',source:{from:{id:3001,title:'Notify requester and CCs of received request'},to:{},rel:'trigger'}}
 const open=(id,event,ms,to)=>{
  const chat=event.via==='chat',source=event.follows?via('email',{ticket_id:event.follows,subject:tickets.get(event.follows).subject,channel:'email'},{address:to,name:company.name},'follow_up'):chat?via('chat'):mailVia(event.who,to)
  const subject=event.subject||(event.follows?tickets.get(event.follows).subject:`Chat with ${names[event.who][0]}`)
  const ticket={id,url:`https://quillmoor.example.com/api/v2/tickets/${id}.json`,external_id:null,created_at:utc(ms),updated_at:utc(ms),type:'question',subject,raw_subject:subject,description:written(event),priority:'normal',status:'new',
   recipient:chat?null:to,requester_id:number[event.who],submitter_id:number[event.who],assignee_id:null,organization_id:null,group_id:group,collaborator_ids:[],follower_ids:[],email_cc_ids:[],problem_id:null,has_incidents:false,is_public:true,due_at:null,
   tags:[],custom_fields:[],satisfaction_rating:{score:'unoffered'},followup_ids:[],brand_id:1,allow_channelback:false,allow_attachments:true,via:source,comments:[]}
  tickets.set(id,ticket)
  if(event.follows)tickets.get(event.follows).followup_ids.push(id)
  say(ticket,ms,event.who,written(event),true,source,[...['subject','status','priority'].map(field=>({type:'Create',field_name:field,value:ticket[field]})),{type:'Create',field_name:'requester_id',value:String(ticket.requester_id)},
   {type:'Notification',via:auto,subject:`[Request received]`,body:`Your request (${id}) has been received and is being reviewed by our support staff.`,recipients:[ticket.requester_id]}])
 }
 const settle=until=>{for(const ticket of tickets.values())if(ticket.status==='solved'&&ticket.solved+4*day<=until){const at=ticket.solved+4*day;ticket.status='closed';ticket.updated_at=utc(at)
  record(ticket,at,-1,{channel:'rule',source:{from:{id:3002,title:'Close ticket 4 days after status is set to solved'},to:{},rel:'automation'}},[{type:'Change',field_name:'status',value:'closed',previous_value:'solved'}])}}
 for(const event of list){
  const ms=london(event.at),web=via('web')
  settle(ms)
  if(event.kind==='article')continue
  if(event.suspended){suspended.push({id:880000+suspended.length,url:`https://quillmoor.example.com/api/v2/suspended_tickets/${880000+suspended.length}.json`,author:{id:null,name:names[event.who][0],email:names[event.who][1]},subject:event.subject,content:event.text,cause:event.suspended,cause_id:0,message_id:`<${event.id}@mail.example.com>`,ticket_id:null,recipient:company.help,created_at:utc(ms),updated_at:utc(ms),attachments:[],via:mailVia(event.who,company.help),brand_id:1});continue}
  if(event.kind==='ask'){
   const to=event.to==='billing'?company.billing:company.help
   if(tickets.has(event.t)){const ticket=tickets.get(event.t);say(ticket,ms,event.who,written(event),true,mailVia(event.who,to),change(ticket,['new','open'].includes(ticket.status)?null:'open',ms))}
   else{open(event.t,event,ms,to);if(event.twin)open(event.twin,event,ms,company.billing)}
   continue
  }
  const act=(id,text,isPublic,source=web)=>{const ticket=tickets.get(id),changes=[]
   if(!ticket.assignee_id){ticket.assignee_id=number[event.who];changes.push({type:'Change',field_name:'assignee_id',value:String(number[event.who]),previous_value:null})}
   changes.push(...change(ticket,event.status,ms))
   if(isPublic&&text)changes.push({type:'Notification',via:{channel:'rule',source:{from:{id:3003,title:'Notify requester and CCs of comment update'},to:{},rel:'trigger'}},subject:`[${company.name}] Re: ${ticket.subject}`,body:text,recipients:[ticket.requester_id]})
   if(text)say(ticket,ms,event.who,text,isPublic,source,changes);else record(ticket,ms,number[event.who],source,changes)}
  if(event.kind==='answer')act(event.t,event.text,true)
  else if(event.kind==='macro')for(const id of event.tickets)act(id,event.text,true)
  else if(event.kind==='note')act(event.t,event.text,false)
  else if(event.kind==='status')act(event.t,null,false)
  else if(event.kind==='merge'){
   const from=tickets.get(event.t),into=tickets.get(event.into),merged=via('web',{ticket_id:from.id,subject:from.subject},{},'merge')
   say(from,ms,event.who,`This request was closed and merged into request #${into.id} "${into.subject}".`,false,web,change(from,'closed',ms));from.tags.push('closed_by_merge')
   say(into,ms,event.who,`Request #${from.id} "${from.subject}" was closed and merged into this request. Last comment in request #${from.id}:\n\n${from.description}`,false,merged)
  }
 }
 settle(end)
 const shown=[...tickets.values()].map(({solved,...ticket})=>({...ticket,comments:ticket.comments.map(({html_body,plain_body,metadata,...row})=>row)}))
 const created='2026-01-10T09:00:00Z',seen=Object.keys(names).filter(who=>who in staff||[...tickets.values()].some(ticket=>ticket.comments.some(row=>row.author_id===number[who])))
 const users=seen.map(who=>({id:number[who],name:names[who][0],email:names[who][1],role:who==='wren'?'admin':who in staff?'agent':'end-user',active:who!=='rosalind'||!list.some(event=>event.id==='e53'),verified:true,suspended:false,locale:who==='rafael'?'es':who==='anke'?'de':'en-GB',iana_time_zone:company.timezone,organization_id:null,tags:[],created_at:created,updated_at:who==='rosalind'&&list.some(event=>event.id==='e53')?'2026-10-21T08:30:00Z':created}))
 const page=rows=>({...rows,next_page:null,previous_page:null,count:Object.values(rows)[0].length})
 return {'users.ndjson':lines(users.map(user=>({user}))),'tickets.ndjson':lines(shown.map(ticket=>({ticket}))),
  'ticket_audits.ndjson':lines(audits.map(row=>({audit:row}))),'suspended_tickets.json':pretty(page({suspended_tickets:suspended})),
  'groups.json':pretty(page({groups:[{id:group,name:'Support',is_public:true,default:true,deleted:false,created_at:created,updated_at:created}]})),
  'macros.json':pretty(page({macros:[{id:61,title:macro.title,active:true,restriction:null,actions:[{field:'comment_value',value:macro.text},{field:'comment_mode_is_public',value:'true'},{field:'status',value:'solved'}],created_at:'2026-10-21T13:28:00Z',updated_at:'2026-10-21T13:28:00Z'}]})),
  'articles.json':pretty(page({articles:articles.map(({slug,title,content,changed},index)=>({id:91+index,title,body:`<p>${changed?.content??content}</p>`,locale:'en-gb',source_locale:'en-gb',draft:false,position:index,section_id:81,user_segment_id:null,created_at:created,updated_at:changed?utc(london(changed.at)):created}))})),tickets:shown,users}
}

/** A tickets list without a column, with a line twice and with times that name no zone. */
function broken(){
 const list=events.filter(({t})=>[201,202,204,205].includes(t)),{tickets,users}=zendesk(list),plain=neutral(list),local=value=>new Date(value).toLocaleString('sv',{timeZone:company.timezone})
 const cell=value=>/[",\n]/.test(String(value))?`"${String(value).replaceAll('"','""')}"`:String(value??'')
 // The order of a Zendesk list export; "Requester email" and the text are what such a list never had.
 const rows=tickets.map(({id,subject,status,requester_id,assignee_id,created_at,updated_at})=>[id,subject,status,users.find(({id})=>id===requester_id).name,users.find(({id})=>id===assignee_id)?.name,local(created_at),local(updated_at)])
 const csv=[['Id','Subject','Status','Requester','Assignee','Requested','Updated'],...rows,rows[1]].map(row=>row.map(cell).join(',')).join('\n')+'\n'
 const bare=tickets.map(ticket=>structuredClone(ticket)),strip=value=>local(value)
 for(const ticket of bare){ticket.created_at=strip(ticket.created_at);ticket.updated_at=strip(ticket.updated_at);for(const row of ticket.comments)row.created_at=strip(row.created_at)}
 delete bare[2].comments;delete bare[3].requester_id
 const told=plain.events.map(({at,...event})=>({...event,at:at.slice(0,19)}))
 delete told[2].by;delete told[4].at
 return {'list.csv':csv,'users.ndjson':lines(users.map(user=>({user}))),'tickets.ndjson':lines([bare[0],bare[1],bare[1],bare[2],bare[3]].map(ticket=>({ticket}))),'neutral.json':pretty({...plain,company:{name:company.name},events:[told[0],told[1],told[1],...told.slice(2)]})}
}
async function save(folder,files){
 await mkdir(new URL(folder+'/',root),{recursive:true})
 for(const [name,body] of Object.entries(files))if(typeof body==='string')await writeFile(new URL(`${folder}/${name}`,root),body)
}
if(process.argv[1]===new URL(import.meta.url).pathname){
 const ordered=[...events].sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id)),two=ordered.filter(({id})=>['e05','e06'].includes(id))
 const compact=value=>pretty(value).replace(/\n {3}"/g,' "').replace(/\n {2}}/g,'}')
 await save('main/zendesk',zendesk(ordered));await save('main',{'neutral.json':compact(neutral(ordered))})
 await save('nearly-empty/zendesk',zendesk(two));await save('nearly-empty',{'neutral.json':compact(neutral(two))})
 await save('broken',broken())
 console.log(ordered.length+' events written')
}
