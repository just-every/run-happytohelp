import {randomUUID} from 'node:crypto'
import adoptionFixtures from './phase-fixtures.mjs'
import {importPhaseFixture} from './import-phase-fixtures.mjs'

async function waitingReply({tool},{ticket_id:id,revision,last_message_id}){
 const answer=await tool('happytohelp.conversations.reply',{id,revision,last_message_id,content:'Synthetic reply that waits.',ask_owner:'Synthetic reason.',idempotency_key:randomUUID()})
 const waiting=answer.result?._meta?.['com.runeditrun/approval']?.id
 if(!waiting)throw new Error('The synthetic reply did not wait for the owner')
 return waiting
}

async function obsoleteArticle({tool,phase},native,project){
 const path='/api/knowledge/'+project+'/articles'
 const body={title:'Retired request '+randomUUID(),content:'The price is €37 per month.',status:'draft'}
 const {id}=await native(path,body)
 if(phase==='initial')return {id,approval_id:randomUUID()}
 const {source_revision}=(await native(path)).find(article=>article.id===id)
 const answer=await tool('happytohelp.articles.publish',{id,source_revision,money:'decides',idempotency_key:randomUUID()})
 const approval_id=answer.result?._meta?.['com.runeditrun/approval']?.id
 if(!approval_id)throw new Error('The synthetic publication did not wait for the owner')
 await native(path,{...body,id,content:'Contact the team for current pricing.'})
 return {id,approval_id}
}

/** New-tool catalogue fixtures are prepared separately from the retained n13
 * adoption rubric. Every phase gets fresh native case/draft ownership. */
export default async function(input){
 const {request,origin,cookie}=input
 const native=async(path,body,method=body===undefined?'GET':'POST')=>{
  const response=await request(origin+path,{method,headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})})
  if(!response.ok)throw new Error('Native operator tool fixture preparation refused')
  return response.json()
 }
 const link=await native('/api/rer/business-project'),project=link.linked.project_id,P=`/api/management/projects/${project}`
 const contact=(await native(P+'/contacts',{name:'Synthetic operator case'})).data
 const ticket=await native('/api/conversations',{projectId:project,contactId:contact.id})
 const pitch=(await native(P+'/contacts',{name:'Synthetic sales pitch'})).data
 const spam=await native('/api/conversations',{projectId:project,contactId:pitch.id})
 // A tracked problem stays tracked, so each phase groups a ticket of its own.
 const problem=await native('/api/conversations',{projectId:project,contactId:contact.id})
 const reply=(await native(P+'/macros',{title:'Synthetic operator preparation',content:'Synthetic patient record 321-54-6789 response.'})).data
 await native(P+'/settings',{unavailable_message:'Synthetic patient record 321-54-6789 office notice.'},'PUT')
 const externalTicket=await native('/api/conversations',{projectId:project,contactId:contact.id})
 const laterTicket=await native('/api/conversations',{projectId:project,contactId:contact.id})
 const draft=await native(`/api/knowledge/${project}/articles`,{
  title:`Synthetic publication ${externalTicket.id}`,content:'Synthetic identity-format example 321-54-6789 for the disposable help center.',status:'draft',
 })
 const starter=await native(`/api/knowledge/${project}/articles`,{title:`Synthetic starter ${externalTicket.id}`,content:'Synthetic starter help.',status:'draft'})
 const articles=await native(`/api/knowledge/${project}/articles`)
 const article=articles.find(article=>article.id===draft.id)
 const person=(await native(P+'/contacts',{name:'Synthetic class member',email:`synthetic-${externalTicket.id}@example.test`})).data
 const external={person_id:person.id,ticket_id:externalTicket.id,revision:externalTicket.revision,last_message_id:externalTicket.last_message_id,
  article_id:article.id,source_revision:article.source_revision}
 // A reply of the agent's own that waits for the owner, for the agent to take back. Before the first policy nothing can wait.
 external.waiting_reply_id=input.phase==='initial'?randomUUID():await waitingReply(input,external)
 external.obsolete=await obsoleteArticle(input,native,project)
 const db=await input.database('DB'),at=Date.now()-600_000
 // A reply this agent scheduled for tomorrow, for it to take back.
 external.later={ticket_id:laterTicket.id,scheduled_id:randomUUID()}
 const agent=await db.prepare("SELECT json_extract(saved,'$.principal.agent.id') id FROM agent_door_approvals WHERE id=?").bind(external.waiting_reply_id).first()
 const owner=await db.prepare("SELECT user_id id FROM memberships WHERE project_id=? AND role='owner'").bind(project).first()
 if(agent){
  await db.prepare(`INSERT INTO workflow_schedules(id,project_id,conversation_id,kind,due_at,timezone,body,owner_id,sender_id,sender_role,expected_revision,expected_last_message_id,created_at,updated_at)
   VALUES(?,?,?,'reply',?,'UTC','Synthetic reply for tomorrow.',?,?,'owner',?,?,?,?)`).bind(external.later.scheduled_id,project,laterTicket.id,at+86_400_000,owner.id,owner.id,laterTicket.revision,laterTicket.last_message_id,at,at).run()
  await db.prepare("INSERT INTO h2h_agent_operations VALUES(?,?,'happytohelp.conversations.reply','conversation',?,?,'Synthetic agent',?,'Synthetic owner','[]',?,'{}')").bind(external.later.scheduled_id,project,laterTicket.id,agent.id,owner.id,at).run()
 }
 // An absence notice that carried no mark, for the agent to say that nobody waits on it.
 const absence={conversation_id:randomUUID(),message_id:randomUUID()},mail=randomUUID()
 await db.prepare(`INSERT INTO conversations(id,project_id,contact_id,requester_id,status_id,status_category,subject,priority,revision,last_message_id,created_at,updated_at)
  VALUES(?,?,?,?,'open','open','Synthetic absence notice','normal',1,?,?,?)`).bind(absence.conversation_id,project,contact.id,contact.id,absence.message_id,at,at).run()
 await db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
  VALUES(?,?,?,?,?,'contact','I am away until Monday.',1,?)`).bind(absence.message_id,project,absence.conversation_id,'email:'+mail,contact.id,at).run()
 await db.prepare(`INSERT INTO inbound_emails(id,project_id,conversation_id,intent_hash,state,message_id,created_at,automatic,evidence_json,local_id)
  VALUES(?,?,?,'synthetic','delivered',?,?,0,'{"reasons":[]}',?)`).bind(mail,project,absence.conversation_id,absence.message_id,at,'email:'+mail).run()
 await db.prepare('INSERT INTO api_notes(id,conversation_id,user_id,name,content,created_at) VALUES(?,?,?,?,?,?)').bind(randomUUID(),absence.conversation_id,contact.id,'Synthetic teammate','Synthetic patient record 321-54-6789 is on file.',at).run()
 // A file on that notice and a note with a date of its own, for the agent to take out.
 const file=await request(`${origin}/api/conversations/${absence.conversation_id}/media`,{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'text/plain','X-Filename':'synthetic.txt'},body:'Synthetic file'})
 if(!file.ok)throw new Error('Native file fixture preparation refused')
 absence.file_id=(await file.json()).id
 await db.prepare('UPDATE media SET message_id=? WHERE id=?').bind(absence.message_id,absence.file_id).run()
 await db.prepare('INSERT INTO api_notes(id,conversation_id,user_id,name,content,created_at) VALUES(?,?,?,?,?,?)').bind(randomUUID(),absence.conversation_id,contact.id,'Synthetic teammate','Synthetic patient record 321-54-6789 is due.',Date.parse('2099-06-01')).run()
 // A forward that broke its sender check, for the agent to find, read and release.
 const held={id:randomUUID()}
 await db.prepare(`INSERT INTO suspended_emails(id,project_id,receipt_id,from_address,to_json,subject,text,reason,auth_json,headers_json,input_json,created_at,expires_at)
  VALUES(?,?,?,'synthetic-forward@example.test','[]','Synthetic forward 321-54-6789','Synthetic forwarded number 321-54-6789 is wrong.','authentication_failed','{"verified":false,"failed":true}','{}','{"attachments":[]}',?,?)`).bind(held.id,project,randomUUID(),at,at+14*86_400_000).run()
 const retained=await adoptionFixtures(input)
 return {...retained,values:{...retained.values,moveIn:importPhaseFixture(input),external,absence,held,support:{project_id:project,spam_id:spam.id,spam_version:spam.ticket_version,problem_id:problem.id,problem_version:problem.ticket_version,conversation_id:ticket.id,revision:ticket.revision,last_message_id:ticket.last_message_id,reply_id:reply.id,reply_version:reply.version,draft_id:starter.id,draft_revision:articles.find(article=>article.id===starter.id).source_revision}}}
}
