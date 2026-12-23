import {createServer} from 'node:http'
import {DESK_ORIGIN} from './live-zendesk.mjs'

/** The writing half of the invented Zendesk in live-zendesk.mjs, over HTTP on loopback: what an administrator's API
 * token can do, as the public API documentation describes it. Ticket import keeps each comment's own time and mails
 * nobody; a public comment on a ticket that exists mails its customer while the trigger for that is on; a new user
 * is mailed a verification unless the request says not to. `mails` holds every mail a customer would have had. */
export const ADMIN_TOKEN='admin@synthetic-desk.example/token:synthetic-admin-token'
export async function zendeskAccount(desk,{port=0,rules=[]}={}){
 const mails=[],writes=[],uploads=new Map(),files=new Map(),admin=desk.agent('Desk Admin')
 let uploaded=0
 desk.users.get(admin).record.role='admin'
 const account={mails,writes,files,admin,rules:{triggers:[],automations:[]},behave:null}
 const mailRule=(kind,id,title,field,value,...all)=>account.rules[kind].push({id,title,active:rules.includes(title),actions:[{field,value}],conditions:{all,any:[]}})
 mailRule('triggers',1,'Notify requester and CCs of comment update','notification_user',['requester_and_ccs','Re','Body'],{field:'update_type',operator:'is',value:'Change'},{field:'comment_is_public',operator:'is',value:'requester_can_see_comment'})
 mailRule('triggers',2,'Notify assignee of comment update','notification_user',['assignee_id','Re','Body']);account.rules.triggers[1].active=true
 mailRule('automations',3,'Request customer satisfaction rating','satisfaction_score','offered',{field:'SOLVED',operator:'is',value:'24'})
 const on=title=>account.rules.triggers.some(rule=>rule.title===title&&rule.active),address=id=>desk.users.get(id)?.record.email
 const page=(url,rows,key)=>{const start=Number(url.searchParams.get('page[after]')??0),size=Number(url.searchParams.get('page[size]')??100),more=start+size<rows.length;return {[key]:rows.slice(start,start+size),meta:{has_more:more,after_cursor:more?String(start+size):null},links:{next:null}}}
 const attach=tokens=>(tokens??[]).map(token=>{const file=uploads.get(token);if(!file)throw [422,'Upload token is invalid'];uploads.delete(token);files.set(file.id,file);const {bytes,...rest}=file;return rest})
 const wrong=(status,description)=>{throw [status,description]}

 async function answer(method,url,read){
  const path=url.pathname.replace(/^\/api\/v2\//,'').replace(/\.json$/,''),body=async()=>JSON.parse((await read()).toString()),ticket=id=>{const entry=desk.tickets.get(Number(id));return entry&&entry.record.status!=='deleted'?entry:wrong(404,'RecordNotFound')}
  let m
  if(method==='GET'){
   if(path==='users/me')return {user:desk.users.get(admin).record}
   if(path==='users/search'){
    const mark=url.searchParams.get('external_id'),email=/^email:"([^"]+)"$/.exec(url.searchParams.get('query')??'')?.[1]
    return {users:[...desk.users.values()].map(row=>row.record).filter(row=>mark!==null?row.external_id===mark:email!==undefined&&row.email===email)}
   }
   if(m=/^users\/(\d+)\/identities$/.exec(path))return page(url,[{type:'email',value:address(Number(m[1]))}],'identities')
   if(path==='tickets'&&url.searchParams.has('external_id'))return {tickets:[...desk.tickets.values()].map(row=>row.record).filter(row=>row.external_id===url.searchParams.get('external_id')&&row.status!=='deleted')}
   if(m=/^tickets\/(\d+)$/.exec(path))return {ticket:ticket(m[1]).record}
   if(m=/^tickets\/(\d+)\/comments$/.exec(path))return page(url,ticket(m[1]).comments,'comments')
   if(m=/^(triggers|automations)(\/active)?$/.exec(path))return page(url,account.rules[m[1]].filter(rule=>!m[2]||rule.active),m[1])
   if(m=/^users\/(\d+)$/.exec(path))return {user:desk.users.get(Number(m[1]))?.record??wrong(404,'RecordNotFound')}
   return null
  }
  if(path==='uploads'&&method==='POST'){const bytes=await read(),token='upload-'+ ++uploaded,file={id:900000+uploaded,file_name:url.searchParams.get('filename'),content_type:'application/octet-stream',size:bytes.length,content_url:`https://${new URL(DESK_ORIGIN).host}/attachments/token/${uploaded}`,bytes};uploads.set(token,file);return {upload:{token,attachment:{id:file.id}}}}
  const given=await body()
  writes.push({method,path,body:given})
  if(path==='users'&&method==='POST'){
   const {name,email,external_id=null,role='end-user',skip_verify_email}=given.user
   if(!name)wrong(422,'Name is required')
   if(email&&[...desk.users.values()].some(row=>row.record.email===email.toLowerCase()))wrong(422,'Email is already being used by another user')
   const id=desk.customer(name);Object.assign(desk.users.get(id).record,{email:email?.toLowerCase()??null,external_id,role})
   if(email&&!skip_verify_email)mails.push({to:email,about:'Verify your email'})
   return {user:desk.users.get(id).record}
  }
  if(m=/^(triggers|automations)\/(\d+)$/.exec(path)){const rule=account.rules[m[1]].find(row=>row.id===Number(m[2]))??wrong(404,'RecordNotFound');rule.active=given[m[1].slice(0,-1)].active;return {[m[1].slice(0,-1)]:rule}}
  if(path==='imports/tickets'&&method==='POST'){
   const {comments=[],requester_id,subject='',external_id=null,status='open',assignee_id=null,tags=[],priority='normal'}=given.ticket
   if(!comments.length||!desk.users.has(requester_id))wrong(422,'A ticket needs a requester and a comment')
   if(['solved','closed'].includes(status)&&!assignee_id)wrong(422,'Assignee: is required when solving a ticket')
   const id=desk.copies(requester_id,subject,external_id,comments.map(row=>({by:desk.users.has(row.author_id)?row.author_id:wrong(422,'Author not found'),text:row.value,at:row.created_at?Date.parse(row.created_at):Date.now(),open:row.public!==false})),{status})
   Object.assign(desk.tickets.get(id).record,{assignee_id,tags,priority});return {ticket:desk.tickets.get(id).record}
  }
  if(path==='tickets'&&method==='POST'){
   const {requester_id,subject='',comment,external_id=null}=given.ticket,id=desk.opens(requester_id,subject,comment.body);desk.tickets.get(id).record.external_id=external_id
   return {ticket:desk.tickets.get(id).record}
  }
  if((m=/^tickets\/(\d+)$/.exec(path))&&method==='PUT'){
   const entry=ticket(m[1]),{comment,status,external_id,assignee_id,tags}=given.ticket,id=Number(m[1])
   if(entry.record.status==='closed')wrong(422,'Status: closed prevents ticket update')
   if(status==='solved'&&!assignee_id&&!entry.record.assignee_id)wrong(422,'Assignee: is required when solving a ticket')
   if(comment){
    const attachments=attach(comment.uploads);desk.writes(id,comment.author_id??admin,comment.body,{open:comment.public!==false});Object.assign(entry.comments.at(-1),{attachments})
    if(comment.public!==false&&desk.users.get(comment.author_id??admin).record.role!=='end-user'&&on('Notify requester and CCs of comment update'))mails.push({to:address(entry.record.requester_id),about:entry.record.subject,text:comment.body})
   }
   if(external_id!==undefined)entry.record.external_id=external_id;if(assignee_id!==undefined)entry.record.assignee_id=assignee_id;if(tags)entry.record.tags=tags
   if(status)desk.sets(id,status)
   return {ticket:entry.record}
  }
  return null
 }
 const server=createServer(async(request,response)=>{
  const send=(status,body,headers={})=>{response.writeHead(status,{'Content-Type':'application/json',...headers});response.end(JSON.stringify(body))}
  const read=async()=>{const parts=[];for await(const part of request)parts.push(part);return Buffer.concat(parts)}
  try{
   const url=new URL(request.url,DESK_ORIGIN)
   if(request.headers.authorization!=='Basic '+Buffer.from(ADMIN_TOKEN).toString('base64'))return send(401,{error:'Couldn’t authenticate you'})
   // A test can make one request fail, before or after Zendesk did what it asked.
   const fault=account.behave?.(request.method,url.pathname);if(fault?.before)return send(...fault.before)
   const result=await answer(request.method,url,read);if(fault?.after)return request.socket.destroy()
   if(result)return send(request.method==='POST'?201:200,result)
   // The lists for a whole account are answered by the same invented Zendesk.
   const inner=await desk.answers(new Request(DESK_ORIGIN+request.url,{method:request.method,headers:{Authorization:'Bearer '+desk.access}}));send(inner.status,await inner.json())
  }catch(error){if(Array.isArray(error))send(error[0],{error:error[1]});else{console.error(error);send(500,{error:'InternalError'})}}
 })
 await new Promise(done=>server.listen(port,'127.0.0.1',done))
 return Object.assign(account,{origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(done=>server.close(done))})
}
