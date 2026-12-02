import assert from 'node:assert/strict'
import {mkdtemp, rm, writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {importIntercom} from '../../scripts/import-intercom.mjs'
import {nativeHarness} from './harness.mjs'
import {apply, encode, json, review, rows, undo} from './journey-kit.mjs'
import {zip} from './zip.mjs'

const contact = id => ({type:'contact', id, name:id, email:null, created_at:100})
const conversation = {
 type:'conversation', id:'thread', created_at:101, updated_at:103, state:'open',
 contacts:{type:'contact.list', contacts:[{type:'contact', id:'customer'}]},
 source:{id:'initial', type:'email', body:'Initial email', author:{type:'user', id:'customer'}},
 conversation_parts:{type:'conversation_part.list', conversation_parts:[
  {id:'reply', part_type:'comment', body:'Visible reply', author:{type:'admin',id:'team'}, created_at:102},
  {id:'reply', part_type:'comment', body:null, redacted:true, author:{type:'admin',id:'team'}, created_at:103}
 ]}
}

export async function intercomReviewJourney(t) {
 const h = await nativeHarness()
 const directory = await mkdtemp(join(tmpdir(), 'intercom-review-'))
 try {
  await t.test('reconciles malformed records at their physical source location', async () => {
   const ready = await review(h, 'intercom', encode([contact('valid'), {type:'contact',name:'Missing ID'}]), 'invalid.jsonl')
   assert.deepEqual(ready.plan.reconciliation.entities['invalid-record'], {input:1, mapped:0, alreadyPresent:0, notCarried:1})
   const [omitted] = ready.plan.reconciliation.omissions
   assert.deepEqual([omitted.location.artifact, omitted.location.row, omitted.reason], ['invalid.jsonl', 2, 'invalid_source_id'])
  })

  await t.test('refuses a source record using the internal derived tag kind before taking custody', async () => {
   const result = await h.raw('/api/move-in/projects/p/imports?vendor=intercom',{method:'POST',headers:{
    'Content-Type':'application/octet-stream','X-Import-Filename':'tags.jsonl','X-Import-Schema':'2.16'
   },body:encode([{type:'tag-name',id:'source-tag',name:'Source tag'}])})
   assert.equal(result.response.status,422)
   assert.equal(result.data.diagnostic.location.row,1)
   assert.deepEqual(await rows(h,"SELECT name FROM workspace_tags WHERE project_id='p'"),[])
   assert.equal(h.queued.length,0)
  })

  await t.test('reports a malformed physical part in a rejected conversation', async () => {
   const malformed = {...conversation, id:'malformed', conversation_parts:{type:'conversation_part.list',conversation_parts:[null]}}
   const ready = await review(h,'intercom',encode([contact('customer'), malformed]),'parts.jsonl')
   const omitted = ready.plan.reconciliation.omissions
   assert.ok(omitted.some(item => item.location.row===2 && item.location.pointer==='/conversation_parts/conversation_parts/0'))
  })

  await t.test('reports the gap when a supplied API page declares more contacts', async () => {
   const page = (number, ids) => JSON.stringify({type:'list', data:ids.map(contact), total_count:3,
    pages:{type:'pages', page:number, per_page:2, total_pages:2, ...(number===1?{next:{page:2, starting_after:'second'}}:{})}})
   const first = page(1, ['one','two'])
   const partial = await review(h, 'intercom', first, 'contacts.json')
   const [gap] = partial.plan.reconciliation.incompleteCollections
   assert.deepEqual([gap.kind, gap.expected, gap.supplied, gap.location.artifact], ['contact',3,2,'contacts.json'])
   const complete = await review(h, 'intercom', zip([{name:'first.json',body:first},{name:'second.json',body:page(2,['three'])}]), 'both.zip')
   assert.deepEqual(complete.plan.reconciliation.incompleteCollections, [])
  })

  await t.test('counts a skipped redaction separately when it has the same ID as a carried reply', async () => {
   const ready = await review(h, 'intercom', encode([contact('customer'), conversation]), 'thread.jsonl')
   const done = await apply(h, ready)
   assert.equal(done.plan.reconciliation.entities.message.mapped, (await rows(h, "SELECT count(*) n FROM messages WHERE project_id='p'"))[0].n)
   assert.equal(done.plan.reconciliation.omissions.find(item => item.kind==='message')?.reason,'intercom_content_redacted')
  })

  await t.test('keeps the email origin when a conversation omits the channel object', async () => {
   const ready = await review(h, 'intercom', encode([contact('sender'), {...conversation, id:'email-thread',
    contacts:{type:'contact.list',contacts:[{type:'contact',id:'sender'}]},
    source:{...conversation.source,author:{type:'user',id:'sender'}},conversation_parts:{type:'conversation_part.list',conversation_parts:[]}}]), 'email.jsonl')
   await apply(h, ready)
   assert.equal((await rows(h, "SELECT channel FROM conversations WHERE project_id='p' AND id=?",ready.plan.decisions.find(row=>row.sourceId==='email-thread').targets[0].id))[0].channel,'email')
  })

  const redactions = [
   {title:'keeps an ambiguous redaction out of the visible transcript', id:'ambiguous', part:{redacted:null}, reason:'intercom_redaction_flag_invalid'},
   {title:'keeps the rest of a thread when a redacted part has no ID', id:'absent-id', part:{id:undefined,redacted:true,body:null},reason:'intercom_content_redacted'}
  ]
  for (const sample of redactions) await t.test(sample.title, async () => {
   const customer = sample.id+'-customer'
   const parts = [{...conversation.conversation_parts.conversation_parts[0], ...sample.part}]
   const ready = await review(h,'intercom',encode([contact(customer), {...conversation, id:sample.id,
    contacts:{type:'contact.list',contacts:[{type:'contact',id:customer}]},
    source:{...conversation.source,author:{type:'user',id:customer}},
    conversation_parts:{type:'conversation_part.list',conversation_parts:parts}}]),sample.id+'.jsonl')
   await apply(h,ready)
   const messages = await rows(h,"SELECT m.content FROM messages m JOIN move_in_conversations c ON c.conversation_id=m.conversation_id AND c.project_id=m.project_id WHERE c.project_id='p' AND c.source_id=?",sample.id)
   assert.deepEqual(messages.map(m=>m.content),['Initial email'])
   const missing = ready.plan.reconciliation.omissions.filter(m=>m.kind==='message')
   assert.deepEqual(missing.map(m=>[m.reason,m.location.pointer]),[[sample.reason,'/conversation_parts/conversation_parts/0']])
  })

  await t.test('Intercom delivery restrictions suppress native notices and surveys without granting consent', async () => {
   const flags = ['unsubscribed_from_emails','has_hard_bounced','marked_email_as_spam']
   const people = ['allowed',...flags].map(id=>({...contact(id),email:id+'@example.test',
    ...Object.fromEntries(flags.map(flag=>[flag,flag===id]))}))
   const ready = await review(h,'intercom',encode(people),'preferences.jsonl')
   const done = await apply(h,ready)
   const preview = email=>h.raw('/api/management/projects/p/tickets/notices/preview',
    json({kind:'email',requesters:[email,'peer@example.test'],subject:'Service update',
     content:'Office hours changed',localId:'notice-review',mailboxId:'notice-mailbox'}))
   assert.equal((await preview(people[0].email)).response.status,200)
   for (const p of people.slice(1)) {
    assert.equal((await preview(p.email)).response.status,409,p.id)
    const [prefs] = await rows(h,`SELECT ct.is_verified, cp.update_emails, s.contact_id IS NOT NULL opted_out
     FROM contacts ct LEFT JOIN portal_preferences cp ON cp.project_id=ct.project_id AND cp.contact_id=ct.id
     LEFT JOIN csat_optouts s ON s.project_id=ct.project_id AND s.contact_id=ct.id WHERE ct.project_id='p' AND ct.email=?`,p.email)
    assert.deepEqual(prefs,{is_verified:0,update_emails:0,opted_out:1})
   }
   assert.equal(h.outbound,0)
   await undo(h,done)
   assert.deepEqual(await rows(h,"SELECT contact_id FROM portal_preferences WHERE project_id='p' UNION ALL SELECT contact_id FROM csat_optouts WHERE project_id='p'"),[])
   const later = await apply(h,await review(h,'intercom',encode([people[1]]),'changed-preferences.jsonl'))
   await h.db.prepare("UPDATE portal_preferences SET locale='fr' WHERE project_id='p' AND contact_id=?")
    .bind(later.plan.decisions.find(row=>row.kind==='contact').targets[0].id).run()
   await h.call('/api/move-in/projects/p/imports/'+later.id+'/undo',json({}))
   await h.drain()
   assert.equal((await h.call('/api/move-in/projects/p/imports/'+later.id)).data.error,'NATIVE_EDIT_CONFLICT')
   assert.deepEqual(await rows(h,"SELECT locale,update_emails FROM portal_preferences WHERE project_id='p'"),[{locale:'fr',update_emails:0}])
  })

  await t.test('a broken private browser state file does not echo its contents', async () => {
   const path = join(directory,'browser.json')
   await writeFile(path,'ExamplePrivateState contents')
   const cli = spawnSync(process.execPath,['scripts/import-intercom.mjs','--base','http://127.0.0.1','--storage-state',path,'unused.json'],{encoding:'utf8'})
   assert.equal(cli.status,1)
   assert.doesNotMatch(cli.stderr,/ExamplePrivateState/)
  })

  await t.test('a repackaged contact is already present when planned beside a new one', async () => {
   const body = encode([contact('returning')])
   await apply(h, await review(h,'intercom',body,'first.jsonl'))
   const ready = await review(h,'intercom',encode([contact('returning'),contact('new')]),'next.jsonl')
   assert.deepEqual(ready.plan.reconciliation.entities.contact,{input:2,mapped:1,alreadyPresent:1,notCarried:0})
   await apply(h,ready)
   const held = await rows(h,'SELECT external_id FROM contacts WHERE external_id IN (?,?)','import:intercom:returning','import:intercom:new')
   assert.equal(held.length,2)
  })

  await t.test('the agent can apply only the plan it previewed', async () => {
   const file = join(directory,'agent.jsonl')
   // Adapt the Playwright transport to the real Worker and its local queue.
   const http = {async fetch(url, options) {
    const target = new URL(url)
    if (!options.method) await h.drain()
    const {response, data} = await h.raw(target.pathname+target.search, {method:options.method,
     headers:options.headers, body:Buffer.isBuffer(options.data)?options.data:JSON.stringify(options.data)})
    return {ok:()=>response.ok, status:()=>response.status, json:async()=>data, dispose:async()=>{}}
   }}
   const run = args => importIntercom({http,base:'https://app.example',project:'p',file,...args})
   const original = encode([contact('reviewed')])
   await writeFile(file,original)
   const preview = await run()
   await writeFile(file,encode([contact('replacement')]))
   await assert.rejects(run({apply:true,fingerprint:preview.fingerprint}))
   assert.deepEqual(await rows(h,'SELECT id FROM contacts WHERE external_id IN (?,?)','import:intercom:reviewed','import:intercom:replacement'),[])
   await writeFile(file,original)
   assert.match(preview.fingerprint,/^[a-f0-9]{64}$/)
   assert.equal((await run({apply:true,fingerprint:preview.fingerprint})).state,'completed')
   assert.equal((await run({apply:true,fingerprint:preview.fingerprint})).repeated,true)
  })
 } finally {
  await h.close()
  await rm(directory,{recursive:true,force:true})
 }
}
