import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'

// An invented Zendesk account whose people keep working in it, answering at the network edge as the public API documents:
// OAuth for a public client, search, comments and audits in cursor pages, conditional ticket updates. Every person, ticket and
// word is made up. A request that Zendesk is not known to answer fails the assertion and is kept in `unexpected`.

/** What customers of the invented shop ask again and again. `word` stands in the question or answer of this topic only. */
export const TOPICS=[
 ['invoice','Copy of my invoice','Could you send me the invoice for my last order again?','You find every invoice under Orders. Open the order and choose Download invoice.'],
 ['password','Cannot sign in','The password reset mail never arrives.','Please look in your spam folder. The password link works for one hour, and you can ask for a new one on the sign-in page.'],
 ['refund','Where is my refund?','I sent the chair back two weeks ago and see no refund.','A refund reaches your account five working days after we receive the parcel.'],
 ['address','Wrong delivery address','I typed the wrong address. Can you still change it?','We can change the address until the parcel leaves our warehouse. Please send us the right one.'],
 ['damaged','Lamp arrived broken','The lamp arrived damaged, the glass is in pieces.','We are sorry about that. We send a new one today, and you may keep or recycle the damaged lamp.'],
 ['tracking','Tracking does not move','The tracking page has said the same for three days.','The carrier updates tracking only at its depots. If nothing moves within five days we send the order again.'],
 ['voucher','Voucher is refused','The checkout says that my voucher is not valid.','A voucher works once and from 30 euros. Yours needs a basket above that amount.'],
 ['assembly','Missing assembly guide','There was no assembly guide in the box with the shelf.','Every assembly guide is on the product page under Downloads.'],
 ['warranty','How long is the warranty?','How long does the warranty on the desk last?','The warranty on all furniture is three years from the day of delivery.'],
 ['newsletter','Stop the newsletter','Please take me off the newsletter.','You no longer receive the newsletter. A mail that is already on its way may still arrive.'],
 ['cancel','Cancel my order','I want to cancel the order I made this morning.','You can cancel under Orders until the order is packed. Afterwards please refuse the parcel.'],
 ['colour','Other colour','Does the sofa also come in another colour?','The sofa comes in grey, green and sand. We send free colour samples.'],
 ['pickup','Collect it myself','Is pickup at your warehouse possible?','Yes, pickup is possible on weekdays from 9 to 17. Please bring the order number.'],
 ['screws','Screws are missing','Four screws are missing from the bed frame.','We post the missing screws today. They arrive in two working days.'],
 ['installments','Pay in parts','Can I pay for the table in installments?','You can choose three installments at the checkout from 150 euros.'],
 ['business','Order for a company','We want to order for our office. Is there a business account?','Choose Business when you register. You then pay within 14 days after delivery.'],
 ['stock','When is it back?','When is the round mirror back in stock?','It is back in stock at the end of next month. Choose Tell me on its page and we write to you.'],
 ['mattress','Trying the mattress','How long may I try the mattress?','You may try the mattress at home for 100 nights and send it back free of charge.'],
 ['customs','Delivery abroad','Do I pay customs when you send to Norway?','For Norway we pay customs for you. The price at the checkout is final.'],
 ['stain','Cleaning the rug','How do I get a coffee stain out of the wool rug?','Dab the stain with cold water and a little wool soap, and do not rub.'],
].map(([word,subject,question,answer])=>({word,subject,question,answer}))
const first=['Ada','Bruno','Celia','Dario','Edda','Filip','Greta','Hugo','Ines','Jonas','Kaya','Levin','Mara','Nils','Oda','Pavel','Runa','Silas','Tilda','Yaro'],last=['Aldermoor','Birkfeld','Corvane','Dunmere','Eskeland','Farrow','Gildenast','Hollowell','Ivarson','Junker','Kestrow']
export const inventedName=index=>`${first[index%first.length]} ${last[Math.floor(index/first.length)%last.length]}`

export const json=(body,status=200,headers={})=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json',...headers}})
export const iso=ms=>new Date(ms).toISOString().replace(/\.\d+Z$/,'Z')
/** Whole words, as search compares them. */
const wordsOf=text=>text.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
/** What can go wrong between HappyToHelp and a desk, for both played desks. */
export function troubles(){
 let losing=null,failing={times:0},away=false,allowance=null
 const cut=()=>{throw new TypeError('fetch failed')}
 return {
  controls:{
   /** The next write never gets there ('before'), or it lands and nobody hears of it ('after'). */
   loseNextWrite(when='after'){assert.ok(['before','after'].includes(when));losing=when},
   /** The next requests of any kind get this status and do nothing. */
   fail(status,times=1,retryAfter){failing={status,times,retryAfter}},
   down(value=true){away=value},
   /** From here on every answer says how much of `total` requests is left, and costs one. None left: 429. Null ends it. */
   allow(total,left=total,names=['X-RateLimit-Total','X-RateLimit-Remaining']){allowance=total===null?null:{total,left,names}},
   allowance:()=>allowance?.left,
  },
  async through(write,answer){
   if(away)cut()
   if(failing.times>0){failing.times--;return json({error:failing.status===429?'TooManyRequests':'InternalError'},failing.status,failing.retryAfter===undefined?{}:{'Retry-After':String(failing.retryAfter)})}
   if(allowance&&allowance.left--<=0){allowance.left=0;return json({error:'TooManyRequests'},429,{'Retry-After':'34'})}
   const lost=write?losing:null
   if(lost)losing=null
   if(lost==='before')cut()
   const response=await answer()
   if(allowance){response.headers.set(allowance.names[0],String(allowance.total));response.headers.set(allowance.names[1],String(allowance.left))}
   return lost?cut():response
  },
 }
}

const order=['new','open','pending','hold','solved','closed'],minute=60000,day=1440*minute
export function playedZendesk({account='synthetic-kept-desk',clientId='synthetic-desk-client',customers=200,closed=3000,open=12,pending=4,lagMs=0,now=()=>Date.now()}={}){
 const origin=`https://${account}.zendesk.com`,users=new Map(),tickets=new Map(),codes=new Map(),access=new Map(),refresh=new Map(),issued=[],asked=[],unexpected=[],trouble=troubles()
 let userId=9000,ticketId=1000,eventId=500000
 const person=(name,role)=>{const id=++userId;users.set(id,{id,url:`${origin}/api/v2/users/${id}.json`,name,email:`synthetic-${id}@example.test`,role,active:true,verified:true,created_at:iso(now()-900*day),updated_at:iso(now()-900*day)});return id}
 const admin=person('Wanda Ostrander','admin'),agents=[person('Milo Prentiss','agent'),person('Selma Quist','agent')],staff=[admin,...agents]
 const people=Array.from({length:customers},(_,index)=>person(inventedName(index),'end-user'))
 const get=id=>{const entry=tickets.get(Number(id));assert.ok(entry,`ticket ${id} exists`);return entry}
 const comments=entry=>entry.audits.flatMap(audit=>audit.events.filter(event=>event.type==='Comment').map(event=>({...event,audit_id:audit.id,created_at:audit.created_at,via:audit.via,metadata:audit.metadata})))
 /** Everything that happens to a ticket is an audit, and every audit moves `updated_at`, which counts whole seconds. */
 function happens(entry,by,{text,shown=true,status,tag,custom={}},at,seeding=false){
  const {record}=entry,events=[],via={channel:'web',source:{from:{},to:{},rel:null}}
  const change=(field_name,value)=>{events.push({id:++eventId,type:'Change',field_name,value,previous_value:record[field_name]});record[field_name]=value}
  if(text!==undefined)events.push({id:++eventId,type:'Comment',author_id:by,body:text,html_body:`<div class="zd-comment">${text.replace(/[&<>]/g,character=>`&#${character.charCodeAt(0)};`).replaceAll('\n','<br>')}</div>`,plain_body:text,public:shown,attachments:[]})
  if(status&&status!==record.status)change('status',status)
  if(tag)change('tags',[...record.tags,tag])
  const audit={id:++eventId,ticket_id:record.id,created_at:iso(at),author_id:by,metadata:{system:{},custom},events,via}
  entry.audits.push(audit);record.updated_at=iso(at)
  // What the search index holds of the ticket, from when on.
  const before=entry.indexed.at(-1),version={at:seeding?-Infinity:at,status:record.status,updated_at:record.updated_at,words:new Set([...before?.words??wordsOf(record.subject),...wordsOf(text??'')])}
  if(seeding)entry.indexed=[version];else entry.indexed.push(version)
  return audit
 }
 function opens(requester,subject,text,at=now(),seeding=false){
  const id=++ticketId,when=iso(at),entry={indexed:[],audits:[],record:{url:`${origin}/api/v2/tickets/${id}.json`,id,external_id:null,via:{channel:'email',source:{from:{},to:{},rel:null}},created_at:when,updated_at:when,type:null,subject,raw_subject:subject,description:text,priority:null,status:'new',recipient:null,collaborator_ids:[],email_cc_ids:[],follower_ids:[],requester_id:requester,submitter_id:requester,assignee_id:null,organization_id:null,group_id:null,tags:[],custom_fields:[],satisfaction_rating:null,brand_id:null}}
  tickets.set(id,entry);happens(entry,requester,{text},at,seeding);return entry
 }
 {
  const start=now(),asks=index=>{const topic=TOPICS[index%TOPICS.length];return {topic,customer:people[(index*7+Math.floor(index/TOPICS.length))%people.length],text:`Hello,\n${topic.question} My order number is ${40000+index*13}.`}}
  const old=(index,at)=>{const {topic,customer,text}=asks(index),entry=opens(customer,topic.subject,text,at,true);return {entry,topic,customer,agent:staff[index%staff.length]}}
  for(let index=0;index<closed;index++){
   const opened=start-730*day+Math.floor(index*725*day/closed),{entry,topic,customer,agent}=old(index,opened),answered=opened+(20+index*37%600)*minute
   if(index%11===0)happens(entry,agent,{text:'Checked the order before answering.',shown:false},answered-5*minute,true)
   happens(entry,agent,{text:`Hello,\n${topic.answer}`,status:'solved'},answered,true)
   if(index%7===0)happens(entry,customer,{text:'Thank you, that helped.'},answered+90*minute,true)
   // Zendesk closes a solved ticket after some days. The newest are only solved.
   if(index<closed*.95)happens(entry,-1,{status:'closed'},answered+4*day,true)
  }
  for(let index=0;index<pending;index++){
   const at=start-3*day+index*60*minute,{entry,topic,agent}=old(index+5,at)
   happens(entry,agent,{text:`Hello,\n${topic.answer} Did that help?`,status:'pending'},at+45*minute,true)
  }
  for(let index=0;index<open;index++){
   const at=start-Math.floor((open-index)*36*60*minute/open)-30*minute,{entry,topic,customer,agent}=old(index,at)
   // Every third one was answered once and the customer wrote again.
   if(index%3===2){happens(entry,agent,{text:`Hello,\n${topic.answer}`,status:'open'},at+10*minute,true);happens(entry,customer,{text:'Thank you, but that did not work for me. What else can I do?'},at+20*minute,true)}
  }
 }

 const token=(scope,times={})=>{
  const pair={access_token:'played-access-'+randomBytes(24).toString('hex'),refresh_token:'played-refresh-'+randomBytes(24).toString('hex'),token_type:'bearer',scope,expires_in:times.expires_in??172800,refresh_token_expires_in:times.refresh_token_expires_in??7776000}
  access.set(pair.access_token,{scope,until:now()+pair.expires_in*1000,refresh:pair.refresh_token});refresh.set(pair.refresh_token,{scope,until:now()+pair.refresh_token_expires_in*1000,access:pair.access_token})
  issued.push(pair.access_token,pair.refresh_token);return pair
 }
 const missing=()=>json({error:'RecordNotFound',description:'Not found'},404)
 const invalid=(field,description)=>json({error:'RecordInvalid',description:'Record validation errors',details:{[field]:[{description}]}},422)

 async function signIn(request){
  const body=await request.json(),no=description=>json({error:'invalid_grant',error_description:description},400)
  assert.ok(!('client_secret' in body),'a public client has no secret')
  if(body.client_id!==clientId)return json({error:'invalid_client',error_description:'No such client.'},401)
  if(body.expires_in!==undefined&&!(body.expires_in>=300&&body.expires_in<=172800)||body.refresh_token_expires_in!==undefined&&!(body.refresh_token_expires_in>=604800&&body.refresh_token_expires_in<=7776000))return json({error:'invalid_request'},400)
  if(body.grant_type==='authorization_code'){
   const given=codes.get(body.code);codes.delete(body.code)
   if(!given||given.until<now()||body.redirect_uri!==given.redirect_uri)return no('The code is not valid.')
   if(createHash('sha256').update(String(body.code_verifier)).digest('base64url')!==given.challenge)return no('The verifier does not match.')
   return json(token(given.scope,body))
  }
  assert.equal(body.grant_type,'refresh_token')
  const held=refresh.get(body.refresh_token)
  if(!held||held.until<now())return no('The refresh token is not valid.')
  if(body.scope&&body.scope.split(' ').some(scope=>!held.scope.split(' ').includes(scope)))return json({error:'invalid_scope'},400)
  // The old pair stops at once.
  refresh.delete(body.refresh_token);access.delete(held.access)
  return json(token(held.scope,body))
 }
 function search(params){
  const words=[],limits=[],owners=[],size=Number(params.get('per_page')??100),page=Number(params.get('page')??1),terms=params.get('query').trim().split(/\s+/)
  assert.ok(size>=1&&size<=100,'per_page is 1 to 100');assert.ok(terms.includes('type:ticket'),'the search asks for tickets')
  for(const term of terms){
   if(term==='type:ticket')continue
   const status=term.match(/^status([<>:])(\w+)$/)
   if(status){const at=order.indexOf(status[2]);assert.ok(at>=0,term);limits.push(row=>{const its=order.indexOf(row.status);return status[1]==='<'?its<at:status[1]==='>'?its>at:its===at});continue}
   const requester=term.match(/^requester:(\d+)$/)
   if(requester){owners.push(Number(requester[1]));continue}
   assert.ok(!/[:<>"*]|^-/.test(term),`${term} means something to Zendesk's search that is not played here`)
   words.push(...wordsOf(term))
  }
  if(size*page>1000)return json({error:'invalid',description:'Invalid search: Requested response size was greater than Search Response Limits'},422)
  const until=now()-lagMs,found=[...tickets.values()].map(entry=>({entry,row:entry.indexed.findLast(version=>version.at<=until)})).filter(({entry,row})=>row&&owners.every(id=>id===entry.record.requester_id)&&limits.every(fits=>fits(row))&&words.every(word=>row.words.has(word)))
  if(params.has('sort_by')){
   assert.ok(['updated_at','created_at'].includes(params.get('sort_by')));const way=params.get('sort_order')==='asc'?1:-1,at=({entry,row})=>params.get('sort_by')==='updated_at'?row.updated_at:entry.record.created_at
   found.sort((a,b)=>way*(at(a).localeCompare(at(b))||a.entry.record.id-b.entry.record.id))
  }
  return json({results:found.slice(size*(page-1),size*page).map(({entry,row})=>({...entry.record,status:row.status,updated_at:row.updated_at,result_type:'ticket'})),facets:null,next_page:null,previous_page:null,count:found.length})
 }
 async function update(entry,request,by){
  const {ticket,...rest}=await request.json(),{comment,metadata,safe_update,updated_stamp,status,...other}=ticket,{body,public:shown=true,author_id=by,...more}=comment??{}
  assert.deepEqual([rest,other,more],[{},{},{}],'only the reply and its chosen status may change')
  if(entry.record.status==='closed')return invalid('status','Status: closed prevents ticket update')
  assert.equal(safe_update,true)
  if(status!==undefined)assert.ok(['pending','solved','open'].includes(status))
  if(!comment)assert.deepEqual([status,metadata],['open',undefined])
  if(!shown)assert.equal(status,undefined)
  if(comment&&(typeof body!=='string'||!body.trim()))return invalid('base','Comment: cannot be blank')
  if(!users.has(author_id))return invalid('comment','Author: is invalid')
  if(safe_update){
   assert.ok(Number.isFinite(Date.parse(updated_stamp)),'safe_update names the updated_stamp')
   if(Date.parse(entry.record.updated_at)>Date.parse(updated_stamp))return json({error:'UpdateConflict',description:'Safe Update prevented the update due to outdated ticket data. Please fetch the latest ticket data and try again.'},409)
  }
  const audit=happens(entry,author_id,{text:body,shown,status:status??(shown&&entry.record.status==='new'?'open':undefined),custom:metadata??{}},now())
  return json({ticket:entry.record,audit})
 }
 async function route(request,url){
  const {method}=request,path=url.pathname,params=url.searchParams
  if(path==='/oauth/tokens'){assert.equal(method,'POST');return signIn(request)}
  const bearer=request.headers.get('Authorization')?.replace(/^Bearer /,''),held=access.get(bearer)
  if(!held||held.until<now())return json({error:'invalid_token',error_description:'The access token provided is expired, revoked, malformed or invalid for other reasons.'},401)
  if(path==='/api/v2/oauth/tokens/current.json'){assert.equal(method,'DELETE');access.delete(bearer);refresh.delete(held.refresh);return new Response(null,{status:204})}
  const single=path.match(/^\/api\/v2\/tickets\/(\d+)(?:\/(comments|audits))?\.json$/),entry=single&&tickets.get(Number(single[1]))
  const writes=method==='PUT'&&single&&!single[2]
  assert.ok(method==='GET'||writes,`${method} ${path} is played`)
  if(!held.scope.split(' ').some(scope=>scope===(writes?'tickets:write':'read')||writes&&scope==='write'))return json({error:'Forbidden',description:`You do not have access to this page. Missing scope: ${writes?'tickets:write':'read'}`},403)
  const takes=(...names)=>{for(const name of params.keys())assert.ok(names.includes(name),`${path} is asked with ${name}`)}
  const page=(key,rows,beside=()=>({}))=>{
   const size=Number(params.get('page[size]')??100),after=params.get('page[after]');assert.ok(size>=1&&size<=100,'page[size] is 1 to 100')
   const from=after?rows.findIndex(row=>String(row.id)===Buffer.from(after,'base64url').toString())+1:0,shown=rows.slice(from,from+size),more=from+size<rows.length
   assert.ok(!after||from,'a cursor that Zendesk gave')
   return json({[key]:shown,...beside(shown),meta:{has_more:more,after_cursor:shown.length?Buffer.from(String(shown.at(-1).id)).toString('base64url'):null,before_cursor:null},links:{next:null,prev:null}})
  }
  const sorted=rows=>{const sort=params.get('sort')??'created_at';assert.ok(['created_at','-created_at'].includes(sort));return rows.sort((a,b)=>(sort==='created_at'?1:-1)*(a.created_at.localeCompare(b.created_at)||a.id-b.id))}
  const beside=ids=>[...new Set(ids)].filter(id=>users.has(id)).map(id=>users.get(id))
  if(single){
   if(writes){takes();return entry?update(entry,request,admin):missing()}
   if(!single[2]){takes('include');return entry?json({ticket:entry.record,...(params.get('include')==='users'?{users:beside([entry.record.requester_id,entry.record.submitter_id])}:{})}):missing()}
   if(single[2]==='audits'){takes('sort','page[size]','page[after]');return entry?page('audits',sorted([...entry.audits])):missing()}
   takes('include','sort','page[size]','page[after]')
   return entry?page('comments',sorted(comments(entry)),shown=>params.get('include')==='users'?{users:beside(shown.map(row=>row.author_id))}:{}):missing()
  }
  if(path==='/api/v2/search.json'){takes('query','sort_by','sort_order','per_page','page');return search(params)}
  if(path==='/api/v2/tickets.json'){
   // The list of tickets, which is not the search and does not wait for its index. Closed ones leave it only when Zendesk archives them.
   takes('sort','page[size]','page[after]','include');assert.equal(params.get('sort'),'-updated_at');const rows=[...tickets.values()].sort((a,b)=>b.record.updated_at.localeCompare(a.record.updated_at)||b.record.id-a.record.id)
   return page('tickets',rows.map(({record})=>record),shown=>params.get('include')==='metric_sets'?{metric_sets:shown.map(({id})=>({id:id+700000,ticket_id:id,replies:comments(tickets.get(id)).filter(row=>row.public&&staff.includes(row.author_id)).length}))}:{})
  }
  if(path==='/api/v2/tickets/show_many.json'){
   takes('ids');const ids=params.get('ids').split(',').map(Number);assert.ok(ids.length<=100&&ids.every(Number.isInteger),'at most 100 ids')
   const rows=ids.filter(id=>tickets.has(id)).map(id=>tickets.get(id).record);return json({tickets:rows,next_page:null,previous_page:null,count:rows.length})
  }
  if(path==='/api/v2/ticket_metrics.json'){
   takes('page[size]','page[after]')
   const size=Number(params.get('page[size]')??100),all=[...tickets.values()].reverse(),metric=entry=>{
    const {id,created_at}=entry.record,answer=comments(entry).find(row=>row.public&&staff.includes(row.author_id)),calendar=answer?Math.round((Date.parse(answer.created_at)-Date.parse(created_at))/minute):null
    // Business hours are a third of the day here, so that nobody can take one for the other.
    return {id:id+700000,ticket_id:id,created_at,updated_at:entry.record.updated_at,reopens:0,replies:comments(entry).filter(row=>row.public&&staff.includes(row.author_id)).length,reply_time_in_minutes:{calendar,business:answer?Math.round(calendar/3):null}}
   }
   // Only as many as one page can show are worked out.
   return page('ticket_metrics',(params.has('page[after]')?all:all.slice(0,size+1)).map(metric))
  }
  if(path==='/api/v2/users/me.json'){takes();return json({user:users.get(admin)})}
  if(path==='/api/v2/users.json'){takes('role[]','page[size]','page[after]');const roles=params.getAll('role[]');return page('users',[...users.values()].filter(user=>!roles.length||roles.includes(user.role)))}
  assert.fail(`${path} is played`)
 }

 const desk={
  account,origin,asked,unexpected,staff:staff.map(id=>({id,name:users.get(id).name,role:users.get(id).role})),
  /** How long search needs to notice a change. */
  get lagMs(){return lagMs},set lagMs(value){lagMs=value},
  /** The person at Zendesk agrees. Returns what Zendesk puts on the address it sends the browser back to. */
  consent(authorizeUrl){
   const url=new URL(authorizeUrl),p=url.searchParams
   assert.equal(url.origin+url.pathname,origin+'/oauth/authorizations/new');assert.equal(p.get('response_type'),'code');assert.equal(p.get('client_id'),clientId)
   assert.equal(p.get('scope'),'read tickets:write');assert.equal(p.get('code_challenge_method'),'S256');assert.match(p.get('code_challenge')??'',/^[\w-]{43}$/);assert.ok(p.get('state'),'a state')
   const back=new URL(p.get('redirect_uri'));assert.equal(back.protocol,'https:');assert.equal(back.search+back.hash,'')
   const code='played-code-'+randomBytes(24).toString('hex');codes.set(code,{challenge:p.get('code_challenge'),redirect_uri:p.get('redirect_uri'),scope:p.get('scope'),until:now()+2*minute})
   return {code,state:p.get('state')}
  },
  async answers(request){
   const url=new URL(request.url),single=url.pathname.match(/^\/api\/v2\/tickets\/(\d+)/),reads=/\/comments\.json$/.test(url.pathname)
   const ticketIds=single?[Number(single[1])]:(url.searchParams.get('ids')??'').split(',').filter(Boolean).map(Number)
   const entry={method:request.method,path:url.pathname,query:Object.fromEntries(url.searchParams),ticketIds};asked.push(entry)
   // What the ticket was when its words were read, kept out of sight of a comparison.
   if(reads)Object.defineProperty(entry,'finished',{value:['solved','closed'].includes(tickets.get(ticketIds[0])?.record.status)})
   try{assert.equal(url.origin,origin);return await trouble.through(request.method==='PUT',()=>route(request,url))}
   catch(error){if(!(error instanceof TypeError&&error.message==='fetch failed'))unexpected.push(error.message);throw error}
  },
  ...trouble.controls,
  /** A token pair without the consent page, for example `grant('read')`. */
  grant:(scope='read tickets:write')=>token(scope),
  /** Zendesk no longer accepts any key it gave. */
  signsOut(){access.clear();refresh.clear()},
  /** Every token ever given, to look for where none may be. */
  secrets:()=>[...issued],
  /** A customer opens a ticket. Returns its number. */
  customerOpens:(subject,text,customer=people[0])=>opens(customer,subject,text).record.id,
  /** A message opens a pending or solved ticket again. A closed one takes no more. */
  customerWrites(id,text){const entry=get(id),{status,requester_id}=entry.record;assert.notEqual(status,'closed');happens(entry,requester_id,{text,status:status==='new'?'new':'open'},now())},
  /** The same, and `updated_at` stays as it was. Nothing says that Zendesk does this. */
  customerWritesUnmoved(id,text){const entry=get(id),{updated_at}=entry.record;desk.customerWrites(id,text);entry.record.updated_at=entry.indexed.at(-1).updated_at=updated_at},
  staffAnswers(id,text,{public:shown=true,author=agents[0],solve=false}={}){const entry=get(id),{status}=entry.record;assert.notEqual(status,'closed');assert.ok(staff.includes(Number(author)),'one of the staff');happens(entry,Number(author),{text,shown,status:solve?'solved':shown&&status==='new'?'open':status},now())},
  /** Somebody there changes the status and writes nothing. */
  sets(id,status){assert.ok(order.includes(status));happens(get(id),agents[0],{status},now())},
  solve:id=>desk.sets(id,'solved'),
  /** Something about the ticket changes that nobody wrote. */
  tag(id,tag='played'){happens(get(id),agents[0],{tag},now()+1000)},
  deletes(id){get(id);tickets.delete(Number(id))},
  /** The numbers of the tickets with one of these statuses, oldest first. */
  numbers:(...statuses)=>[...tickets.values()].filter(({record})=>statuses.includes(record.status)).map(({record})=>record.id),
  ticket(id){const entry=get(id),{subject,status,created_at,updated_at,requester_id,tags}=entry.record;return {id:Number(id),subject,status,created_at,updated_at,tags:[...tags],customer:{name:users.get(requester_id).name,email:users.get(requester_id).email},comments:comments(entry).map(row=>({id:row.id,public:row.public,author:users.get(row.author_id).name,role:users.get(row.author_id).role,text:row.body,at:row.created_at,custom:row.metadata.custom}))}},
  /** The tickets whose words were asked for, and those of them that were solved or closed at that moment. */
  readTickets:()=>new Set(asked.filter(row=>'finished' in row).flatMap(row=>row.ticketIds)),
  readClosed:()=>new Set(asked.filter(row=>row.finished).flatMap(row=>row.ticketIds)),
  reset(){asked.length=0;unexpected.length=0},
 }
 return desk
}
