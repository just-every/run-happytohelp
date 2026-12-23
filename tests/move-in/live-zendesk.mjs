import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'

// An invented Zendesk account that goes on living while a workspace follows it, answering at the network edge as
// the public API documents: incremental exports ordered by change, comments in cursor pages, show_many, OAuth for
// a public client. Every ticket, person and word is made up. Its people act through the methods below.
export const DESK='synthetic-desk',DESK_CLIENT='synthetic-desk-client',DESK_ORIGIN=`https://${DESK}.zendesk.com`
export function liveZendesk({pageSize=100}={}){
 const users=new Map(),tickets=new Map(),requests=[],grants=new Map(),access=new Set(),refresh=new Set()
 let seq=0,userId=100,ticketId=1000,commentId=50000,clock=Date.now(),throttle=0,signedOut=false,hold
 const iso=ms=>new Date(ms).toISOString().replace(/\.\d+Z$/,'Z')
 // Each thing that happens takes a minute, always after the last.
 const now=()=>iso(clock=Math.max(clock+60_000,Date.now()+60_000))
 const json=(body,status=200,headers={})=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json',...headers}})
 const touch=(entry,at)=>{entry.record.updated_at=at;entry.record.generated_timestamp=Math.floor(Date.parse(at)/1000);entry.seq=++seq}
 const person=(name,role='end-user')=>{const id=++userId,at=iso(Date.parse('2021-03-01T09:00:00Z'));users.set(id,{seq:++seq,record:{id,url:`${DESK_ORIGIN}/api/v2/users/${id}.json`,name,email:`synthetic-${id}@example.test`,role,created_at:at,updated_at:at,verified:true,active:true,organization_id:null,phone:null,tags:[],user_fields:{},time_zone:'UTC',locale:'en-US'}});return id}
 const comment=(entry,author,text,open,at)=>entry.comments.push({id:++commentId,type:'Comment',author_id:author,body:text,html_body:`<p>${text}</p>`,plain_body:text,public:open,attachments:[],audit_id:commentId+900000,via:{channel:'email',source:{from:{},to:{},rel:null}},created_at:at,metadata:{system:{},custom:{}}})
 const get=id=>{const entry=tickets.get(id);assert.ok(entry,'known ticket');return entry}
 const desk={
  requests,users,tickets,
  /** A fresh token that may read everything, for the half that takes writes. */
  get access(){const token=randomUUID();access.add(token);return token},
  customer:name=>person(name),agent:name=>person(name,'agent'),
  /** A customer opens a ticket, now or at an old date. */
  opens(requester,subject,text,{at,status='new'}={}){
   const id=++ticketId,when=at??now(),entry={record:{url:`${DESK_ORIGIN}/api/v2/tickets/${id}.json`,id,external_id:null,via:{channel:'email',source:{from:{},to:{},rel:null}},created_at:when,updated_at:when,type:null,subject,raw_subject:subject,description:text,priority:'normal',status,recipient:null,requester_id:requester,submitter_id:requester,assignee_id:null,organization_id:null,group_id:null,tags:[],custom_fields:[],satisfaction_rating:null,brand_id:null},comments:[]}
   tickets.set(id,entry);comment(entry,requester,text,true,when);touch(entry,when);return id
  },
  /** A ticket brought in through Zendesk's ticket import: each comment keeps its own time, to the second. */
  copies(requester,subject,external_id,comments,{status='open'}={}){
   const id=++ticketId,created=iso(Math.min(...comments.map(row=>row.at))),entry={record:{url:`${DESK_ORIGIN}/api/v2/tickets/${id}.json`,id,external_id,via:{channel:'api',source:{from:{},to:{},rel:null}},created_at:created,updated_at:created,type:null,subject,raw_subject:subject,description:comments[0].text,priority:'normal',status,recipient:null,requester_id:requester,submitter_id:requester,assignee_id:null,organization_id:null,group_id:null,tags:[],custom_fields:[],satisfaction_rating:null,brand_id:null},comments:[]}
   tickets.set(id,entry);for(const row of comments)comment(entry,row.by,row.text,row.open!==false,iso(row.at));touch(entry,now());return id
  },
  /** Somebody writes. A customer's message opens a ticket again; a closed one takes no more. */
  writes(id,author,text,{open=true}={}){
   const entry=get(id),at=now();assert.notEqual(entry.record.status,'closed')
   comment(entry,author,text,open,at);if(open&&users.get(author).record.role==='end-user')entry.record.status='open';else if(open&&entry.record.status==='new')entry.record.status='open'
   touch(entry,at)
  },
  /** An agent there changes the status and writes nothing. */
  sets(id,status){const entry=get(id);entry.record.status=status;touch(entry,now())},
  /** Deleting a ticket, or marking it as spam, leaves a tombstone in the export and no comments. */
  deletes(id){desk.sets(id,'deleted')},
  /** Merging closes the ticket with a public comment. */
  merges(id,into,by){const entry=get(id),at=now();comment(entry,by,`This request was closed and merged into request #${into}.`,true,at);entry.record.status='closed';touch(entry,at)},
  /** The next requests are told to wait, as when the account's rate limit is used up. */
  throttles(times){throttle=times},
  /** The sign-in Zendesk gave is no longer valid. */
  signsOut(){access.clear();refresh.clear();signedOut=true},
  /** The next comments read fails, as a cut connection does. */
  breaks(){hold=true},
  consent(authorizeUrl){
   const p=new URL(authorizeUrl).searchParams,code=randomUUID()
   grants.set(code,{challenge:p.get('code_challenge'),redirect_uri:p.get('redirect_uri')});signedOut=false
   return {code,state:p.get('state')}
  },
  async answers(request){
   const url=new URL(request.url);assert.equal(url.origin,DESK_ORIGIN)
   if(url.pathname==='/oauth/tokens'){
    const body=await request.json(),token={access_token:randomUUID(),refresh_token:randomUUID(),token_type:'bearer',scope:'read hc:read',expires_in:172800,refresh_token_expires_in:7776000}
    if(body.grant_type==='authorization_code'){const issued=grants.get(body.code);assert.ok(issued);grants.delete(body.code);assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'),issued.challenge)}
    else if(!refresh.delete(body.refresh_token))return json({error:'invalid_grant'},400)
    access.add(token.access_token);refresh.add(token.refresh_token);return json(token,201)
   }
   requests.push(url.pathname+url.search);assert.equal(request.method,'GET','Zendesk is only ever read')
   if(signedOut||!access.has(request.headers.get('Authorization')?.replace(/^Bearer /,'')))return json({error:'invalid_token'},401)
   if(throttle>0){throttle--;return json({error:'TooManyRequests'},429,{'Retry-After':'1'})}
   const page=(rows,key)=>{const start=Number(url.searchParams.get('page[after]')??0),more=start+pageSize<rows.length;return json({[key]:rows.slice(start,start+pageSize),meta:{has_more:more,after_cursor:more?String(start+pageSize):null,before_cursor:null},links:{next:null}})}
   const changed=(entries,key,extra={})=>{const after=Number(url.searchParams.get('cursor')??0),from=Number(url.searchParams.get('start_time')??0),rows=[...entries.values()].filter(entry=>entry.seq>after&&(key!=='tickets'||entry.record.generated_timestamp>=from)).sort((a,b)=>a.seq-b.seq),shown=rows.slice(0,pageSize);return json({[key]:shown.map(({record})=>record),after_cursor:String(shown.at(-1)?.seq??(from?seq:after)),before_cursor:null,end_of_stream:rows.length<=pageSize,...extra})}
   if(url.pathname==='/api/v2/ticket_fields.json')return page([],'ticket_fields')
   if(url.pathname==='/api/v2/help_center/articles.json')return page([],'articles')
   if(url.pathname==='/api/v2/incremental/organizations.json')return json({organizations:[],end_time:Math.floor(Date.now()/1000),end_of_stream:true,next_page:null,count:0})
   if(url.pathname==='/api/v2/incremental/users/cursor.json')return changed(users,'users')
   if(url.pathname==='/api/v2/incremental/tickets/cursor.json')return changed(tickets,'tickets',{groups:[]})
   const comments=url.pathname.match(/^\/api\/v2\/tickets\/(\d+)\/comments\.json$/)
   if(comments){
    if(hold){hold=false;return json({error:'InternalError'},500)}
    const entry=tickets.get(Number(comments[1]));return !entry||entry.record.status==='deleted'?json({error:'RecordNotFound'},404):page(entry.comments,'comments')
   }
   const many=url.pathname.match(/^\/api\/v2\/(users|organizations)\/show_many\.json$/)
   if(many){const wanted=new Set(url.searchParams.get('ids').split(',').map(Number));return json({[many[1]]:many[1]==='users'?[...users.values()].map(({record})=>record).filter(({id})=>wanted.has(id)):[]})}
   return json({error:'InvalidEndpoint'},404)
  },
  /** The same ticket and its people as lines of an upload file, as an agent with its own API access writes them: without download links. */
  file:(ids)=>{const people=new Set(ids.flatMap(id=>[get(id).record.requester_id,...get(id).comments.map(row=>row.author_id)]));return Buffer.from([...[...people].map(id=>({user:users.get(id).record})),...ids.map(id=>({ticket:{...get(id).record,comments:get(id).comments.map(row=>({...row,attachments:row.attachments.map(({content_url,...file})=>file)}))}}))].map(row=>JSON.stringify(row)).join('\n')+'\n')},
 }
 return desk
}
