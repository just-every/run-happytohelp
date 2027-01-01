import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {inventedName,iso,json,TOPICS,troubles} from './played-zendesk.mjs'

// A small invented Freshdesk account, answering at the network edge what API v2 documents for the calls HappyToHelp makes. It refuses by the
// role of the key's owner: its reference keeps every Agent API but agents/me for administrators, and lets nobody use the API for what
// their role may not do. On who may delete a note, or write in another agent's name, the reference is silent: here a plain agent may be refused both.
const minute=60000,day=1440*minute,numbers={open:2,pending:3,resolved:4,closed:5}
const plain=html=>html.replace(/<br\s*\/?>/g,'\n').replace(/<[^>]*>/g,'').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')
export function playedFreshdesk({account='synthetic-fresh',customers=20,closed=60,open=6,lagMs=0,extraAgents=[],now=()=>Date.now()}={}){
 const origin=`https://${account}.freshdesk.com`,[key,adminKey]=['plain','admin'].map(kind=>`played-${kind}-`+randomBytes(12).toString('hex')),people=new Map(),tickets=new Map(),asked=[],unexpected=[],trouble=troubles()
 let personId=43000000100,itemId=43000900000
 const person=(name,agent)=>{const id=++personId;people.set(id,{id,name,email:`synthetic-${id}@example.test`,agent});return id}
 const agents=[person('Wanda Ostrander',true),person('Milo Prentiss',true),...extraAgents.map(name=>person(name,true))],contacts=Array.from({length:customers},(_,index)=>person(inventedName(index),false))
 const owners=new Map([[key,agents[0]],[adminKey,agents[1]]]),may={reply:true,delete:true},denied=()=>json({code:'access_denied',message:'You are not authorized to perform this action.'},403)
 /** Tickets of a group that the plain agent is not in. */
 const elsewhere=new Set(),deactivated=new Set(),notify=new Map()
 const get=id=>{const entry=tickets.get(Number(id));assert.ok(entry,`ticket ${id} exists`);return entry}
 function writes(entry,by,html,{shown=true,status}={},at=now()){
  const incoming=!people.get(by).agent,item={id:++itemId,ticket_id:entry.record.id,user_id:by,body:html,body_text:plain(html),incoming,private:!shown,source:shown?0:2,created_at:iso(at),updated_at:iso(at),last_edited_at:null,last_edited_user_id:null,attachments:[]}
  entry.items.push(item);entry.record.updated_at=item.updated_at
  if(status)entry.record.status=status
  indexes(entry,at)
  if(!incoming&&shown)entry.stats.first_responded_at??=item.created_at
  return item
 }
 /** The search learns of a change `lagMs` later. The list of tickets does not wait for it. */
 const indexes=(entry,at)=>entry.indexed.push({at,status:entry.record.status,updated_at:entry.record.updated_at})
 function opens(requester,subject,text,at=now()){
  const id=tickets.size+1
  tickets.set(id,{indexed:[],items:[],stats:{first_responded_at:null},text,record:{id,subject,status:numbers.open,priority:1,source:1,cc_emails:[],reply_cc_emails:[],requester_id:requester,responder_id:null,spam:false,created_at:iso(at),updated_at:iso(at),tags:[],custom_fields:{}}})
  indexes(tickets.get(id),at);return tickets.get(id)
 }
 for(let index=0,start=now();index<closed+open;index++){
  const topic=TOPICS[index%TOPICS.length],waits=index>=closed,at=waits?start-(closed+open-index)*60*minute:start-80*day+Math.floor(index*75*day/closed)
  const entry=opens(contacts[index%contacts.length],topic.subject,`${topic.question} My order number is ${40000+index*13}.`,at)
  if(!waits)writes(entry,agents[index%2],topic.answer,{status:index%2?numbers.closed:numbers.resolved},at+(20+index*37%600)*minute)
 }
 const whole=({record,text})=>({...record,description:text,description_text:text})
 const requester=({requester_id})=>{const {id,name,email}=people.get(requester_id);return {id,name,email,mobile:null,phone:null}}
 const agent=id=>{const {name,email}=people.get(id);return {id,available:true,occasional:false,ticket_scope:1,type:'support_agent',contact:{name,email,active:true}}}

 async function route(request,url){
  const {method}=request,path=url.pathname.replace(/^\/api\/v2\//,''),params=url.searchParams,takes=(...names)=>{for(const name of params.keys())assert.ok(names.includes(name),`${path} is asked with ${name}`)}
  const me=[...owners].find(([own])=>request.headers.get('Authorization')==='Basic '+btoa(own+':X'))?.[1],admin=me===agents[1],seen=()=>[...tickets.values()].filter(({record})=>admin||!elsewhere.has(record.id))
  if(!me)return json({code:'invalid_credentials',message:'You have to be logged in to perform this action.'},401)
  const page=(rows,most)=>{const size=Number(params.get('per_page')??30),from=(Number(params.get('page')??1)-1)*size;assert.ok(size>=1&&size<=most,`per_page is 1 to ${most}`);return json(rows.slice(from,from+size))}
  const note=path.match(/^conversations\/(\d+)$/)
  if(note){
   assert.equal(method,'DELETE');const entry=[...tickets.values()].find(({items})=>items.some(item=>item.id===Number(note[1])))
   if(!entry)return new Response(null,{status:404})
   const at=entry.items.findIndex(item=>item.id===Number(note[1]));assert.ok(entry.items[at].private&&entry.items[at].user_id===me,'only a private note of the connected account is taken away')
   if(!admin&&!may.delete)return denied()
   entry.items.splice(at,1);entry.record.updated_at=iso(now());return new Response(null,{status:204})
  }
  const single=path.match(/^tickets\/(\d+)(?:\/(conversations|notes|reply))?$/)
  if(single){
   const entry=tickets.get(Number(single[1])),writing=['notes','reply'].includes(single[2])
   const updating=!single[2]&&method==='PUT'
   assert.equal(method,writing?'POST':updating?'PUT':'GET')
   if(!entry)return new Response(null,{status:404})
   if(!admin&&elsewhere.has(entry.record.id))return denied()
   if(updating){
    takes()
    const {status,...other}=await request.json()
    assert.deepEqual(other,{})
    assert.ok([numbers.open,numbers.pending,numbers.resolved].includes(status))
    Object.assign(entry.record,{status,updated_at:iso(now())});indexes(entry,now())
    return json(whole(entry))
   }
   if(writing){
    takes();const {body,user_id=me,private:hidden,...other}=await request.json();const expected=notify.get(entry.record.id)
    assert.deepEqual(other,expected?{notify_emails:[expected]}:{},'only the expected private notification may accompany a note')
    if(expected){assert.equal(single[2],'notes');assert.equal(user_id,me);notify.delete(entry.record.id)}
    assert.ok(single[2]==='notes'?hidden===true:hidden===undefined,'a note is private and an answer has no such field')
    if(typeof body!=='string'||!body||!agents.includes(user_id))return json({description:'Validation failed',errors:[{field:body?'user_id':'body',message:'It should be valid',code:'invalid_value'}]},400)
    if(!admin&&(user_id!==me||single[2]==='reply'&&!may.reply))return denied()
    return json(writes(entry,user_id,body,{shown:!hidden}),201)
   }
   if(single[2]){takes('page','per_page');return page(entry.items,100)}
   takes('include')
   return json({...whole(entry),...(params.get('include')==='requester'?{requester:requester(entry.record)}:{})})
  }
  assert.equal(method,'GET')
  if(path==='search/tickets'){
   takes('query','page');const from=(Number(params.get('page')??1)-1)*30;assert.ok(from>=0&&from<300,'ten pages at most');const status=params.get('query').match(/^"status:(\d)"$/);assert.ok(status,'a search by status')
   // Thirty to a page, however many there are.
   const until=now()-lagMs,rows=seen().map(entry=>({...entry,seen:entry.indexed.findLast(({at})=>at<=until)})).filter(({seen})=>seen?.status===Number(status[1])).map(({record,text,seen})=>({text,record:{...record,status:seen.status,updated_at:seen.updated_at}})).reverse();return json({total:rows.length,results:rows.slice(from,from+30).map(whole)})
  }
  if(path==='tickets'){
   takes('updated_since','order_by','order_type','per_page','page','include','requester_id','email');const by=params.get('order_by')??'created_at',way=params.get('order_type')==='asc'?1:-1,since=Date.parse(params.get('updated_since'))
   assert.ok(['created_at','updated_at'].includes(by));assert.ok(Number.isFinite(since),'updated_since is a time')
   return page(seen().filter(({record})=>Date.parse(record.updated_at)>=since&&
    (!params.has('email')||requester(record).email===params.get('email'))&&(!params.has('requester_id')||String(record.requester_id)===params.get('requester_id'))).sort((a,b)=>way*(a.record[by].localeCompare(b.record[by])||a.record.id-b.record.id)).map(({record,stats,text})=>({...record,
     ...((params.get('include')??'').includes('requester')?{requester:requester(record)}:{}),
     ...((params.get('include')??'').includes('stats')?{stats}:{}),...((params.get('include')??'').includes('description')?{description:text,description_text:text}:{})})),100)
  }
  if(path==='agents/me'){takes();return json(agent(me))}
  if(path==='agents'){
   takes('per_page','page','only')
   if(!admin)return denied()
   if(!params.has('only'))return page(agents.map(agent),100)
   assert.equal(params.get('only'),'availability')
   return page(agents.map(id=>{
    const {name,email}=people.get(id)
    return {id,contact:{name,email},user_data:{user:{id,email,active:true,deleted:false,helpdesk_agent:true}},deactivated:deactivated.has(id)}
   }),100)
  }
  assert.fail(`${path} is played`)
 }
 const desk={
  account,origin,key,adminKey,may,asked,unexpected,notify,deactivated,staff:agents.map(id=>({id,name:people.get(id).name})),
  async answers(request){
   const url=new URL(request.url),single=url.pathname.match(/\/tickets\/(\d+)/);asked.push({method:request.method,path:url.pathname,query:Object.fromEntries(url.searchParams),ticketIds:single?[Number(single[1])]:[]})
   try{assert.equal(url.origin,origin);return await trouble.through(request.method!=='GET',()=>route(request,url))}
   catch(error){if(!(error instanceof TypeError&&error.message==='fetch failed'))unexpected.push(error.message);throw error}
  },
  ...trouble.controls,
  get lagMs(){return lagMs},set lagMs(value){lagMs=value},
  secrets:()=>[key,adminKey].flatMap(own=>[own,btoa(own+':X')]),
  /** The ticket goes to a group that the plain agent is not in, or comes back from it. */
  moves(id,away=true){const entry=get(id);if(away)elsewhere.add(entry.record.id);else elsewhere.delete(entry.record.id);entry.record.updated_at=iso(now());indexes(entry,now())},
  renameCustomer(id,name){people.get(get(id).record.requester_id).name=name},
  customerOpens:(subject,text,customer=0)=>opens(contacts[customer],subject,text).record.id,
  customerWrites(id,text){const entry=get(id);writes(entry,entry.record.requester_id,text,{status:numbers.open})},
  /** The same, and `updated_at` stays as it was. Freshdesk's reference does not say whether that can be. */
  customerWritesUnmoved(id,text){const entry=get(id),{updated_at}=entry.record;desk.customerWrites(id,text);entry.record.updated_at=entry.indexed.at(-1).updated_at=updated_at},
  staffAnswers(id,text,{public:shown=true,author=agents[1],solve=false}={}){writes(get(id),Number(author),text,{shown,...(solve?{status:numbers.resolved}:{})})},
  sets(id,status){const entry=get(id);Object.assign(entry.record,{status:numbers[status],updated_at:iso(now())});indexes(entry,now())},
  solve:id=>desk.sets(id,'resolved'),
  /** A person changes a note in place, as Freshdesk lets every agent do. */
  staffEdits(id,noteId,text,by=agents[1]){const entry=get(id),item=entry.items.find(item=>item.id===Number(noteId));assert.ok(item.private);Object.assign(item,{body:text,body_text:plain(text),last_edited_at:iso(now()),last_edited_user_id:by,updated_at:iso(now())});entry.record.updated_at=item.updated_at;indexes(entry,now())},
  /** The numbers of the tickets with one of these statuses: open, pending, resolved, closed. */
  numbers:(...statuses)=>[...tickets.values()].filter(({record})=>statuses.some(status=>numbers[status]===record.status)).map(({record})=>record.id),
  ticket(id){const {record,items,text}=get(id);return {id:record.id,subject:record.subject,status:Object.keys(numbers).find(name=>numbers[name]===record.status),updated_at:record.updated_at,
   customer:{name:people.get(record.requester_id).name,email:people.get(record.requester_id).email},
   comments:[{id:0,public:true,author:people.get(record.requester_id).name,text},...items.map(item=>({id:item.id,public:!item.private,author:people.get(item.user_id).name,text:item.body_text}))]}},
  readTickets:()=>new Set(asked.filter(row=>row.path.endsWith('/conversations')).flatMap(row=>row.ticketIds)),
  reset(){asked.length=0;unexpected.length=0},
 }
 return desk
}
