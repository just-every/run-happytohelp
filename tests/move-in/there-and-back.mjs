import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {accessToken} from '../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {followInstallation} from './follow-installation.mjs'
import {ADMIN_TOKEN,zendeskAccount} from './zendesk-writes.mjs'

/** The scripts reach the installation over HTTP, as an agent's shell does. */
async function shell(f,zendesk){
 const folder=await mkdtemp(join(tmpdir(),'h2h-back-'))
 const gate=createServer(async(request,response)=>{const parts=[];for await(const part of request)parts.push(part);const answer=await f.app.call('/mcp',{raw:true,body:Buffer.concat(parts).toString(),headers:{Authorization:request.headers.authorization,'Content-Type':'application/json',Accept:request.headers.accept,'MCP-Protocol-Version':'2025-06-18'}});response.writeHead(answer.status,{'Content-Type':'application/json'});response.end(JSON.stringify(answer.data))})
 await new Promise(done=>gate.listen(0,'127.0.0.1',done))
 const env={PATH:process.env.PATH,H2H_AGENT_ORIGIN:'http://127.0.0.1:'+gate.address().port,H2H_AGENT_TOKEN_FILE:join(folder,'agent'),ZENDESK_ORIGIN:zendesk.origin,ZENDESK_TOKEN_FILE:join(folder,'zendesk')}
 await writeFile(env.ZENDESK_TOKEN_FILE,ADMIN_TOKEN+'\n',{mode:0o600})
 const script=async(name,...args)=>{
  await writeFile(env.H2H_AGENT_TOKEN_FILE,await accessToken(f.context),{mode:0o600})
  return new Promise(done=>execFile(process.execPath,[new URL(`../../scripts/${name}.mjs`,import.meta.url).pathname,...args],{env},(error,stdout,stderr)=>{let data;try{data=JSON.parse(stdout)}catch{data=stdout+stderr}done({code:error?.code??0,data})}))
 }
 return {folder,script,async close(){gate.close();await zendesk.close();await rm(folder,{recursive:true,force:true})}}
}

/** A company moves from Zendesk, works here, goes back with everything written in between, and moves here again:
 * with the two scripts of docs/moving-in.md, the agent door and an invented Zendesk that takes writes. */
export async function thereAndBackJourney(){
 const f=await followInstallation({bindings:{EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:'support@example.test',INBOUND_EMAIL_TOKEN:'synthetic-inbound'},outbound:()=>Response.json({id:randomUUID()})}),{desk,call,app,owner}=f
 const notify='Notify requester and CCs of comment update',zendesk=await zendeskAccount(desk,{rules:[notify]}),{folder,script,close}=await shell(f,zendesk)
 try{
  await app.ok(`/api/management/projects/${owner.projectId}/email-settings`,{method:'PUT',token:owner.token,body:{from_name:'Synthetic Support',from_address:'support@example.test',inbound_address:'support@example.test',is_enabled:true}})
  const mail=async(from,subject,text,headers={})=>{const {data}=await app.call('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},body:{messageId:`<${randomUUID()}@example.test>`,to:'support@example.test',from,subject,text,headers}});await f.settle();return data.conversationId}
  const reply=async(id,content)=>{const {ticket}=await call('conversations.read',{id}),sent=await call('conversations.reply',{id,content,revision:ticket.revision,last_message_id:ticket.last_message_id,money:'none'});if(sent.refused)assert.equal((await f.yes(sent.refused.approval.id)).state,'executed');await f.settle()}
  const note=async(id,content,media_ids)=>{const {ticket}=await call('conversations.read',{id});assert.equal((await call('conversations.note',{id,version:ticket.ticket_version,content,...(media_ids?{media_ids}:{})})).refused,undefined)}
  const upload=async ids=>{const done=await f.upload(desk.file(ids));assert.equal(done.refused,undefined,JSON.stringify(done));assert.equal(done.job?.state,'completed');return done}
  const texts=async id=>(await app.sql("SELECT content FROM messages WHERE conversation_id=? AND actor_role<>'system' ORDER BY revision",id)).map(row=>row.content)
  const counts=()=>app.first("SELECT (SELECT count(*) FROM conversations) conversations,(SELECT count(*) FROM messages WHERE actor_role<>'system') messages,(SELECT count(*) FROM contacts) contacts,(SELECT count(*) FROM conversation_notes)+(SELECT count(*) FROM move_in_notes) notes")
  const back=async(name,...since)=>{const to=join(folder,name),out=await script('export-conversations',...since,to);assert.equal(out.code,0,JSON.stringify(out.data));return {to,...out.data}}

  // Before the first move: one ticket of Ann's that waits, one of Carl's that is closed, one nobody touches again.
  const [ann,carl,dora]=['Ann','Carl','Dora'].map(name=>desk.customer(name+' Synthetic')),address=id=>desk.users.get(id).record.email
  const annThere=desk.opens(ann,'Teapot','Is the teapot back?',{at:'2024-01-01T09:00:00Z',status:'pending'}),carlThere=desk.opens(carl,'Lid','Lid lost',{at:'2024-02-01T09:00:00Z',status:'closed'}),quiet=desk.opens(dora,'Old','Old question',{at:'2024-03-01T09:00:00Z',status:'solved'})
  // A note of the team comes with its ticket. Zendesk has it, so it never goes back as a new one.
  desk.writes(annThere,zendesk.admin,'Ann may have 10 off',{open:false})
  // Ann also sent a mail that was only a photo.
  const silent='(No words in this message.)\n\nFiles: teapot.png';desk.writes(annThere,ann,'');desk.tickets.get(annThere).comments.at(-1).attachments.push({id:71,file_name:'teapot.png',content_type:'image/png',size:4});desk.sets(annThere,'pending')
  await upload([annThere,carlThere,quiet])
  const held=async number=>(await f.ticket(number)).id,annHere=await held(annThere)

  // Work here: an answer on Ann's ticket, and Eve and Frank, who first wrote here, Eve with an answer, a note, a file and a promise.
  await reply(annHere,'It is back on Monday')
  const eve='eve@example.test',asked=await mail(eve,'Blue kettle','Where is my kettle?');await mail('frank@example.test','Thanks','Thanks')
  await reply(asked,'It left today')
  const file=await app.ok(`/api/conversations/${asked}/media`,{token:owner.token,raw:true,body:'invented bytes',headers:{'Content-Type':'text/plain','X-Filename':'label.txt'}})
  await note(asked,'Refund agreed on the phone',[file.id])
  const {ticket:{requester_id}}=await call('conversations.read',{id:asked})
  assert.equal((await call('facts.record',{facts:[{kind:'promise',text:'We pay the postage back',due:'2099-01-01',happened_at:new Date().toISOString(),source:'Synthetic ledger',reference:'p-1',customer:requester_id}]})).refused,undefined)

  // One call gives all of that, whole. Without the grant for notes it is refused, not shortened.
  const page=await call('conversations.export'),mine=page.conversations.find(row=>row.id===asked)
  assert.equal(page.conversations.length,3,'the untouched imports stay out');assert.equal(page.next_cursor,null);assert.deepEqual(page.left_out,[])
  assert.deepEqual(mine.messages.map(row=>[row.private,row.author.kind,row.text,row.brought_from,row.files.map(entry=>entry.filename)]),
   [[false,'customer','Where is my kettle?',null,[]],[false,'agent','It left today',null,[]],[true,'agent','Refund agreed on the phone',null,['label.txt']]])
  assert.deepEqual([mine.mark,mine.came_from,mine.requester.email,mine.requester.address_proven,mine.facts[0].due],['happytohelp:'+asked,null,eve,true,'2099-01-01'])
  const anns=page.conversations.find(row=>row.id===annHere)
  assert.deepEqual([anns.came_from.ticket_id,anns.messages.map(row=>row.brought_from?.product??null).sort()],[String(annThere),[null,'zendesk','zendesk','zendesk']]);assert.ok(anns.messages.some(row=>row.text===silent))
  const few=[];let cursor;do{const next=await call('conversations.export',{limit:1,...(cursor?{cursor}:{})});few.push(...next.conversations.map(row=>row.id));cursor=next.next_cursor}while(cursor)
  assert.deepEqual(few,page.conversations.map(row=>row.id),'pages miss and repeat nothing')
  const scopes=f.context.surface;f.context.surface={...scopes,tools:scopes.tools.filter(tool=>tool.scope!=='happytohelp.notes.read')}
  assert.match((await call('conversations.export')).refused.reason,/happytohelp\.notes\.read/);f.context.surface=scopes

  // The way back. No ticket is made while Zendesk could mail a customer about it; a private note reaches no customer.
  const first=await back('first'),before={...await counts()}
  const look=await script('return-to-zendesk',first.to);assert.equal(look.code,0,JSON.stringify(look.data))
  assert.deepEqual([look.data.sent,look.data.new_tickets,look.data.tickets_added_to,look.data.people_created,look.data.switch_off_first[0].title,zendesk.writes.length],[false,2,1,2,notify,0])
  const stopped=await script('return-to-zendesk','--send',first.to);assert.deepEqual([stopped.code,stopped.data.failed.length,stopped.data.new_tickets,stopped.data.messages,zendesk.writes.length],[1,2,0,1,1]);assert.match(stopped.data.failed[0].reason,/Notify requester/)
  zendesk.rules.triggers[0].active=false
  // The line drops once just after Zendesk took a ticket in.
  let cut=true;zendesk.behave=(method,path)=>cut&&path.includes('/imports/')?(cut=false,{after:true}):undefined
  const sent=await script('return-to-zendesk','--send',first.to);assert.equal(sent.code,0,JSON.stringify(sent.data));assert.deepEqual(sent.data.failed,[])
  const marked=[...desk.tickets.values()].filter(row=>row.record.external_id),eveThere=marked.find(row=>row.record.external_id==='happytohelp:'+asked)
  assert.equal(marked.length,2,'the ticket Zendesk took in just before the line dropped is not made twice')
  assert.deepEqual(eveThere.comments.map(row=>[row.public,row.body.split('\n')[0].replace(/ of [^ ]+\. /,' ').replace(/\/[^\]]+\]/,']')]),
   [[true,'Where is my kettle?'],[true,'It left today'],[false,'Refund agreed on the phone'],[false,`Copied from HappyToHelp on ${new Date().toISOString().slice(0,10)}: what no message says. [happytohelp:conversation]`],[false,'Files from HappyToHelp, sent with the private note [happytohelp:files]']])
  assert.match(eveThere.comments[3].body,/promise, due 2099-01-01: We pay the postage back/);assert.equal(eveThere.comments[4].attachments[0].file_name,'label.txt')
  assert.equal(eveThere.comments[0].created_at,mine.messages[0].written_at.replace(/\.\d+Z/,'Z'),'the true time')
  const annNow=desk.tickets.get(annThere);assert.deepEqual([annNow.comments.length,annNow.comments[3].public,annNow.record.external_id],[4,false,null],'and the mail without text is not sent to where it came from');assert.match(annNow.comments[3].body,/\nIt is back on Monday$/)
  const settled=zendesk.writes.length,again=await script('return-to-zendesk','--send',first.to);assert.deepEqual([again.code,zendesk.writes.length],[0,settled],'a second run writes nothing')
  assert.deepEqual(zendesk.mails,[],'no customer had a mail')
  assert.deepEqual(await counts(),before,'nothing changed here')

  // The address points back, and Zendesk's own mails are on again.
  zendesk.rules.triggers[0].active=true
  // Eve answers an old mail and it lands here; one call finds exactly that, and it goes over.
  const returned=new Date().toISOString();await new Promise(done=>setTimeout(done,20))
  assert.deepEqual((await call('conversations.export',{since:returned,customer_wrote:true})).conversations,[])
  desk.writes(annThere,ann,'Monday is fine');desk.writes(eveThere.record.id,zendesk.admin,'Did it arrive?')
  assert.equal(await mail(eve,'Re: Blue kettle','It arrived broken',{'In-Reply-To':await lastMail(app,asked)}),asked,'the late answer lands in the conversation here')
  // A note of the team's own is no customer.
  await note(annHere,'Copied to Zendesk today');assert.equal((await call('conversations.export',{since:returned})).conversations.length,2)
  assert.deepEqual((await call('conversations.export',{since:returned,customer_wrote:true})).conversations.map(row=>row.id),[asked])
  const late=await back('late','--since',returned,'--customer-wrote'),carried=await script('return-to-zendesk','--send',late.to);assert.equal(carried.code,0,JSON.stringify(carried.data))
  assert.deepEqual([carried.data.new_tickets,carried.data.messages],[0,1]);assert.match(eveThere.comments.at(-1).body,/^Copied from HappyToHelp\. .*\(customer\) wrote on .*\nIt arrived broken$/);assert.equal(eveThere.record.status,'open')
  assert.deepEqual(zendesk.mails,[],'and the copy of a late answer mailed nobody')
  desk.writes(eveThere.record.id,zendesk.admin,'A new one is on its way');desk.writes(eveThere.record.id,eveThere.record.requester_id,'And the lid?')

  // Here again, with everything Zendesk holds.
  const second=await upload([...desk.tickets.keys()]),after=await counts()
  assert.deepEqual(second.plan.rejected,[])
  assert.deepEqual(after,{...before,messages:before.messages+5,notes:before.notes+1},'four messages from Zendesk, the late answer and the note written here, nobody and nothing twice')
  assert.deepEqual(await texts(asked),['Where is my kettle?','It left today','It arrived broken','Did it arrive?','A new one is on its way','And the lid?'])
  // Who is still waiting, a customer whose conversation began here among them.
  const waiting=await call('conversations.list',{moved_in:true});assert.equal(waiting.refused,undefined,JSON.stringify(waiting))
  assert.deepEqual((({at,at_iso,...rest})=>rest)(waiting.conversations.find(row=>row.id===asked).moved_in),{last_turn:'customer',source:'zendesk'})
  assert.deepEqual(await texts(annHere),['Is the teapot back?',silent,'It is back on Monday','Monday is fine'])
  await upload([...desk.tickets.keys()]);assert.deepEqual(await counts(),after)
  // Going back once more, the export says of each message whether Zendesk has it, also on a conversation that began here.
  assert.deepEqual((await call('conversations.export')).conversations.find(row=>row.id===asked).messages.filter(row=>row.brought_from).map(row=>[row.text,row.brought_from.product]),[['Did it arrive?','zendesk'],['A new one is on its way','zendesk'],['And the lid?','zendesk']])
 }finally{await close();await app.close()}
}

/** A month of work beside Zendesk: mail that reached both services, a ticket solved here, a second question that an
 * older answer from there does not settle, a visitor without an address, and two answers the mail provider will not take
 * yet. Then a later file, the way back while those two wait, and the file again with everything that went back. */
export async function monthHereJourney(options={}){
 let provider='up';const taken=[]
 const outbound=async request=>{
  if(!request.url.includes('resend'))return new Response(null,{status:503})
  if(provider==='down')return Response.json({name:'daily_quota_exceeded'},{status:429})
  taken.push((await request.json()).text);return Response.json({id:randomUUID()})
 }
 const f=await followInstallation({bindings:{EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:'support@example.test',INBOUND_EMAIL_TOKEN:'synthetic-inbound'},outbound,...options}),{desk,call,app,owner}=f
 const zendesk=await zendeskAccount(desk),{folder,script,close}=await shell(f,zendesk)
 try{
  await app.ok(`/api/management/projects/${owner.projectId}/email-settings`,{method:'PUT',token:owner.token,body:{from_name:'Synthetic Support',from_address:'support@example.test',inbound_address:'support@example.test',is_enabled:true}})
  const address=id=>desk.users.get(id).record.email
  // A mail whose sender the receiving edge has checked. It is in the conversation that this names.
  const mail=async(from,subject,text)=>{
   const id=`<${randomUUID()}@example.test>`
   await app.email(`From: ${from}\r\nTo: support@example.test\r\nSubject: ${subject}\r\nMessage-ID: ${id}\r\nAuthentication-Results: mx.cloudflare.net; dkim=pass header.d=example.test; dmarc=pass header.from=example.test\r\nMIME-Version: 1.0\r\nContent-Type: text/plain\r\n\r\n${text}`,{from,to:'support@example.test'});await f.settle()
   return (await app.first('SELECT c.id FROM conversations c JOIN messages m ON m.conversation_id=c.id JOIN contacts p ON p.id=m.actor_id WHERE p.email=? AND trim(m.content)=? ORDER BY m.created_at DESC',from,text))?.id
  }
  const reply=async(id,content)=>{const {ticket}=await call('conversations.read',{id}),sent=await call('conversations.reply',{id,content,revision:ticket.revision,last_message_id:ticket.last_message_id,money:'none'});if(sent.refused)assert.equal((await f.yes(sent.refused.approval?.id)).state,'executed',JSON.stringify(sent.refused));await f.settle()}
  const solve=async id=>call('conversations.status',{id,status_id:'solved',version:(await call('conversations.read',{id})).ticket.ticket_version})
  const upload=async ids=>{const done=await f.upload(desk.file(ids));assert.deepEqual([done.refused,done.job?.state,done.plan?.rejected],[undefined,'completed',[]],JSON.stringify(done));return done.plan}
  const held=async number=>(await f.ticket(number)).id
  /** Every conversation with its state and its words. */
  const all=async()=>Object.fromEntries((await app.sql("SELECT c.id,c.status_category state,(SELECT json_group_array(content) FROM (SELECT trim(m.content) content FROM messages m WHERE m.conversation_id=c.id AND m.actor_role<>'system' ORDER BY m.revision)) words FROM conversations c")).map(({id,state,words})=>[id,[state,...JSON.parse(words)]]))
  const people=()=>app.first('SELECT (SELECT count(*) FROM contacts) people,(SELECT count(*) FROM conversation_notes)+(SELECT count(*) FROM move_in_notes) notes')

  const [ann,bob,cleo,dan,fay]=['Ann','Bob','Cleo','Dan','Fay'].map(name=>desk.customer(name+' Synthetic')),since=(month,status)=>({at:`2024-0${month}-01T09:00:00Z`,status})
  const teapot=desk.opens(ann,'Teapot','Is the teapot back?',since(1,'open')),kettle=desk.opens(bob,'Kettle','Kettle leaks',since(2,'solved')),cup=desk.opens(cleo,'Cup','Is the cup blue?',since(3,'open')),old=desk.opens(dan,'Old','Old question',since(4,'solved')),tray=desk.opens(fay,'Tray','Tray bent',since(5,'open'))
  await upload([teapot,kettle,cup,old,tray])
  const [annHere,bobHere,cleoHere,danHere,fayHere]=await Promise.all([teapot,kettle,cup,old,tray].map(held))

  await reply(annHere,'It is back on Monday');assert.equal((await solve(annHere)).refused,undefined)
  // Zendesk answered Cleo just before she asked here about something else.
  const pause=()=>new Promise(done=>setTimeout(done,1100)),cups=`Re: Cup [Request #${cup}]`
  assert.equal(await mail(address(cleo),cups,'And is it deep?'),cleoHere);await pause()
  desk.writes(cup,zendesk.admin,'Blue and deep');desk.tickets.get(cup).comments.at(-1).created_at=new Date().toISOString();await pause()
  assert.equal(await mail(address(cleo),'Saucer','Do you sell the saucer alone?'),cleoHere)
  const saying=async words=>(await app.first('SELECT id FROM messages WHERE conversation_id=? AND trim(content)=?',cleoHere,words)).id,cupAsked=await saying('Is the cup blue?'),saucerAsked=await saying('Do you sell the saucer alone?')
  const asks=async()=>{const {reason=''}=(await solve(cleoHere)).refused??{};return [cupAsked,saucerAsked].filter(id=>reason.includes(id))}
  assert.deepEqual(await asks(),[cupAsked,saucerAsked])
  // Bob's mail reached both services. He wrote more to Zendesk.
  assert.equal(await mail(address(bob),`Re: Kettle [Request #${kettle}]`,'It leaks again'),bobHere)
  desk.writes(kettle,bob,'It leaks again');desk.writes(kettle,bob,'It leaks again, at the lid')
  await reply(bobHere,'A new one leaves today')
  // Ivy's first mail reached both too. Gus wrote only here.
  const ivy=desk.customer('Ivy Synthetic'),ivyHere=await mail(address(ivy),'Spoon','Is the spoon silver?'),spoon=desk.opens(ivy,'Spoon','Is the spoon silver?')
  const gus='gus@example.test',gusHere=await mail(gus,'Blue plate','Where is my plate?');await reply(gusHere,'It left today')
  // A visitor in the website chat who gave no address.
  const headers={Origin:app.origin},{widget_key:widgetKey}=await app.first('SELECT widget_key FROM projects WHERE id=?',owner.projectId),visitor=await app.ok('/api/identity/widget/session',{headers,body:{widgetKey,name:'Zeno Synthetic'}}),{id:zenoHere}=await app.ok('/api/conversations',{headers,token:visitor.token,body:{projectId:owner.projectId}})
  await app.ok(`/api/conversations/${zenoHere}/messages`,{headers,token:visitor.token,body:{localId:randomUUID(),content:'Is the jug still made?',expectedRevision:0}});await reply(zenoHere,'Again in autumn')
  // The mail provider has used up its quota, and two answers wait for it.
  provider='down';await mail(address(fay),`Re: Tray [Request #${tray}]`,'Did you see the photo?');await reply(fayHere,'Yes, a new tray is on its way')
  assert.equal(await mail(gus,`Re: Blue plate`,'It came broken'),gusHere);await reply(gusHere,'Then another one leaves today')

  // The later file holds everything Zendesk has now.
  const later=await upload([...desk.tickets.keys()]),spoonHere=await held(spoon),note=id=>later.unmapped.find(row=>row.sourceId===String(id))?.reasons
  const here={
   [annHere]:['solved','Is the teapot back?','It is back on Monday'],
   [bobHere]:['open','Kettle leaks','It leaks again','A new one leaves today','It leaks again, at the lid'],
   [cleoHere]:['open','Is the cup blue?','And is it deep?','Do you sell the saucer alone?','Blue and deep'],
   [danHere]:['solved','Old question'],
   [fayHere]:['open','Tray bent','Did you see the photo?','Yes, a new tray is on its way'],
   [ivyHere]:['new','Is the spoon silver?'],[spoonHere]:['new','Is the spoon silver?'],
   [gusHere]:['open','Where is my plate?','It left today','It came broken','Then another one leaves today'],
   [zenoHere]:['open','Is the jug still made?','Again in autumn']}
  assert.deepEqual(await all(),here,'each message once, in its own conversation')
  assert.ok(note(desk.tickets.get(kettle).comments[1].id).includes('mail_already_here')&&note(spoon).includes('same_mail_here:'+ivyHere))
  // The older answer settles the first question only, for the list of who waits as for Solve. A file that says solved is not asked.
  assert.deepEqual(await asks(),[saucerAsked])
  assert.equal((await call('conversations.list',{needs_reply:true})).conversations.some(row=>row.id===cleoHere),true)
  desk.sets(cup,'solved');await upload([cup]);here[cleoHere][0]='solved';assert.deepEqual(await all(),here)

  // The way back while two answers wait: Zendesk's team reads that they had not left, and no customer's words are lost.
  const back=async name=>{const to=join(folder,name),out=await script('export-conversations',to);assert.equal(out.code,0,JSON.stringify(out.data));const sent=await script('return-to-zendesk','--send',to);assert.deepEqual([sent.code,sent.data.failed],[0,[]],JSON.stringify(sent.data));return {...out.data,sent:sent.data}}
  const first=await back('first'),there=id=>[...desk.tickets.values()].find(row=>row.record.external_id==='happytohelp:'+id),lines=entry=>entry.comments.map(row=>[row.public,row.body])
  assert.equal(first.waiting_mail.answers,2);assert.ok(Date.parse(first.waiting_mail.tried_until)>Date.now()+20*3_600_000);assert.equal(first.sent.not_sent_yet,2)
  const waits=(entry,words)=>lines(entry).filter(([,text])=>text.includes(words)).map(([open,text])=>[open,/^Not sent yet\. .*\nIts mail had not left when this was copied\. HappyToHelp tries again until \d{4}-/.test(text)])
  assert.deepEqual([waits(desk.tickets.get(tray),'Yes, a new tray'),waits(there(gusHere),'Then another one')],[[[false,true]],[[false,true]]])
  assert.deepEqual(lines(there(gusHere)).slice(0,3),[[true,'Where is my plate?'],[true,'It left today'],[true,'It came broken']])
  assert.ok(lines(there(zenoHere)).some(([open,text])=>!open&&text.includes('gave no email address, so an answer from here reaches nobody')))
  assert.deepEqual([desk.tickets.get(teapot).record.status,desk.tickets.get(old).comments.length],['solved',1]);assert.deepEqual(zendesk.mails,[])

  // They leave. The next run says so once, and copies nothing twice.
  provider='up';app.ahead=120_000;for(let turn=0;turn<3;turn++){await app.scheduled();await f.settle()}app.ahead=0
  for(const words of ['Yes, a new tray','Then another one'])assert.equal(taken.filter(text=>text.includes(words)).length,1)
  const second=await back('second');assert.equal(second.waiting_mail,undefined);assert.deepEqual([second.sent.new_tickets,second.sent.messages,second.sent.not_sent_yet],[0,0,0])
  for(const entry of [desk.tickets.get(tray),there(gusHere)])assert.equal(lines(entry).filter(([open,text])=>!open&&/^The answer of .* has left HappyToHelp since/.test(text)).length,1)
  const writes=zendesk.writes.length;await back('third');assert.equal(zendesk.writes.length,writes)

  // Here again. The copies bring only what was written there since.
  desk.writes(there(gusHere).record.id,there(gusHere).record.requester_id,'Thank you, it is whole')
  const before=await people();await upload([...desk.tickets.keys()]);here[gusHere].push('Thank you, it is whole')
  assert.deepEqual(await all(),here,'nothing doubled, nothing missing, nothing in another conversation');assert.deepEqual(await people(),before)
  await upload([...desk.tickets.keys()]);assert.deepEqual(await all(),here)
 }finally{await close();await app.close()}
}
/** The Message-ID of the last mail this conversation sent, which a customer's mail program answers. */
const lastMail=async(app,id)=>{const sent=app.requests.filter(row=>row.body.includes('Blue kettle')&&row.url.includes('resend')).map(row=>JSON.parse(row.body));return sent.at(-1)?.headers?.['Message-ID']??sent.at(-1)?.headers?.['Message-Id']}
