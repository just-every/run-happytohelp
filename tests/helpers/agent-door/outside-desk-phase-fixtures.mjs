import {randomInt,randomUUID} from 'node:crypto'

// The account's name holds the protected form too, so that every read of this desk is classified as such.
const account='synthetic-321-54-6789'
export const OUTSIDE_DESK_ORIGIN=`https://${account}.zendesk.com`

/** The owner connects the desk the company keeps, and three customers wait there: one to answer, one whose answer already waits for the
 * owner, and one whose draft a person changed before it was sent. A finished ticket holds an earlier answer. */
export async function outsideDeskFixture({request,origin,cookie,database,fixtures,tool,phase},project){
 const db=await database('DB'),now=Date.now(),iso=ago=>new Date(now-ago).toISOString(),first=randomInt(10_000,90_000)*10
 const ticket=(id,subject,status,said)=>{
  const requester={id:id*10,name:'Synthetic outside customer',email:`outside-${id}@example.test`,role:'end-user'}
  return {requester,record:{id,subject,status,requester_id:requester.id,created_at:iso(7_200_000),updated_at:iso(3_600_000)},
   comments:said.map(([author,text],index)=>({id:id*10+index+1,author_id:author==='customer'?requester.id:1001,public:true,plain_body:text,created_at:iso(7_200_000-index*600_000)}))}
 }
 const question=[['customer','When does synthetic order 321-54-6789 ship?']]
 const waiting=[ticket(first,'Synthetic shipping question','open',question),ticket(first+1,'Synthetic second question','open',question),ticket(first+2,'Synthetic corrected question','open',question)]
 const finished=ticket(first+3,'Synthetic finished question','closed',[...question,['staff','It ships within two business days.']])
 fixtures.set(OUTSIDE_DESK_ORIGIN,{tickets:[...waiting,finished]})

 const headers={Origin:origin,Cookie:cookie,'Content-Type':'application/json'}
 const consent=await request(`${origin}/api/outside-desk/projects/${project}/zendesk/connect`,{method:'POST',headers,body:JSON.stringify({account,client_id:'synthetic-desk-client'})})
 if(!consent.ok)throw new Error('The synthetic desk connection was refused')
 const state=new URL((await consent.json()).url).searchParams.get('state')
 const back=await request(`${origin}/api/outside-desk/zendesk/callback?${new URLSearchParams({state,code:'synthetic-code'})}`,{headers,redirect:'manual'})
 if(!back.headers.get('location')?.endsWith('zendesk=connected'))throw new Error('The synthetic desk did not connect')

 const [answer,held,corrected]=waiting.map(({record,comments})=>({id:randomUUID(),number:String(record.id),last_message_id:String(comments[0].id)}))
 for(const [index,{id,number,last_message_id}] of [answer,held,corrected].entries())await db.prepare(`INSERT INTO outside_tickets(id,project_id,number,url,subject,customer_name,state,stamp,last_public_id,excerpt,waiting_since,told_id,opened_at,seen_at)
  VALUES(?,?,?,?,?,'Synthetic outside customer','waiting',?,?,'When does synthetic order 321-54-6789 ship?',?,?,?,?)`)
  .bind(id,project,number,`${OUTSIDE_DESK_ORIGIN}/agent/tickets/${number}`,waiting[index].record.subject,waiting[index].record.updated_at,last_message_id,now-7_200_000,index?last_message_id:null,now-7_200_000,now).run()
 // The first of them wrote after the connection, so the agent is woken for that one. The Business need not hear of it here.
 const {heard_at}=await db.prepare('UPDATE outside_tickets SET told_id=last_public_id WHERE id=? RETURNING heard_at').bind(answer.id).first();answer.heard=new Date(heard_at).toISOString()
 await db.prepare(`INSERT INTO outside_writes(id,project_id,ticket_id,number,kind,base_id,content,body,rests_on,state,remote_id,outcome,sent_text,created_at,settled_at,outcome_at)
  VALUES(?,?,?,?,'note',?,'We refund you.','We refund you.','{"answers":[],"rules":[],"comparison":"later"}','done','1','sent_changed','We exchange it for you.',?,?,?)`)
  .bind(randomUUID(),project,corrected.id,corrected.number,corrected.last_message_id,now,now,now).run()
 // Before the first policy nothing can wait.
 held.approval_id=phase==='initial'?randomUUID():await waitingAnswer(tool,held)
 return {answer,held,corrected}
}
async function waitingAnswer(tool,{id,last_message_id}){
 const read=await tool('happytohelp.outside_desk.read',{id}),{revision}=read.result.structuredContent.ticket
 const answer=await tool('happytohelp.outside_desk.answer',{id,last_message_id,revision,content:'Synthetic answer that waits.',rests_on:{answers:[],rules:[]},money:'none',then:'open',owed:null,ask_owner:'Synthetic reason.',idempotency_key:randomUUID()})
 const waiting=answer.result?._meta?.['com.runeditrun/approval']?.id
 if(!waiting)throw new Error('The synthetic answer did not wait for the owner')
 return waiting
}
