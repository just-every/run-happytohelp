import assert from 'node:assert/strict'
import {mailApp,message,recipients} from './app.mjs'

const minute=60_000,hour=60*minute,day=24*hour

/** Held mail is told once to whoever hears of unassigned messages and may review it, once more before it is deleted,
 * and stays held all the while. */
export async function heldMailNoticeJourney(){
 const {app,mail,email,count,close}=await mailApp()
 try{
  for(const [id,role] of [['boss'],['light','collaborator'],['quiet']])await app.db.batch([
   app.db.prepare('INSERT INTO users VALUES(?,?,?,1)').bind(id,id+'@example.com',id),app.db.prepare('INSERT INTO memberships VALUES(?,?,?)').bind('p',id,id==='boss'?'owner':'operator'),
   ...role?[app.db.prepare('INSERT INTO member_roles(project_id,user_id,role_key,assigned_at) VALUES(?,?,?,0)').bind('p',id,role)]:[]])
  for(const id of ['boss','op','light'])await app.sql("INSERT INTO user_project_preferences(project_id,user_id,is_notified_on_unassigned_activity) VALUES('p',?,1)",id)
  const receive=async(who,subject,headers='')=>email(message({id:crypto.randomUUID()+'@shop.example',to:'inbound@example.com',from:who+'@shop.example',subject,headers:`Authentication-Results: mx.cloudflare.net; dkim=fail header.d=shop.example; dmarc=fail header.from=shop.example\r\n${headers}`}),{from:who+'@shop.example',to:'inbound@example.com',direct:true})
  const held=()=>count('SELECT count(*) n FROM suspended_emails')
  const told=async(ahead,ticks=6)=>{const from=mail.sent.length;app.ahead=ahead;for(let i=0;i<ticks;i++){await app.scheduled({},{after:i*minute});await app.drainJobs()}app.ahead=0
   return mail.sent.slice(from).map(entry=>entry.body).filter(body=>body.subject.startsWith('Unread customer messages'))}
  const people=notices=>notices.flatMap(recipients).sort()

  await receive('ann','Where is my parcel');await receive('bob','My invoice is wrong');await receive('robot','Out of office','Auto-Submitted: auto-replied\r\n')
  await app.sql("INSERT INTO email_sender_rules(project_id,address,action,created_by,created_at) VALUES('p','pest@shop.example','block','boss',1)")
  await receive('pest','Buy now')
  assert.equal(await held(),4)

  const first=await told(5*minute)
  assert.deepEqual(people(first),['boss@example.com','op@example.com'],'those who may review held mail are told, in one mail each')
  for(const {text} of first){
   assert.match(text,/2 messages were held back/);assert.match(text,/Where is my parcel/);assert.match(text,/My invoice is wrong/)
   assert.doesNotMatch(text,/Out of office|Buy now/);assert.match(text,/https:\/\/app\.example\/projects\/p\/suspended/)
  }
  assert.deepEqual(await told(3*hour),[],'a held message is told once')

  await receive('cat','A third question');await app.sql("UPDATE suspended_emails SET created_at=created_at+?,expires_at=expires_at+? WHERE from_address='cat@shop.example'",3*hour+30*minute,3*hour+30*minute)
  mail.respond=()=>Response.json({name:'rate_limit_exceeded'},{status:429});await told(4*hour);mail.respond=null
  const second=await told(6*hour)
  assert.deepEqual(people(second),['boss@example.com','op@example.com'],'a notice the provider refused is sent later')
  for(const {text} of second){assert.match(text,/1 message was held back/);assert.match(text,/A third question/);assert.doesNotMatch(text,/parcel/)}

  assert.deepEqual(await told(11*day),[])
  const last=await told(12*day+4*hour)
  assert.deepEqual(people(last),['boss@example.com','op@example.com'])
  for(const {subject,text} of last){assert.match(subject,/deleted soon/);assert.match(text,/3 messages that were held back are still waiting/)}
  assert.deepEqual(await told(13*day),[],'the warning comes once')
  assert.equal(await held(),5);assert.equal(await count('SELECT count(*) n FROM conversations'),0,'telling releases nothing')
  await told(14*day+4*hour);assert.equal(await held(),0)
 }finally{await close()}
}
