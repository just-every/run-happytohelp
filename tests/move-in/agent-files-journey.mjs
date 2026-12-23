import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {createHash,randomBytes,randomUUID,webcrypto} from 'node:crypto'
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'
import {startApp} from '../journeys/kit/app.mjs'
import {customer,history} from './helpscout-fixtures.mjs'
import {conversationsWentOn} from './went-on.mjs'
import {accessToken,autonomousPolicy,policyEnvelope,seconds,signJws} from '../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const run=promisify(execFile),at='2026-12-01T09:00:00Z',split=new URL('../../scripts/split-zendesk-export.mjs',import.meta.url).pathname
const lines=rows=>rows.map(row=>JSON.stringify(row)).join('\n')+'\n'
const person=(id,name)=>({user:{id,name,email:`customer-${id}@example.test`,role:'end-user',created_at:at,updated_at:at}})
const ticket=(id,status,comments,requester=10)=>({ticket:{id,requester_id:requester,submitter_id:requester,subject:`Synthetic order ${id}`,status,created_at:at,updated_at:`2026-12-0${comments.length}T09:00:00Z`,via:{channel:'email'},
 comments:comments.map(([author_id,body,open=true,file],index)=>({id:id*100+index,author_id,body,public:open,created_at:`2026-12-0${index+1}T09:00:00Z`,...(file?{plain_body:body,html_body:'<p>&nbsp;</p>',attachments:[{id:id*1000+index,file_name:file,content_type:'image/png',size:4}]}:{})}))}})

// Intercom's documented shapes (Data API 2.16): the opening message is the source, everything after it a part.
const talker=(id,email,name=null)=>({type:'contact',id,name,email,created_at:1796115600,updated_at:1796115600})
const talk=(id,who,parts,opening={})=>({type:'conversation',id:String(id),created_at:1796115600,updated_at:1796115600+parts.length*60,title:null,state:'open',channel:{initial:'messenger'},
 source:{id:`source-${id}`,type:'messenger',subject:'',body:`<p>Synthetic question ${id}</p>`,author:{type:'user',id:who},attachments:[],...opening},contacts:{type:'contact.list',contacts:[{type:'contact',id:who}]},
 conversation_parts:{type:'conversation_part.list',total_count:parts.length,conversation_parts:parts.map(([part_type,type,body],index)=>({type:'conversation_part',id:`${id}-${index}`,part_type,body,author:{type,id:type==='user'?who:'staff-1'},attachments:[],created_at:1796115660+index*60,updated_at:1796115660+index*60}))}})

/** A company's own agent moves an account that needs more than one file. Every file
 * after the first adds to the earlier ones, what arrived is compared with what was
 * there, the customers still waiting can be found, and mail that reached the old
 * product after the export follows without anybody's edit here being lost. */
export async function agentFilesJourney(){
 const dir=await mkdtemp(join(tmpdir(),'synthetic-agent-files-')),origin='https://support.example.test',issuer='https://business.example.test',email='owner@example.test',installation=randomUUID(),setupToken=randomUUID()
 const pair=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),keys={current:await webcrypto.subtle.exportKey('jwk',pair.publicKey)}
 const app=await startApp({origin,captureQueue:true,bindings:{APP_ORIGIN:origin,OWNER_EMAIL:email,H2H_SETUP_OWNER_EMAIL:email,H2H_SETUP_TOKEN:setupToken,RER_INSTALLATION_ID:installation,RER_MANAGEMENT_ORIGIN:issuer,RER_IMPORT_DOOR:'on',
  RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installation,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(keys),
  RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installation,email,keys}),INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64')}})
 try{
  const owner=await app.ok('/api/identity/bootstrap',{body:{setupToken,email,password:randomUUID(),allowedOrigin:origin}}),sub=randomUUID(),iat=seconds()
  const context={origin,signer:{issuer,installationId:installation,kid:'current',privateKey:pair.privateKey},person:{email,sub},business:'synthetic-business',agentId:randomUUID(),consent:randomUUID(),revision:0,seq:0,
   surface:JSON.parse(await readFile(new URL('../../agent-surface.json',import.meta.url),'utf8'))}
  await app.ok('/api/rer/business-settings',{body:{settings:await signJws(pair.privateKey,'current','rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installation,business:context.business,email,owner_id:sub,jti:randomUUID(),iat,exp:iat+300,rev:1,values:{},logo:null,team:null})}})
  await app.ok('/api/rer/agent-policy',{body:{policy:(await policyEnvelope(context,autonomousPolicy())).policy}})
  const token=await accessToken(context)
  const call=async(name,args={},{as=token,key=randomUUID(),headers={}}={})=>{
   const {data}=await app.call('/mcp',{token:as,headers:{Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-06-18',...headers},body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name:'happytohelp.'+name,arguments:{...args,idempotency_key:key}}}})
   const refused=data.error?.data??data.result?._meta?.['com.runeditrun/error']??(data.code?data:undefined)
   return refused?{refused}:data.result.structuredContent
  }
  const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),CHUNK=65536
  const upload=async(bytes,vendor='zendesk',as)=>{
   const totalChunks=Math.ceil(bytes.length/CHUNK);let uploadId
   for(let index=0;index<totalChunks;index++){const part=bytes.subarray(index*CHUNK,(index+1)*CHUNK);({uploadId}=await call('import.upload',{vendor,...(uploadId?{uploadId}:{}),name:'batch.ndjson',bundleSha256:sha(bytes),totalBytes:bytes.length,totalChunks,index,chunkSha256:sha(part),base64:part.toString('base64')},{as}))}
   return uploadId
  }
  const review=async(bytes,vendor='zendesk',as)=>call('import.plan',{vendor,uploadId:await upload(bytes,vendor,as)},{as})
  const apply=async(plan,vendor='zendesk')=>{let result;do result=await call('import.apply',{vendor,planId:plan.planId,reviewedFingerprint:plan.fingerprint});while(!result.refused&&result.job.state!=='completed');return result}
  const move=async folder=>{const plans=[];for(const {file} of JSON.parse(await readFile(join(folder,'report.json'),'utf8')).batches){const plan=await review(await readFile(join(folder,file)));assert.deepEqual([plan.refused,plan.rejected],[undefined,[]],file);assert.equal((await apply(plan)).job?.state,'completed',file);plans.push(plan)}return plans}

  // Two batches: the second repeats the customer the first one brought in.
  const long='Synthetic history. '.repeat(2000),past=Array(4).fill([10,long]),friday=join(dir,'friday'),monday=join(dir,'monday')
  await mkdir(friday);await mkdir(monday)
  await writeFile(join(friday,'tickets.json'),lines([ticket(1,'open',[...past,[10,'Any news?'],[10,'Synthetic private remark',false]]),ticket(2,'closed',past),ticket(3,'pending',[[10,'Does it fit?'],[11,'Which size?']],10)]))
  await writeFile(join(friday,'users.json'),lines([person(10,'Synthetic Customer'),person(11,'Second Customer')]))
  await run(process.execPath,[split,friday,join(dir,'first')])
  const first=JSON.parse(await readFile(join(dir,'first','report.json'),'utf8'));assert.equal(first.batches.length,2);assert.deepEqual(first.export.not_solved,['1','3'])
  const [one,two]=await move(join(dir,'first'))
  const proof=await Promise.all([one,two].map(plan=>call('import.status',{vendor:'zendesk',planId:plan.planId})))
  for(const {arrived} of proof){assert.equal(arrived.same,arrived.records);assert.deepEqual(arrived.differs,[])}
  assert.equal(proof.reduce((sum,{arrived})=>sum+arrived.public_messages,0),first.export.public_comments)
  assert.equal(proof.reduce((sum,{arrived})=>sum+arrived.private_notes,0),first.export.private_comments)
  assert.equal((await apply(one)).job?.state,'completed','a file applied earlier is still done after a later one')

  // A ticket refused in an applied file is remembered: sent again, it is named as refused, never counted as here.
  const orphan=ticket(8,'open',[[99,'Whose is this?']],99),refusing=await review(Buffer.from(lines([orphan,person(20,'Spare One')])))
  assert.deepEqual(refusing.rejected.map(row=>row.sourceId),['8'])
  // People who write for the first time while a review waits are matched before it is applied, a hundred in one call.
  const newcomers=async count=>{for(let index=0;index<count;index++)await app.db.prepare('INSERT INTO contacts(id,project_id,email,name,created_at) VALUES(?,?,?,?,1)').bind(randomUUID(),owner.projectId,randomUUID()+'@example.test','Newcomer').run()}
  await newcomers(101)
  const matching=await apply(refusing)
  assert.deepEqual([matching.refused?.code,matching.refused?.retryable],['move_in_contact_index_retry',true],JSON.stringify(matching));assert.match(matching.refused.reason,/Call again/)
  assert.equal((await apply(refusing)).job?.state,'completed')
  const resent=await review(Buffer.from(lines([orphan,person(21,'Spare Two')])))
  assert.deepEqual(resent.refusedEarlier.map(({kind,sourceId})=>[kind,sourceId]),[['ticket','8']])
  // While that review waits, no other can start. The refusal names it, and says to its own agent that discard drops it.
  const spare=Buffer.from(lines([person(22,'Spare Three')])),mine=(await review(spare)).refused,theirs=(await review(Buffer.from(lines([person(23,'Spare Four')])),'zendesk',await accessToken({...context,agentId:randomUUID(),consent:randomUUID()}))).refused
  for(const refused of [mine,theirs])assert.deepEqual([refused.code,refused.planId],['namespace_has_pending_import',resent.planId],JSON.stringify(refused))
  assert.ok(mine.reason.includes(`Your review ${resent.planId}`)&&mine.reason.includes('drop it with happytohelp.import.discard'));assert.match(theirs.reason,/Another agent or connection made it/)
  assert.equal((await call('import.discard',{vendor:'zendesk',id:mine.planId})).refused,undefined);const free=await review(spare);assert.equal(free.refused,undefined);assert.equal((await call('import.discard',{vendor:'zendesk',id:free.planId})).refused,undefined)
  assert.equal((await call('import.undo',{vendor:'zendesk',planId:refusing.planId})).job?.state,'undone')

  // A file taken back while a newer one stands leaves the newer one whole, and its records can come in again.
  const spares=async()=>(await app.sql("SELECT email FROM contacts WHERE project_id=? AND email IN ('customer-30@example.test','customer-31@example.test') ORDER BY email",owner.projectId)).map(row=>row.email)
  const older=await review(Buffer.from(lines([person(30,'Spare Five')])));assert.equal((await apply(older)).job?.state,'completed')
  const newer=await review(Buffer.from(lines([person(31,'Spare Six')])));assert.equal((await apply(newer)).job?.state,'completed')
  assert.equal((await call('import.undo',{vendor:'zendesk',planId:older.planId})).job?.state,'undone');assert.deepEqual(await spares(),['customer-31@example.test'])
  const anew=await review(Buffer.from(lines([person(30,'Spare Five')])));assert.equal(anew.refused,undefined,JSON.stringify(anew.refused));assert.equal((await apply(anew)).job?.state,'completed')
  assert.equal((await spares()).length,2)
  for(const {planId} of [anew,newer])assert.equal((await call('import.undo',{vendor:'zendesk',planId})).job?.state,'undone')

  // A refused file says what and where, never the value.
  const bad=await review(Buffer.from(lines([person(12,'Third'),{ticket:{...ticket(9,'open',[[12,'Hello']]).ticket,comments:[{id:900,author_id:12,body:'Hello',public:true,created_at:at,attachments:[{id:5,file_name:'a.txt',content_url:'https://files.example.test/a.txt?token=synthetic',size:1}]}]}}])))
  assert.equal(bad.refused.code,'source_raw_reader_failed');assert.equal(bad.refused.details?.line??bad.refused.line,2,JSON.stringify(bad.refused));assert.ok(!JSON.stringify(bad).includes('synthetic'))

  // Questions from before the move stay out of needs_reply and are listed as moved in.
  assert.deepEqual((await call('conversations.list',{needs_reply:true})).conversations,[])
  const waiting=async()=>Object.fromEntries((await call('conversations.list',{moved_in:true})).conversations.map(row=>[row.moved_in.source_ticket_id,row]))
  const open=await waiting()
  assert.deepEqual(Object.keys(open).sort(),['1','3']);assert.equal(open[1].moved_in.last_turn,'customer');assert.equal(open[1].needs_reply_message_id,null);assert.equal(open[1].reply_state,'unknown');assert.equal(open[1].note_count,1)
  const [closed]=(await call('conversations.list',{source_ticket_id:'#2'})).conversations;assert.equal(closed.status,'closed')

  // Mail that reached the old product after the export, for a customer renamed here since.
  await app.ok(`/api/management/projects/${owner.projectId}/contacts/${open[1].requester_id}`,{token:owner.token,method:'PUT',body:{name:'Renamed Here'}})
  await writeFile(join(monday,'tickets.json'),lines([ticket(1,'solved',[...past,[10,'Any news?'],[10,'Synthetic private remark',false],[10,'It came, thank you.']]),ticket(4,'new',[[10,'One more thing']])]))
  await writeFile(join(monday,'users.json'),lines([person(10,'Synthetic Customer')]))
  await run(process.execPath,[split,'--previous',friday,monday,join(dir,'second')])
  const second=JSON.parse(await readFile(join(dir,'second','report.json'),'utf8'));assert.deepEqual(second.changed_since_previous,[{kind:'ticket',id:'1',field:'status',from:'open',to:'solved'}])
  const later=await move(join(dir,'second')),now=await waiting()
  assert.deepEqual(Object.keys(now).sort(),['3','4'],'solved there after a last thank you, so finished here too');const [done]=(await call('conversations.list',{source_ticket_id:'1'})).conversations;assert.deepEqual([done.status,done.other_desk.status,done.requester.name,done.excerpt],['solved','solved','Renamed Here','It came, thank you.'])
  for(const plan of later.toReversed())assert.equal((await call('import.undo',{vendor:'zendesk',planId:plan.planId})).job?.state,'undone')
  const undone=await waiting();assert.deepEqual(Object.keys(undone).sort(),['1','3']);assert.equal(undone[1].excerpt,'Any news?');assert.equal(undone[1].requester.name,'Renamed Here')

  // A company that lived in Intercom: its agent sends the API's own answers through the same door.
  const intercom=[talker('ada','ada@example.test'),talk(1,'ada',[['close','admin','<p>Goodbye</p>'],['open','user','<p>It broke again</p>'],['close','admin',null]]),talker('visitor',null),talker('nameless-a',''),talker('nameless-b',''),talk(2,'visitor',[],{attachments:[{type:'upload',name:'plan.pdf',url:'https://files.example.test/plan.pdf',content_type:'application/pdf',filesize:4}]}),talk(3,'ada',[],{body:null,attachments:[{type:'upload',name:'error.png',url:'https://files.example.test/error.png',content_type:'image/png',filesize:4}]})]
  const chats=await review(Buffer.from(lines(intercom)),'intercom');assert.deepEqual([chats.refused,chats.rejected],[undefined,[]])
  assert.equal((await apply(chats,'intercom')).job?.state,'completed')
  const {arrived}=await call('import.status',{vendor:'intercom',planId:chats.planId});assert.equal(arrived.same,arrived.records)
  const talks=async()=>Object.fromEntries((await call('conversations.list',{moved_in:true})).conversations.filter(row=>row.moved_in.source==='intercom').map(row=>[row.moved_in.source_ticket_id,row]))
  const chatted=await talks();assert.deepEqual(Object.keys(chatted).sort(),['1','2','3'],'a visitor who never left an address came along too')
  assert.equal(chatted[1].excerpt,'It broke again','what a customer wrote to reopen a conversation came along');assert.equal(arrived.public_messages,5)
  assert.equal(chatted[3].excerpt.replace(/\s+/g,' '),'(No words in this message.) File left in Intercom: error.png','a message that was only a file says so and names it')
  assert.match(chatted[2].excerpt,/^Synthetic question 2\s+File left in Intercom: plan\.pdf$/,'a message with words names the file that stayed behind too')
  // As the plan tool says: what was written in Intercom since comes with a later file.
  const wentOn=await review(Buffer.from(lines([talker('visitor',null),talk(2,'visitor',[['comment','user','<p>Anybody there?</p>']])])),'intercom')
  assert.deepEqual(wentOn.rejected,[]);assert.equal((await apply(wentOn,'intercom')).job?.state,'completed')
  assert.equal((await talks())[2].excerpt,'Anybody there?')
  const undo=async(plan,vendor)=>{let result;do result=await call('import.undo',{vendor,planId:plan.planId});while(!result.refused&&result.job.state!=='undone');return result}
  for(const vendor of ['intercom','freshdesk'])await conversationsWentOn(vendor,{app,owner,call,apply,undo,review})

  // An answer in the words of the company's own help article, published here before the move: from its agent, in a
  // later file and on the Move in page it comes in word for word.
  const article='To return a parcel, open your order, choose Return and print the label. We pay the postage within thirty days.',page=`/api/move-in/projects/${owner.projectId}/imports`
  const stands=async id=>(await app.sql('SELECT m.content,1 open,m.created_at at FROM messages m JOIN move_in_conversations d ON d.conversation_id=m.conversation_id WHERE d.source_id=?1 UNION ALL SELECT n.content,0,n.created_at FROM move_in_notes n JOIN move_in_conversations d ON d.conversation_id=n.conversation_id WHERE d.source_id=?1 ORDER BY open DESC,at',id)).map(row=>[row.content.trim(),row.open])
  const brings=async rows=>{const plan=await review(Buffer.from(lines(rows)));assert.deepEqual([plan.refused,plan.rejected],[undefined,[]]);assert.equal((await apply(plan)).job?.state,'completed');return plan}
  await app.ok(`/api/knowledge/${owner.projectId}/articles`,{token:owner.token,body:{title:'Returning a parcel',content:article,status:'published'}})
  const repeats=[[40,'How do I return it?'],[40,article],[40,article,false]],told=[['How do I return it?',1],[article,1],[article,0]]
  await brings([person(40,'Paula Synthetic'),ticket(60,'solved',repeats,40)]);assert.deepEqual(await stands('60'),told)
  await brings([person(40,'Paula Synthetic'),ticket(60,'solved',[...repeats,[40,article]],40)]);assert.deepEqual(await stands('60'),[...told.slice(0,2),[article,1],told[2]])
  // A mail that was only a file, a note that is one, and a mail with nothing at all keep their ticket whole. Each says
  // that it had no text, and a later file finds it unchanged.
  const none='(No words in this message.)',silent=[[42,'Where is it?'],[42,'',true,'photo.png'],[42,' ',false,'label.png'],[42,'']],quiet=[['Where is it?',1],[`${none}\n\nFiles: photo.png`,1],[none,1],[`${none}\n\nFiles: label.png`,0]],pia=person(42,'Pia Synthetic')
  await brings([pia,ticket(62,'open',silent,42)]);assert.deepEqual(await stands('62'),quiet)
  const mailed=await app.first("SELECT m.actor_role,m.created_at,json_extract(s.author_json,'$.name') name FROM messages m JOIN move_in_message_sources s ON s.message_id=m.id WHERE s.source_id='6201'");assert.deepEqual(mailed,{actor_role:'contact',created_at:Date.parse('2026-12-02T09:00:00Z'),name:'Pia Synthetic'})
  assert.equal((await waiting())[62].moved_in.last_turn,'customer','as for mail that arrives here without text')
  const more=[...silent,[42,'Hello?'],[42,'']],grown=await brings([pia,ticket(62,'open',more,42)]);assert.deepEqual(grown.tickets.list.map(row=>[row.replies,row.notes,row.refusedComments]),[[2,0,undefined]])
  assert.deepEqual(await stands('62'),[...quiet.slice(0,3),['Hello?',1],[none,1],quiet[3]])
  // Words that stand there now where there were none are a change, and only that comment is left out.
  const filled=await review(Buffer.from(lines([pia,ticket(62,'solved',[...more.slice(0,3),[42,'It came'],...more.slice(4)],42)])));assert.deepEqual(filled.rejected.map(({kind,sourceId,reason})=>[kind,sourceId,reason]),[['ticket_comment','6203','source_changed_conflict']])
  assert.equal((await call('import.discard',{vendor:'zendesk',id:filled.planId})).refused,undefined)
  // The very same file says that what it refused is still missing. In another file the ticket comes in, whole and once.
  const lacking=[person(44,'Spare Seven'),ticket(63,'open',[[43,'And this?'],[43,'',true,'lid.png']],43)],turned=await review(Buffer.from(lines(lacking)));assert.deepEqual(turned.rejected.map(row=>row.sourceId),['63']);assert.equal((await apply(turned)).job?.state,'completed')
  const same=await review(Buffer.from(lines(lacking)));assert.equal(same.planId,turned.planId);assert.match(same.alreadyApplied,/refused did not come in with it, and may now: send those records again in another file/)
  for(const more of [[],[person(45,'Spare Eight')]]){assert.equal((await brings([...lacking,person(43,'Quin Synthetic'),...more])).refusedEarlier,undefined);assert.deepEqual(await stands('63'),[['And this?',1],[`${none}\n\nFiles: lid.png`,1]])}
  // Help Scout keeps the names of its files elsewhere.
  const scout=history(901,8);Object.assign(scout.page._embedded.threads[2],{body:'',_embedded:{attachments:[{id:1,filename:'kettle.png',mimeType:'image/png',size:4}]}});scout.page._embedded.threads[1].body=null
  const helped=await review(Buffer.from(lines([customer(8,'person8@example.test'),scout.conversation,scout.page])),'helpscout');assert.deepEqual([helped.refused,helped.rejected],[undefined,[]]);assert.equal((await apply(helped,'helpscout')).job?.state,'completed')
  assert.deepEqual(await stands('901'),[[`${none}\n\nFiles: kettle.png`,1],['Historical reply',1],[none,0]])

  const settle=async()=>{for(let jobs;(jobs=await app.takeJobs()).length;)await app.runJobs(jobs.filter(job=>job.type==='move-in'))}
  const {data:given}=await app.ok(page+'?vendor=zendesk',{method:'POST',token:owner.token,raw:true,headers:{'X-Import-Filename':'page.jsonl','X-Import-Schema':'2.16','Content-Type':'application/octet-stream'},body:lines([person(41,'Paul Synthetic'),ticket(61,'solved',repeats.map(([,...said])=>[41,...said]),41)])})
  await settle();await app.ok(`${page}/${given.id}/apply`,{token:owner.token,body:{fingerprint:(await app.ok(`${page}/${given.id}`,{token:owner.token})).data.plan.fingerprint}});await settle()
  const {data:onPage}=await app.ok(`${page}/${given.id}`,{token:owner.token});assert.deepEqual([onPage.state,onPage.error],['completed',null]);assert.deepEqual(await stands('61'),told)

  // The database gives up on a preview, and on noting that it failed. The same call is told to wait, then runs.
  const file={vendor:'zendesk',uploadId:await upload(Buffer.from(lines([person(10,'Synthetic Customer'),ticket(5,'open',[[10,'Is it on its way?']])])))},key=randomUUID()
  const cut={'x-test-fault':'d1-overloaded','x-test-statement':'INSERT INTO ik_door_plans|UPDATE agent_door_calls'}
  assert.equal((await call('import.plan',file,{key,headers:cut})).refused.code,'agent_door_unavailable')
  const early=(await call('import.plan',file,{key})).refused;assert.equal(early.code,'call_in_progress');assert.match(early.reason,/same key, in two minutes/)
  await app.sql('UPDATE agent_door_calls SET created_at=created_at-120000 WHERE key=?',key)
  const again=await call('import.plan',file,{key});assert.deepEqual([again.refused,again.rejected],[undefined,[]]);assert.equal((await call('import.plan',file,{key})).planId,again.planId)
  assert.equal((await call('import.discard',{vendor:'zendesk',id:again.planId})).refused,undefined)

  // Closed imports say who can open them.
  await app.ok(`/api/move-in/projects/${owner.projectId}/business-imports`,{token:owner.token,body:{enabled:false}})
  const byOwner=(await call('import.plan',file)).refused;assert.equal(byOwner.code,'not_found');assert.match(byOwner.reason,/Only its owner can turn them on again/)
  await app.configure({RER_IMPORT_DOOR:'off'})
  const bySwitch=(await call('import.plan',file)).refused;assert.equal(bySwitch.code,'not_found');assert.match(bySwitch.reason,/Ask the owner to allow them.*RER_IMPORT_DOOR/)
  const extra=Buffer.from(lines([person(30,'Third Customer')])),part={bundleSha256:sha(extra),totalBytes:extra.length,totalChunks:1,index:0,chunkSha256:sha(extra),base64:extra.toString('base64')}
  const staged=await app.call('/api/rer/agent-import/uploads',{token,headers:{'X-Import-Vendor':'zendesk'},body:{name:'batch.ndjson',...part}});assert.deepEqual(staged.data,{error:'not_found',reason:bySwitch.reason})
  assert.equal(app.requests.length,0,'a move sends nothing')
 }finally{await app.close();await rm(dir,{recursive:true,force:true})}
}
