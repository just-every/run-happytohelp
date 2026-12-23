import assert from 'node:assert/strict'
import {mailApp,message,recipients} from './app.mjs'

const minute=60_000,hour=60*minute,day=24*hour

/** Held mail is told once to whoever hears of unassigned messages and may review it, once more before it is deleted,
 * and stays held all the while. */
export async function heldMailNoticeJourney(){
 const {app,mail,email,gateway,count,close}=await mailApp()
 try{
  for(const [id,role] of [['boss'],['light','collaborator'],['quiet']])await app.db.batch([
   app.db.prepare('INSERT INTO users VALUES(?,?,?,1)').bind(id,id+'@example.com',id),app.db.prepare('INSERT INTO memberships VALUES(?,?,?)').bind('p',id,id==='boss'?'owner':'operator'),
   ...role?[app.db.prepare('INSERT INTO member_roles(project_id,user_id,role_key,assigned_at) VALUES(?,?,?,0)').bind('p',id,role)]:[]])
  for(const id of ['boss','op','light'])await app.sql("INSERT INTO user_project_preferences(project_id,user_id,is_notified_on_unassigned_activity) VALUES('p',?,1)",id)
  const receive=async(who,subject,headers='',to='inbound@example.com')=>email(message({id:crypto.randomUUID()+'@shop.example',to,from:who+'@shop.example',subject,headers:`Authentication-Results: mx.cloudflare.net; dkim=fail header.d=shop.example; dmarc=fail header.from=shop.example\r\n${headers}`}),{from:who+'@shop.example',to,direct:true})
  const held=()=>count('SELECT count(*) n FROM suspended_emails')
  const told=async(ahead,ticks=6)=>{const from=mail.sent.length;app.ahead=ahead;for(let i=0;i<ticks;i++){await app.scheduled({},{after:i*minute});await app.drainJobs()}app.ahead=0
   return mail.sent.slice(from).map(entry=>entry.body).filter(body=>body.subject.startsWith('Unread customer messages'))}
  const people=notices=>notices.flatMap(recipients).sort()

  // The operator looks after a ticket, and hears of its message once.
  const ticket=(await (await gateway({from:'eli@shop.example',to:'inbound@example.com',subject:'A loose hinge',text:'The hinge is loose.',messageId:'<hinge@shop.example>',headers:{}})).json()).conversationId
  await app.sql("UPDATE conversations SET assigned_to='op' WHERE id=?",ticket)
  assert.deepEqual(people(await told(2*minute)),['op@example.com'])
  // The ticket came in by an import and nobody wrote on it here since. Mail that names it is news all the same.
  await app.sql("INSERT INTO move_in_conversations(conversation_id,project_id,vendor,source_id,subject,source_state,source_channel) VALUES(?,'p','zendesk','7','A loose hinge','open','email')",ticket)
  await app.sql("INSERT INTO move_in_message_sources(message_id,project_id,author_json,source_id,time_provenance) SELECT id,'p','{}','7-1','source' FROM messages WHERE conversation_id=?",ticket)
  // Two mails that name the ticket are held. Its assignee is mailed about them as such, once.
  for(const subject of ['The hinge again','And its screws'])await receive('eva',subject,'',`inbound+${ticket}@example.com`)

  await receive('ann','Where is my parcel');await receive('bob','My invoice is wrong');await receive('robot','Out of office','Auto-Submitted: auto-replied\r\n')
  await app.sql("INSERT INTO email_sender_rules(project_id,address,action,created_by,created_at) VALUES('p','pest@shop.example','block','boss',1)")
  await receive('pest','Buy now')
  assert.equal(await held(),6)

  const first=await told(5*minute)
  assert.deepEqual(people(first),['boss@example.com','op@example.com'],'those who may review held mail are told, in one mail each')
  for(const body of first){
   const {text}=body,assignee=recipients(body).includes('op@example.com')
   assert.match(text,assignee?/2 messages were held back/:/4 messages were held back/)
   assert.equal(/The hinge again|And its screws/.test(text),!assignee,'whoever was mailed about the ticket does not hear of its mail again here')
   assert.match(text,/Where is my parcel/);assert.match(text,/My invoice is wrong/)
   assert.doesNotMatch(text,/Out of office|Buy now/);assert.match(text,/https:\/\/app\.example\/projects\/p\/suspended/)
  }
  assert.deepEqual(await told(3*hour),[],'a held message is told once')
  assert.deepEqual(mail.sent.filter(({body})=>/waits in Suspended mail/.test(body.text)).flatMap(({body})=>recipients(body)),['op@example.com'])

  await receive('cat','A third question');await app.sql("UPDATE suspended_emails SET created_at=created_at+?,expires_at=expires_at+? WHERE from_address='cat@shop.example'",3*hour+30*minute,3*hour+30*minute)
  mail.respond=()=>Response.json({name:'rate_limit_exceeded'},{status:429});await told(4*hour);mail.respond=null
  const second=await told(6*hour)
  assert.deepEqual(people(second),['boss@example.com','op@example.com'],'a notice the provider refused is sent later')
  for(const {text} of second){assert.match(text,/1 message was held back/);assert.match(text,/A third question/);assert.doesNotMatch(text,/parcel/)}

  assert.deepEqual(await told(11*day),[])
  const last=await told(12*day+4*hour)
  assert.deepEqual(people(last),['boss@example.com','op@example.com'])
  for(const {subject,text} of last){assert.match(subject,/deleted soon/);assert.match(text,/5 messages that were held back are still waiting/);assert.match(text,/The hinge again/)}
  assert.deepEqual(await told(13*day),[],'the warning comes once')
  assert.equal(await held(),7);assert.equal(await count('SELECT count(*) n FROM messages'),1,'telling releases nothing')
  await told(14*day+4*hour);assert.equal(await held(),0)

  // Once somebody lets held mail in, those who were mailed that it waits are not mailed again that it came.
  await email(message({id:'empty@shop.example',to:'inbound@example.com',from:'zoe@shop.example',subject:'',text:''}),{from:'zoe@shop.example',to:'inbound@example.com',direct:true})
  await app.sql('UPDATE suspended_emails SET created_at=created_at+?,expires_at=expires_at+?',14*day+5*hour,14*day+5*hour)
  assert.deepEqual(people(await told(14*day+6*hour)),['boss@example.com','op@example.com'])
  const {id}=await app.first("SELECT id FROM suspended_emails WHERE reason='message_empty'")
  const {data:released}=await app.call(`/api/management/projects/p/suspended/${id}/recover`,{token:'operator-token',body:{}})
  assert.ok(await app.first("SELECT 1 FROM messages WHERE conversation_id=? AND actor_role='contact'",released.conversationId),JSON.stringify(released))
  assert.deepEqual([await told(14*day+8*hour),await told(14*day+20*hour)],[[],[]])
 }finally{await close()}
}
