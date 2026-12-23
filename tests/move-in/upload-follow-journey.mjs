import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'
import {followInstallation} from './follow-installation.mjs'

const run=promisify(execFile),split=new URL('../../scripts/split-zendesk-export.mjs',import.meta.url).pathname

/** An agent with its own read access to Zendesk uploads changed tickets whole, and undo puts the ticket back. */
export async function uploadFollowJourney(){
 const dir=await mkdtemp(join(tmpdir(),'synthetic-catch-up-')),f=await followInstallation(),{desk,call}=f
 try{
  const ann=desk.customer('Ann Synthetic'),bob=desk.customer('Bob Synthetic'),owner=desk.agent('Desk Owner')
  const old=desk.opens(ann,'Open for years','Is anybody there?',{at:'2021-05-01T09:00:00Z',status:'open'}),solved=desk.opens(bob,'Solved long ago','Thank you',{at:'2021-06-01T09:00:00Z',status:'solved'})
  const upload=async ids=>{const done=await f.upload(desk.file(ids));assert.deepEqual([done.refused,done.plan.rejected,done.job?.state],[undefined,[],'completed']);return done}
  await upload([old,solved]);assert.deepEqual(await f.waiting(),{})
  desk.writes(solved,bob,'It broke again');const fresh=desk.opens(ann,'New','A new question');await upload([solved,fresh])
  assert.deepEqual(Object.keys(await f.waiting()).sort(),[solved,fresh].map(String))
  desk.writes(fresh,owner,'Here is the answer');desk.sets(solved,'solved');await upload([solved,fresh]);assert.deepEqual(await f.waiting(),{})
  desk.writes(solved,bob,'Once more');const last=await upload([solved,fresh]);assert.deepEqual(Object.keys(await f.waiting()),[String(solved)])
  assert.deepEqual(last.plan.tickets.list,[{sourceId:String(solved),replies:1,notes:0,status:{from:'solved',to:'open'}}])
  assert.equal((await call('import.undo',{vendor:'zendesk',planId:last.plan.planId})).job?.state,'undone')
  const back=await f.ticket(solved);assert.deepEqual([back.status,back.other_desk.status,back.excerpt],['solved','solved','It broke again']);assert.deepEqual(await f.waiting(),{})
  // What a real day brings: somebody whose Zendesk profile changed, somebody
  // who wrote before the first file was applied and was not in it, a file that forgot a person, an older file sent late.
  Object.assign(desk.users.get(bob).record,{phone:'+44 20 7946 0000'});desk.writes(solved,bob,'With a new phone number');await upload([solved]);assert.ok((await f.waiting())[solved])
  const cara=desk.customer('Cara Synthetic'),late=desk.opens(cara,'Late','Anybody?',{at:new Date(Date.now()-3_600_000).toISOString(),status:'new'}),whole=desk.file([late]),alone=Buffer.from(whole.toString().split('\n').filter(line=>!line.startsWith('{"user"')).join('\n'))
  assert.deepEqual((await f.upload(alone)).plan.rejected.map(row=>row.kind),['ticket']);await upload([late]);assert.ok((await f.waiting())[late])
  const gone=desk.opens(cara,'Gone','Forget it'),older=desk.file([solved,late,gone]);desk.sets(late,'solved');desk.sets(solved,'solved');desk.deletes(gone)
  await upload([solved,late,gone]);assert.deepEqual(await f.waiting(),{});assert.equal((await f.upload(older)).job.state,'completed');assert.deepEqual(await f.waiting(),{})
  // The split script's catch-up, when a waiting ticket was marked as spam there. The later export still holds an
  // earlier copy of it, and the deleted record has no comments.
  const spam=desk.opens(cara,'Spam','Buy now'),held=desk.file([spam]);await upload([spam]);assert.ok((await f.waiting())[spam])
  desk.deletes(spam);const {ticket}=JSON.parse(desk.file([spam]).toString().trim().split('\n').at(-1)),{comments,...deleted}=ticket
  await mkdir(join(dir,'friday'));await mkdir(join(dir,'monday'))
  await writeFile(join(dir,'friday','export.ndjson'),held);await writeFile(join(dir,'monday','1.ndjson'),held);await writeFile(join(dir,'monday','2.ndjson'),JSON.stringify({ticket:deleted})+'\n')
  await run(process.execPath,[split,'--previous',join(dir,'friday'),join(dir,'monday'),join(dir,'catch-up')])
  for(const {file} of JSON.parse(await readFile(join(dir,'catch-up','report.json'),'utf8')).batches)assert.equal((await f.upload(await readFile(join(dir,'catch-up',file)))).job.state,'completed')
  assert.deepEqual(await f.waiting(),{})
  // Both desks answer. The review says what is new on each ticket, a comment rewritten there is refused alone, and
  // the same file again changes nothing. A customer who wrote here after the answer there still waits.
  const entry=desk.tickets.get(fresh),past=minutes=>new Date(Date.now()-minutes*60_000).toISOString(),email=desk.users.get(ann).record.email
  Object.assign(entry.comments[0],{body:'Rewritten',plain_body:'Rewritten',html_body:'<p>Rewritten</p>'});entry.comments.push({...entry.comments[0],id:49000,author_id:owner,body:'Answered there',plain_body:'Answered there',created_at:past(1)})
  desk.sets(fresh,'open');entry.record.tags=['vip'];const {status}=await f.ticket(fresh)
  await f.app.db.prepare("INSERT INTO email_settings VALUES(?,'Support','support@desk.example.test','in@desk.example.test',1,1)").bind(f.owner.projectId).run()
  await f.app.email(`From: Ann <${email}>\r\nTo: in@desk.example.test\r\nSubject: Re: New [Request #${fresh}]\r\nMessage-ID: <again@example.test>\r\nAuthentication-Results: mx.cloudflare.net; dkim=pass header.d=example.test; dmarc=pass header.from=example.test\r\nMIME-Version: 1.0\r\nContent-Type: text/plain\r\n\r\nWritten here`,{from:email,to:'in@desk.example.test'})
  assert.equal((await f.waiting())[fresh]?.excerpt,'Written here')
  const both=desk.file([fresh]),{plan,job}=await f.upload(both);assert.equal(job.state,'completed')
  assert.deepEqual(plan.tickets,{new:0,changed:1,replies:1,notes:0,statuses:0,list:[{sourceId:String(fresh),replies:1,notes:0,refusedComments:[{sourceId:String(entry.comments[0].id),reason:'source_changed_conflict'}],differs:['tags']}]})
  assert.deepEqual(plan.rejected.map(row=>row.kind),['ticket_comment']);assert.match(plan.whatToDo.source_changed_conflict,/only that comment is left out/)
  const kept=(await f.waiting())[fresh];assert.deepEqual([kept?.excerpt,kept?.status],['Written here',status])
  assert.match((await f.upload(both)).plan.alreadyApplied,/changes nothing/);assert.equal((await f.waiting())[fresh].revision,kept.revision)
  assert.equal(f.left().length,0)
 }finally{await f.app.close();await rm(dir,{recursive:true,force:true})}
}
