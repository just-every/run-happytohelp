import {restrictedDraft} from './restricted-draft.mjs'
import supportFixtures from './support-phase-fixtures.mjs'
import {readFile} from 'node:fs/promises'
import {draftUpgradeJourney} from './draft-upgrade.mjs'
import {starterHelpJourney} from './starter-help.mjs'
import {conversationIds} from './conversation-ids.mjs'
import {agentStepsJourney,queueStepsJourney} from './agent-steps.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {accessToken,autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {resolveArgs} from '../../../src/vendor/agent-base/modules/agent-door/conformance/protocol.mjs'
import {archivePolicy} from '../../../scripts/installer/portability-policy.mjs'

// Functional native operator qualification. This is separate from the fixed
// adoption conformance phases and adds no test registrations.
export async function supportToolsJourney({app,native,call,rpc,adopt,context,owner,settings,existingMemberSub,existingMemberEmail,person,reviewerSub,reviewerEmail}){
 await draftUpgradeJourney()
 await app.configure({H2H_TEST_CAPTURE_QUEUE:'1'})
 const P=`/api/management/projects/${owner.projectId}`,D=`/api/dashboard/projects/${owner.projectId}`
 const memberEmail='synthetic-draft-person@example.test',memberSub=randomUUID()
 const invite=(await native(P+'/agents',{body:{email:memberEmail}})).data
 await app.ok('/api/identity/accept-token',{body:{token:new URL(invite.invitationUrl).searchParams.get('token'),name:'Synthetic Draft Teammate',password:'synthetic-happytohelp-draft-password'}})
 const member=await app.ok('/api/identity/login',{body:{email:memberEmail,password:'synthetic-happytohelp-draft-password'}})
 assert.equal((await settings(3,[{id:existingMemberSub,email:existingMemberEmail,name:'Jordan Support',role:'member',invite:1},{id:reviewerSub,email:reviewerEmail,name:'Riley Quality',role:'member',invite:1},{id:memberSub,email:memberEmail,name:'Synthetic Draft Teammate',role:'member',invite:1}])).status,200)
 const shared=(await native(P+'/macros',{body:{title:'Synthetic shipping reply',content:'Your synthetic order ships in two days.'}})).data
 await native(P+'/macros',{body:{title:'Synthetic second shared reply',content:'Another native saved reply.'}})
 const personal=(await app.ok(P+'/macros',{token:member.token,body:{title:'Synthetic private reply',content:'Only my own reply.',scope:{visibility:'personal'}}})).data
 const restricted=(await native(P+'/macros',{body:{title:'Synthetic agent reply',content:'Only the native agent role.',scope:{roles:['operator']}}})).data
 const group=(await native(P+'/ticket-groups',{body:{name:'Synthetic dispatch',members:[member.actor.id]}})).data
 const grouped=(await native(P+'/macros',{body:{title:'Synthetic dispatch reply',content:'Dispatch details.',scope:{visibility:'group',groups:[group.id]}}})).data
 const memberCredential=()=>accessToken(context,{sub:memberSub,email:memberEmail,act:{sub:'synthetic-happytohelp-draft-agent',name:'Synthetic support helper',specialist:'support agent'}})
 const memberCall=async(name,args)=>call(name,args,await memberCredential())
 const tools=(await rpc('tools/list')).data.result.tools
 const newNames=['happytohelp.saved_replies.list','happytohelp.saved_replies.read','happytohelp.settings.read','happytohelp.drafts.read','happytohelp.conversations.draft']
 for(const name of newNames){const tool=tools.find(t=>t.name===name);assert.ok(tool,name);assert.equal(tool.annotations.readOnlyHint,name!=='happytohelp.conversations.draft');console.log('ADVERTISED '+JSON.stringify({name,scope:tool._meta['com.runeditrun/scope'],readOnly:tool.annotations.readOnlyHint,classes:tool._meta['com.runeditrun/classes']}))}
 const list=await call(newNames[0],{q:'synthetic',limit:1})
 assert.equal(list.outcome,'done',JSON.stringify(list));assert.equal(list.result.data.length,1);assert.equal(list.result.pagination.hasMore,true)
 const all=await call(newNames[0],{q:'synthetic'})
 const nativeList=await native(P+'/macros?search=synthetic')
 assert.deepEqual(all.result.data.map(r=>r.id),nativeList.data.map(r=>r.id))
 assert.ok(!all.result.data.some(r=>[personal.id,restricted.id,grouped.id].includes(r.id)))
 for(const row of [personal,restricted,grouped])assert.equal((await call(newNames[1],{id:row.id})).code,'not_found')
 for(const row of [shared,personal,restricted,grouped])assert.equal((await memberCall(newNames[1],{id:row.id})).result.reply.content,row.content)
 assert.equal((await call(newNames[1],{id:shared.id})).result.reply.content,shared.content)
 console.log('PROBE S1: /mcp saved_replies.list/read q=synthetic, personal/role/group ids -> native search/detail equality; hidden replies refused')
 await native(P+'/settings',{method:'PUT',body:{timezone:'America/New_York',language:'en',is_available:false,unavailable_message:'Synthetic desk closed'}})
 // Synthetic unknown connection fields, including nested settings, must never be
 // swept into a future projection just because their names look innocuous.
 await app.db.prepare("UPDATE project_settings SET settings_json=json_set(settings_json,'$.connection',json('{\"credential\":\"synthetic-happytohelp-hidden\"}'),'$.availability_schedule',json('{\"days\":[1,2],\"time_from\":\"09:00\",\"time_to\":\"17:00\",\"password\":\"synthetic-happytohelp-hidden\"}')) WHERE project_id=?").bind(owner.projectId).run()
 const settingsRead=await call(newNames[2],{project_id:owner.projectId})
 assert.equal(settingsRead.outcome,'done',JSON.stringify(settingsRead));assert.equal(settingsRead.result.settings.timezone,'America/New_York');assert.equal(settingsRead.result.settings.is_available,false)
 assert.ok(!JSON.stringify(settingsRead).includes('synthetic-happytohelp-hidden'));assert.ok(!('settings_json' in settingsRead.result.settings));assert.ok(!('widget_key' in settingsRead.result.settings))
 assert.equal((await memberCall(newNames[2],{project_id:owner.projectId})).result.settings.timezone,'America/New_York','native Settings GET is available to a current staff member')
 const other=await app.seedWorkspace('synthetic-happytohelp-foreign')
 const foreignMacro=(await app.ok(`/api/management/projects/${other.projectId}/macros`,{token:other.tokens.owner,body:{title:'Foreign reply',content:'Foreign tenant content'}})).data
 for(const [name,args] of [[newNames[1],{id:foreignMacro.id}],[newNames[2],{project_id:other.projectId}]])assert.equal((await call(name,args)).code,'not_found')
 assert.equal((await rpc('tools/list',{},await accessToken(context,{sub:randomUUID(),email:'unknown@example.test'}))).status,401)
 assert.equal((await rpc('tools/list',{},await accessToken(context,{business:'foreign-business'}))).status,401)
 console.log('PROBE S2: /mcp settings.read linked/foreign project -> native timezone/availability; no raw JSON, nested credentials or cross-project data; unknown sponsor denied')
 await starterHelpJourney({app,native,call,rpc,context,owner,memberCall})
 const create=async(label)=>{const contact=(await native(P+'/contacts',{body:{name:'Synthetic '+label,email:'synthetic-'+label+'@example.test'}})).data;const ticket=await native('/api/conversations',{body:{projectId:owner.projectId,contactId:contact.id}});return {contact,ticket}}
 await agentStepsJourney({app,call,rpc,context,owner,memberCall,create})
 await queueStepsJourney({app,native,call,rpc,context,owner})
 // An answer that quotes the help center is stored as a reference to the article. The agent reads the words the
 // customer was sent, and the link and address it can give a customer, with no project id to find first.
 const words='You can return an unused synthetic lamp within thirty days of delivery if it is still in its original box.'
 const guide=await call('happytohelp.articles.draft',{title:'Synthetic returns',content:words,idempotency_key:randomUUID()})
 const readGuide=async()=>(await call('happytohelp.articles.read',{id:guide.result.article.id})).result.article
 assert.equal((await readGuide()).public_url,null,'a draft has no link to give a customer')
 const K=`/api/knowledge/${owner.projectId}/articles`,draftRow=(await native(K)).find(row=>row.id===guide.result.article.id)
 await native(K,{body:{...draftRow,categories:undefined,categoryId:undefined,status:'published'}})
 const link=(await readGuide()).public_url
 assert.ok(link.endsWith(`/help/${owner.projectId}/${draftRow.slug}`),link)
 await app.call(new URL(link).pathname,{status:200,headers:{'x-test-door':'public'}})
 const quoted=await create('quoted-answer'),answer='Hello. '+words+' Reply here to start.'
 await native('/api/conversations/'+quoted.ticket.id+'/messages',{body:{expectedRevision:quoted.ticket.revision,localId:randomUUID(),content:answer}})
 assert.match((await app.first('SELECT content FROM messages WHERE conversation_id=? ORDER BY revision DESC LIMIT 1',quoted.ticket.id)).content,/⟦k:/,'the native store keeps a reference')
 const readBack=await call('happytohelp.conversations.read',{id:quoted.ticket.id})
 assert.equal(readBack.result.messages.at(-1).content,answer);assert.ok(!JSON.stringify(readBack).includes('⟦k:'))
 const resource=await rpc('resources/read',{uri:`happytohelp://projects/${owner.projectId}/conversations/${quoted.ticket.id}`})
 assert.ok(JSON.stringify(resource.data).includes(words));assert.ok(!JSON.stringify(resource.data).includes('⟦k:'))
 assert.equal((await call(newNames[2],{})).result.settings.id,owner.projectId)
 const {email,links}=(await call('happytohelp.integrations.read',{})).result,mailSettings=(await native(P+'/email-settings')).data
 assert.equal(email.inbound_address,mailSettings.inbound_address??null);assert.equal(typeof email.receiving.ready,'boolean')
 assert.ok(links.contact_form.endsWith(`/help/${owner.projectId}/requests`))
 const widget=await native(P+'/widget-settings')
 const visitor=await app.ok('/api/identity/widget/session',{body:{widgetKey:widget.widgetKey,identifier:'synthetic-happytohelp-settings-visitor',name:'Synthetic visitor'}})
 assert.equal((await app.call(P+'/settings',{token:visitor.token})).status,403)
 // A customer quotes the article across the queue's cut: the excerpt shows its words, never a piece of the reference.
 const quoter=await app.ok('/api/identity/widget/session',{body:{widgetKey:widget.widgetKey,identifier:'synthetic-quoting-customer',name:'Synthetic quoter'}})
 const asked=await app.ok('/api/conversations',{token:quoter.token,body:{projectId:owner.projectId}}),question='I read your page and have a question about it. '.repeat(4)+words
 await app.ok('/api/conversations/'+asked.id+'/messages',{token:quoter.token,body:{localId:randomUUID(),expectedRevision:asked.revision,content:question}})
 assert.match((await app.first("SELECT content FROM messages WHERE conversation_id=? AND actor_role='contact'",asked.id)).content,/⟦k:/)
 assert.equal((await call('happytohelp.conversations.list',{})).result.conversations.find(row=>row.id===asked.id).excerpt,question.slice(0,199)+'…')
 assert.equal((await rpc('tools/list',{},visitor.token)).status,401)
 const foreignContact=(await app.ok(`/api/management/projects/${other.projectId}/contacts`,{token:other.tokens.owner,body:{name:'Synthetic foreign draft customer'}})).data
 const foreignTicket=await app.ok('/api/conversations',{token:other.tokens.owner,body:{projectId:other.projectId,contactId:foreignContact.id}})
 assert.equal((await call(newNames[3],{id:foreignTicket.id})).code,'not_found')
 assert.equal((await call(newNames[4],{id:foreignTicket.id,content:'Cannot draft across tenants',draft_id:null,revision:foreignTicket.revision,last_message_id:foreignTicket.last_message_id,idempotency_key:randomUUID()})).code,'not_found')
 const full=async(name,args)=>{const {structuredContent:content,_meta:meta}=(await rpc('tools/call',{name,arguments:args})).data.result;return {content,error:meta?.['com.runeditrun/error']}}
 await conversationIds({app,call:full,owner,foreign:foreignTicket.id})
 const erased=await create('erase-draft'),retained=await create('retain-draft'),C=id=>D+'/conversations/'+id
 const args=(ticket,content,draft_id=null)=>({id:ticket.id,content,draft_id,revision:ticket.revision,last_message_id:ticket.last_message_id,idempotency_key:randomUUID()})
 await restrictedDraft({app,native,owner,member,memberCall,create,adopt,P,C,args,group,shared})
 const macroCase=await create('macro-draft')
 const applied=await native(P+'/macros/'+shared.id+'/apply',{body:{conversation_id:macroCase.ticket.id,expected_ticket_version:macroCase.ticket.ticket_version,version:shared.version,command_id:randomUUID()}})
 assert.equal(applied.data.results[0].status,'applied',JSON.stringify(applied))
 const macroDraft=(await native(C(macroCase.ticket.id)+'/macro-draft')).data
 assert.equal((await call(newNames[4],args(macroCase.ticket,'Must not overwrite a native macro draft'))).code,'revision_conflict')
 assert.equal((await call(newNames[4],args(macroCase.ticket,'Explicit reviewed replacement',macroDraft.usage_id))).outcome,'done')
 // A private note leaves the saved reply where it is, from the agent and from the person; a note saved in the note box is used up by it.
 const saved=async()=>(await native(C(macroCase.ticket.id)+'/macro-draft')).data?.content??null
 const noted=await call('happytohelp.conversations.note',{id:macroCase.ticket.id,content:'The order shipped twice, ask the depot.',idempotency_key:randomUUID()})
 assert.equal(noted.outcome,'done',JSON.stringify(noted));assert.equal(await saved(),'Explicit reviewed replacement')
 await native(C(macroCase.ticket.id)+'/notes',{body:{content:'I called the depot.'}})
 assert.equal(await saved(),'Explicit reviewed replacement')
 await app.db.prepare("UPDATE macro_drafts SET reply_type='note' WHERE conversation_id=?").bind(macroCase.ticket.id).run()
 await native(C(macroCase.ticket.id)+'/notes',{body:{content:'Explicit reviewed replacement'}})
 assert.equal(await saved(),null)
 const firstArgs=args(erased.ticket,'Synthetic personal draft for erase-draft')
 await app.takeJobs();const networkAt=app.requests.length
 const messagesBefore=await app.sql('SELECT id,content,revision FROM messages ORDER BY id')
 const created=await call(newNames[4],firstArgs)
 assert.equal(created.outcome,'done',JSON.stringify(created))
 const draft=(await call(newNames[3],{id:erased.ticket.id})).result.draft
 assert.equal(draft.content,firstArgs.content);assert.equal(draft.usage_id,created.result.draft.id)
 assert.equal((await native(C(erased.ticket.id)+'/macro-draft')).data.content,firstArgs.content)
 assert.equal((await memberCall(newNames[3],{id:erased.ticket.id})).result.draft,null,'another operator has an independent slot')
 const memberArgs=args(erased.ticket,'Another operator own draft')
 assert.equal((await memberCall(newNames[4],memberArgs)).outcome,'done')
 assert.equal((await native(C(erased.ticket.id)+'/macro-draft')).data.content,firstArgs.content)
 assert.equal((await call(newNames[4],args(erased.ticket,'Stale null replacement'))).code,'revision_conflict')
 assert.match(JSON.stringify((await rpc('tools/call',{name:newNames[4],arguments:args(erased.ticket,'Stale null replacement')})).data),/a draft of yours is still there\. Read happytohelp\.drafts\.read and pass its usage_id/,'the refusal says how to replace the earlier draft')
 assert.equal((await call(newNames[4],{...firstArgs,content:'Different retry'})).code,'idempotency_conflict')
 const edited=await call(newNames[4],args(erased.ticket,'Synthetic updated personal draft',draft.usage_id));assert.equal(edited.outcome,'done')
 assert.equal((await call(newNames[4],args(erased.ticket,'Stale prior version',draft.usage_id))).code,'revision_conflict')
 const retry=await call(newNames[4],firstArgs);assert.equal(retry.result.draft.id,created.result.draft.id)
 assert.equal((await native(C(erased.ticket.id)+'/macro-draft')).data.content,'Synthetic updated personal draft','an old replay never rolls back a later edit')
 const stored=await app.first('SELECT * FROM macro_drafts WHERE project_id=? AND conversation_id=? AND actor_id=?',owner.projectId,erased.ticket.id,owner.userId)
 assert.deepEqual(archivePolicy.exportRow('macro_drafts',stored),stored,'the native portable draft row retains content and ownership')
 await app.configure({})
 assert.equal((await call(newNames[4],firstArgs)).result.draft.id,created.result.draft.id)
 assert.equal((await call(newNames[3],{id:erased.ticket.id})).result.draft.content,'Synthetic updated personal draft')
 // One real conversation-revision change rejects a stale preparation too.
 const stale=args(erased.ticket,'Prepared on a stale transcript',edited.result.draft.id)
 await app.db.prepare('UPDATE conversations SET revision=revision+1 WHERE id=?').bind(erased.ticket.id).run()
 assert.equal((await call(newNames[4],stale)).code,'revision_conflict')
 await app.db.prepare('UPDATE conversations SET revision=revision-1 WHERE id=?').bind(erased.ticket.id).run()
 assert.deepEqual(await app.sql('SELECT id,content,revision FROM messages ORDER BY id'),messagesBefore)
 assert.deepEqual(await app.takeJobs(),[]);assert.equal(app.requests.length,networkAt)
 console.log('PROBE S3: /mcp conversations.draft + drafts.read and native macro-draft -> persistent own slot; replay/restart stable; stale version/transcript refused; messages/network/jobs unchanged')
 // Policy blocks and approval hold precede persistence; approving internal work
 // creates a draft only. The new allowlist contains no send or publication scope.
 const retainedArgs=args(retained.ticket,'Synthetic retained draft')
 await adopt({...autonomousPolicy(),rules:[{id:'stop',class:'*',do:'blocked'}]})
 assert.equal((await call(newNames[4],retainedArgs)).code,'policy_blocked');assert.equal((await native(C(retained.ticket.id)+'/macro-draft')).data,null)
 await adopt({...autonomousPolicy(),rules:[{id:'hold',class:'*',do:'approval',approver:['person:'+reviewerSub],wait:'PT1H'}]})
 const held=await rpc('tools/call',{name:newNames[4],arguments:retainedArgs}),approval=held.data.result._meta['com.runeditrun/approval']
 assert.ok(approval.id);assert.equal((await native(C(retained.ticket.id)+'/macro-draft')).data,null)
 const view=(await person('/agents/api/approvals/'+approval.id)).data.approval
 assert.equal((await person('/agents/api/approvals/'+approval.id+'/approve',{revision:view.revision,summary_sha256:view.summary_sha256,yes:view.yes})).data.approval.state,'executed')
 assert.equal((await native(C(retained.ticket.id)+'/macro-draft')).data.content,retainedArgs.content)
 await adopt()
 assert.deepEqual(await app.takeJobs(),[]);assert.equal(app.requests.length,networkAt)
 // A review display also owns a copy of the personal draft summary.
 await adopt({...autonomousPolicy(),rules:[{id:'draft-review',class:'*',do:'review'}],reviewers:['person:'+reviewerSub]})
 const reviewedDraft=await rpc('tools/call',{name:newNames[4],arguments:args(erased.ticket,'Synthetic updated personal draft',edited.result.draft.id)})
 const erasedReviewId=reviewedDraft.data.result._meta['com.runeditrun/review'].id
 assert.ok(erasedReviewId)
 await adopt()
 // Public-door customer erasure fences replay as well as fresh reads.
 const pendingArgs=args(erased.ticket,'Synthetic pending erased customer',edited.result.draft.id)
 await adopt({...autonomousPolicy(),rules:[{id:'hold',class:'*',do:'approval',approver:['person:'+reviewerSub],wait:'PT1H'}]})
 const pending=await rpc('tools/call',{name:newNames[4],arguments:pendingArgs}),pendingId=pending.data.result._meta['com.runeditrun/approval'].id
 await adopt()
 const completedBeforeErasure=await app.first('SELECT * FROM agent_door_calls WHERE agent=? AND key=?',context.agentId,firstArgs.idempotency_key)
 const peerBeforeErasure=await app.first('SELECT * FROM agent_door_calls WHERE agent=? AND key=?',context.agentId,retainedArgs.idempotency_key)
 assert.equal((await native(P+'/contacts/'+erased.contact.id+'/erase',{body:{}})).data?.erased??true,true)
 await app.configure({})
 assert.equal((await call(newNames[3],{id:erased.ticket.id})).code,'not_found')
 assert.equal((await app.call(C(erased.ticket.id)+'/macro-draft',{token:owner.token})).status,404)
 assert.equal((await call(newNames[4],firstArgs)).code,'subject_erased')
 const erasedCall=await app.first('SELECT * FROM agent_door_calls WHERE agent=? AND decision_id=?',context.agentId,completedBeforeErasure.decision_id)
 assert.equal(erasedCall.expires_at,completedBeforeErasure.expires_at,'erasure cannot extend a completed call replay horizon')
 assert.equal(erasedCall.key,'erased:'+completedBeforeErasure.decision_id);assert.equal(erasedCall.digest,'')
 assert.equal(JSON.parse(erasedCall.outcome).code,'subject_erased')
 assert.deepEqual(await app.first('SELECT * FROM agent_door_calls WHERE agent=? AND key=?',context.agentId,retainedArgs.idempotency_key),peerBeforeErasure,'a peer call stays byte-identical')

 assert.equal((await app.first('SELECT count(*) n FROM macro_drafts WHERE conversation_id=?',erased.ticket.id)).n,0)
 assert.match((await app.first("SELECT json_extract(saved,'$.tombstone.erasure_id') erased FROM agent_door_approvals WHERE id=?",pendingId)).erased,/^[0-9a-f-]{36}$/)
 assert.equal((await app.first("SELECT json_extract(saved,'$.tombstone.erasure_id') erased FROM agent_door_reviews WHERE id=?",erasedReviewId)).erased,(await app.first("SELECT json_extract(saved,'$.tombstone.erasure_id') erased FROM agent_door_approvals WHERE id=?",pendingId)).erased)
 assert.equal((await call(newNames[3],{id:retained.ticket.id})).result.draft.content,retainedArgs.content)
 // Native role narrowing applies on the next request, including a cached replay.
 const role=(await native(P+'/roles',{body:{name:'Synthetic draft reader only',base:'operator',permissions:[]}})).data
 await native(P+'/agents/'+member.actor.id,{method:'PUT',body:{role:role.id}})
 assert.equal((await memberCall(newNames[4],args(retained.ticket,'Forbidden role'))).code,'not_found')
 assert.equal((await memberCall(newNames[3],{id:retained.ticket.id})).code,'not_found')
 await native(P+'/agents/'+member.actor.id,{method:'PUT',body:{role:'operator'}})
 const memberRetained=args(retained.ticket,'Synthetic teammate personal reply')
 assert.equal((await memberCall(newNames[4],memberRetained)).outcome,'done')
 const memberOp=await app.first("SELECT id FROM h2h_agent_operations WHERE tool=? AND sponsor_id=? ORDER BY at DESC LIMIT 1",newNames[4],member.actor.id)
 await adopt({...autonomousPolicy(),rules:[{id:'teammate-approval',class:'*',do:'approval',approver:['person:'+memberSub],wait:'PT1H'}]})
 const ownVersion=(await native(C(retained.ticket.id)+'/macro-draft')).data.usage_id
 const teammateHeld=await rpc('tools/call',{name:newNames[4],arguments:args(retained.ticket,retainedArgs.content,ownVersion)})
 const teammateApproval=teammateHeld.data.result._meta['com.runeditrun/approval'].id,memberCookie='h2h_session='+member.token
 const teammateView=(await person('/agents/api/approvals/'+teammateApproval,undefined,memberCookie)).data.approval
 assert.equal((await person('/agents/api/approvals/'+teammateApproval+'/approve',{revision:teammateView.revision,summary_sha256:teammateView.summary_sha256,yes:teammateView.yes},memberCookie)).data.approval.state,'executed')
 await adopt()
 const attribution=await app.first("SELECT id,agent_name,sponsor_name FROM h2h_agent_operations WHERE tool=? AND sponsor_id=? ORDER BY at DESC LIMIT 1",newNames[4],owner.userId)
 const machineCount=(await app.first('SELECT count(*) n FROM h2h_agent_operations')).n
 await native(P+'/agents/'+member.actor.id+'/erase',{body:{}})
 await app.configure({})
 assert.equal((await app.first('SELECT count(*) n FROM macro_drafts WHERE actor_id=?',member.actor.id)).n,0)
 assert.equal((await rpc('tools/list',{},await memberCredential())).status,401)
 assert.equal((await app.call(C(retained.ticket.id)+'/macro-draft',{token:member.token})).status,401)
 const op=(await app.first('SELECT sponsor_name FROM h2h_agent_operations WHERE id=?',memberOp.id));assert.equal(op.sponsor_name,'Former teammate')
 assert.equal((await app.first('SELECT count(*) n FROM h2h_agent_operations')).n,machineCount)
 const anonymized=await app.first('SELECT agent_name,sponsor_name,approvers_json FROM h2h_agent_operations WHERE id=?',attribution.id)
 assert.equal(anonymized.agent_name,attribution.agent_name);assert.equal(anonymized.sponsor_name,attribution.sponsor_name)
 assert.equal(JSON.parse(anonymized.approvers_json).find(person=>person.id===member.actor.id).name,'Former teammate')
 assert.equal((await native(C(retained.ticket.id)+'/macro-draft')).data.content,retainedArgs.content)
 assert.deepEqual(archivePolicy.exportRow('macro_drafts',await app.first('SELECT * FROM macro_drafts WHERE conversation_id=? AND actor_id=?',retained.ticket.id,owner.userId)).content,retainedArgs.content)
 console.log('PROBE S4: /mcp blocked/held/approved draft, native customer/member erasure, restart -> no mutation before approval; erased drafts/pending display unavailable; native attribution anonymized; unrelated draft and machine history retained')
 // The draft-only public flow uses the real scopes, with no scope widening.
 const allowlist=['happytohelp.conversations.read','happytohelp.saved_replies.list','happytohelp.saved_replies.read','happytohelp.settings.read','happytohelp.conversations.draft','happytohelp.drafts.read']
 const credential=await accessToken(context,{scope:allowlist.join(' ')})
 const flow=(name,args)=>call(name,args,credential)
 const ticket=(await flow(allowlist[0],{id:retained.ticket.id})).result.ticket
 const selected=(await flow(allowlist[1],{q:'shipping'})).result.data[0]
 const reply=(await flow(allowlist[2],{id:selected.id})).result.reply
 assert.equal((await flow(allowlist[3],{project_id:owner.projectId})).result.settings.timezone,'America/New_York')
 const current=(await flow(allowlist[5],{id:ticket.id})).result.draft
 assert.equal((await flow(allowlist[4],args(ticket,reply.content,current.usage_id))).outcome,'done')
 assert.equal((await flow(allowlist[5],{id:ticket.id})).result.draft.content,reply.content)
 assert.deepEqual(await app.takeJobs(),[]);assert.equal(app.requests.length,networkAt)
 assert.deepEqual(await app.sql('SELECT id,content,revision FROM messages ORDER BY id'),messagesBefore)
 for(const name of ['happytohelp.conversations.note','happytohelp.conversations.reply']){const denied=await rpc('tools/call',{name,arguments:{id:ticket.id,content:'Must not send',idempotency_key:randomUUID()}},credential);assert.equal(denied.status,403);assert.equal(denied.data.error.data.code,'insufficient_scope')}
 const wrongScope=await accessToken(context,{scope:'events:read'})
 for(const [name,args] of [[newNames[0],{}],[newNames[1],{id:shared.id}],[newNames[2],{project_id:owner.projectId}],[newNames[3],{id:ticket.id}],[newNames[4],{id:ticket.id,content:'Must have own scope',draft_id:null,revision:ticket.revision,last_message_id:ticket.last_message_id,idempotency_key:randomUUID()}]]){
  const refused=await rpc('tools/call',{name,arguments:args},wrongScope);assert.equal(refused.status,403);assert.equal(refused.data.error.data.code,'insufficient_scope')
 }
 const prepared=await supportFixtures({request:(url,init)=>app.request(new URL(url).pathname,{...init,raw:true}),origin:context.origin,cookie:'h2h_session='+owner.token,now:Date.now(),database:async()=>app.db,
  tool:async(name,args)=>(await rpc('tools/call',{name,arguments:args})).data})
 const fixtureJourney=JSON.parse(await readFile(new URL('./support-surface-journey.json',import.meta.url),'utf8')).journey
 const outputs=new Map()
 for(const step of fixtureJourney){
  const args=resolveArgs(step.args,outputs,{fixtures:prepared.values})
  if(!context.surface.tools.find(tool=>tool.name===step.tool).readOnly)args.idempotency_key=randomUUID()
  const answer=await rpc('tools/call',{name:step.tool,arguments:args})
  assert.equal(answer.status,200);assert.ok(!answer.data.result.isError,JSON.stringify(answer.data.result))
  assert.deepEqual(answer.data.result._meta['com.runeditrun/decision'].classes.map(item=>({class:item.class,facts:item.facts})),step.expect)
  outputs.set(step.id,answer.data.result.structuredContent)
 }
 await app.configure({H2H_TEST_CAPTURE_QUEUE:undefined})
 console.log('PROBE S5: scoped /mcp case -> saved reply -> Settings -> conversations.draft -> drafts.read -> real persisted reply, zero provider calls/jobs/messages; allowlist='+allowlist.join(','))
}
