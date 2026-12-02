import assert from 'node:assert/strict'
import {randomBytes,createHash} from 'node:crypto'
import {readFile,readdir} from 'node:fs/promises'
import {nativeHarness} from './harness.mjs'
import {apply,review,rows,undo,upload} from './journey-kit.mjs'
import {zip} from './zip.mjs'
import {assertBusinessEquality} from './business-equality.mjs'

const fixture=new URL('../fixtures/zendesk/lantern-wharf/',import.meta.url)

export async function lanternWharfJourney(){
 const entries=await Promise.all((await readdir(fixture)).sort().map(async name=>({name,body:await readFile(new URL(name,fixture),'utf8')})))
 const archive=zip(entries),account=entries.find(e=>e.name==='account.ndjson').body.trim().split('\n').map(JSON.parse)
 const tickets=[...new Map(account.filter(r=>r.ticket).map(({ticket})=>[ticket.id,ticket])).values()]
 const h=await nativeHarness()
 try{
  await h.call('/api/knowledge/p/experience',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({defaultLocale:'en-us',locales:['en-us','fr']})})
  const before=await h.snapshot(),ready=await review(h,'zendesk',archive,'lantern-wharf.zip')
  const decisions=ready.plan.decisions
  assert.deepEqual(decisions.filter(d=>d.rejection).map(d=>[d.kind,d.sourceId,d.rejection]),[])
  assert.equal(ready.plan.counts.duplicates,1)
  assert.equal(decisions.filter(d=>d.kind==='translation'&&d.carriedWith?.kind==='article').length,3)
  assert.equal(decisions.filter(d=>d.kind==='subscription'&&d.carriedWith?.kind==='contact').length,2)
  for(const article of decisions.filter(d=>d.kind==='article')){
   assert.ok(!article.omissions.some(o=>['position','locale','source_locale'].some(k=>o.reason==='unsupported_source_field:'+k)))
  }
  const ratingDecision=decisions.find(d=>d.kind==='satisfaction_rating')
  assert.equal(ratingDecision.carriedWith.kind,'conversation')
  assert.equal(ready.plan.staff.length,8)
  assert.equal(ready.plan.staff.find(p=>p.id==='227').state,'Suspended')
  assert.equal(ready.plan.staff.find(p=>p.id==='228').role,'admin')
  assertBusinessEquality(before,await h.snapshot())
  await apply(h,ready)
  const imported=await rows(h,'SELECT * FROM move_in_conversations')
  assert.equal(imported.length,tickets.length)
  assert.equal((await rows(h,'SELECT id FROM messages')).length,tickets.flatMap(t=>t.comments).filter(c=>c.public).length)
  assert.equal((await rows(h,'SELECT id FROM move_in_notes')).length,tickets.flatMap(t=>t.comments).filter(c=>!c.public).length)
  const contactRows=await rows(h,'SELECT id,external_id,name,email,is_verified,metadata_json FROM contacts')
  assert.equal(contactRows.length,120)
  for(const {user} of account.filter(r=>r.user?.role==='end-user')){
   const row=contactRows.find(c=>c.external_id==='import:zendesk:'+user.id),meta=JSON.parse(row.metadata_json)
   assert.deepEqual([row.name,row.email,row.is_verified,meta.timezone,Boolean(meta.is_blocked)],[user.name,user.email,0,user.iana_time_zone,user.suspended||!user.active])
  }
  for(const id of [41001,41003,41008,41035,41150]){
   const t=tickets.find(t=>t.id===id),native=imported.find(c=>c.source_id===String(id))
   const [c]=await rows(h,'SELECT * FROM conversations WHERE id=?',native.conversation_id)
   const requester=contactRows.find(row=>row.id===c.contact_id)
   assert.deepEqual([native.subject,c.status_category,c.priority,c.created_at,c.updated_at,requester.external_id],[t.subject,t.status==='hold'?'on_hold':t.status,t.priority,Date.parse(t.created_at),Date.parse(t.updated_at),'import:zendesk:'+t.requester_id])
   const [field]=await rows(h,'SELECT value_json FROM ticket_field_values WHERE conversation_id=?',c.id)
   assert.equal(JSON.parse(field.value_json),t.custom_fields[0].value)
   const tags=await rows(h,'SELECT name FROM workspace_tags t JOIN conversation_tags ct ON ct.tag_id=t.id WHERE ct.conversation_id=?',c.id)
   assert.deepEqual(tags.map(row=>row.name).sort(),[...t.tags].sort())
   for(const comment of t.comments){
    const [row]=comment.public?await rows(h,'SELECT m.content,m.created_at,s.author_json FROM messages m JOIN move_in_message_sources s ON s.message_id=m.id WHERE m.conversation_id=? AND s.source_id=?',c.id,String(comment.id)):await rows(h,'SELECT content,created_at,author_json FROM move_in_notes WHERE conversation_id=?',c.id)
    assert.deepEqual([row.content,row.created_at,JSON.parse(row.author_json).id],[comment.body,Date.parse(comment.created_at),String(comment.author_id)])
   }
   const {history}=await h.call('/api/conversations/'+c.id+'/imported-history')
   assert.equal(history.organizationId,String(t.organization_id))
   if(id===41035)assert.equal(history.satisfaction.updated_at,t.updated_at)
   assert.equal(history.satisfaction.score,t.satisfaction_rating.score)
   assert.equal(history.satisfaction.comment,t.satisfaction_rating.comment)
  }
  assert.equal((await rows(h,'SELECT id FROM companies')).length,6)
  assert.equal((await rows(h,"SELECT id FROM ticket_groups WHERE id LIKE 'mi_%'")).length,3)
  assert.equal((await rows(h,'SELECT id FROM macros')).length,3)
  assert.equal((await rows(h,"SELECT archived_at FROM macro_heads h JOIN macros m ON m.id=h.macro_id WHERE m.title='Retired jig procedure'"))[0].archived_at,Date.parse('2025-11-08T18:15:00Z'))
  const articles=await rows(h,'SELECT a.title,a.status,s.name section,c.name category FROM knowledge_articles a JOIN knowledge_categories s ON s.id=a.category_id JOIN knowledge_categories c ON c.id=s.parent_id ORDER BY a.title')
  assert.deepEqual(articles.map(a=>[a.title,a.status,a.section,a.category]),[
   ['Align the blue marks','published','Calibration','Field service'],['Read the dial','published','Calibration','Field service'],['Workshop checklist','draft','Repairs','Field service']])
  const localized=await rows(h,'SELECT t.title,t.content,t.locale,t.review_status,t.published_source_version,a.publication_version FROM knowledge_translations t JOIN knowledge_articles a ON a.id=t.article_id ORDER BY t.title')
  assert.equal(localized.length,3)
  for(const t of localized){assert.equal(t.locale,'fr');assert.equal(t.published_source_version,t.review_status==='draft'?null:t.publication_version)}
  const attachment=decisions.find(d=>d.kind==='ticket'&&d.sourceId==='41003')
  assert.ok(attachment.omissions.some(o=>o.reason.includes('98071')))
  assert.ok(decisions.find(d=>d.kind==='subscription'&&d.sourceId==='183').omissions.some(o=>o.reason==='subscription_person_inactive_or_unconfirmed'))
  assert.equal(contactRows.filter(row=>JSON.parse(row.metadata_json).help_section_follows).length,2)
  const privateGroup={...JSON.parse(entries.find(e=>e.name==='groups.json').body).groups[0],id:440,is_public:false}
  const privateTicket={...tickets[0],id:51001,group_id:440,tags:['confidential-group-tag']}
  const privatePlan=await review(h,'zendesk',JSON.stringify({group:privateGroup})+'\n'+JSON.stringify({ticket:privateTicket}),'restricted.ndjson')
  assert.deepEqual(privatePlan.plan.decisions.filter(d=>d.rejection).map(d=>d.rejection).sort(),['private_group_access_unavailable','ticket_group_access_unavailable'])
  assert.equal(privatePlan.plan.decisions.some(d=>d.kind==='tag-name'),false)
  const after=await h.snapshot()
  const replay=await upload(h,'zendesk',archive,'lantern-repeat.zip')
  assert.equal(replay.id,ready.id)
  assertBusinessEquality(after,await h.snapshot())
  const repacked=await review(h,'zendesk',zip([...entries].reverse()),'lantern-repacked.zip')
  assert.deepEqual(repacked.plan.decisions.filter(d=>d.rejection).map(d=>[d.kind,d.sourceId,d.rejection]),[])
  await apply(h,repacked)
  assertBusinessEquality(after,await h.snapshot())
  assert.equal(h.outbound,0)
  await undo(h,ready)
  assertBusinessEquality(before,await h.snapshot())

  // An already authenticated customer opens their own portal. No email challenge
  // or customer impersonation is part of the migration.
  const files=entries.filter(e=>['articles.json','sections.json','categories.json','translations.json','subscriptions.json','ticket_fields.json','groups.json'].includes(e.name))
  const subscriptions=files.find(file=>file.name==='subscriptions.json'),supplement=JSON.parse(subscriptions.body)
  for(const [id,locale] of [[184,'fr'],[185,'de']])supplement.subscriptions.push({...supplement.subscriptions[0],id,locale})
  supplement.count=supplement.subscriptions.length
  subscriptions.body=JSON.stringify(supplement)
  const ownTicket=tickets.find(t=>t.id===41002)
  const sample=account.filter(r=>[102,103,105,219,222].includes(r.user?.id)||r.organization||r.ticket?.id===ownTicket.id)
  files.push({name:'selected.ndjson',body:sample.map(JSON.stringify).join('\n')})
  await apply(h,await review(h,'zendesk',zip(files),'portal-sample.zip'))
  const customer=async id=>{
   const [ct]=await rows(h,'SELECT id,email FROM contacts WHERE external_id=?','import:zendesk:'+id)
   // Seed only the already issued test challenge. Redeem through the real
   // single-use route so choosing a new blank contact would fail this test.
   const link=randomBytes(32).toString('hex'),hash=createHash('sha256').update(link).digest('hex')
   await h.db.prepare("INSERT INTO portal_links(token_hash,project_id,email,return_path,expires_at) VALUES(?,'p',?,'/portal/p',?)").bind(hash,ct.email,Date.now()+600000).run()
   const {response}=await h.raw('/api/portal/p/access/verify?token='+link)
   if(id===219){assert.equal(response.status,400);return {}}
   assert.equal(response.status,303)
   return {Cookie:response.headers.get('Set-Cookie').split(';')[0]}
  }
  const member=await customer(102),other=await customer(103),suspended=await customer(219)
  const [importedTicket]=await rows(h,'SELECT conversation_id FROM move_in_conversations WHERE source_id=?',String(ownTicket.id))
  const path='/api/portal/p/tickets/'+importedTicket.conversation_id
  const own=await h.raw(path,{headers:member})
  assert.equal(own.response.status,200)
  assert.deepEqual(own.data.messages.map(m=>m.content),ownTicket.comments.filter(c=>c.public).map(c=>c.body))
  assert.equal((await h.raw(path,{headers:other})).response.status,404)
  assert.equal((await h.raw('/api/conversations/'+importedTicket.conversation_id+'/imported-history',{actor:'foreign'})).response.status,404)
  const getPrefs=headers=>h.raw('/api/portal/p/preferences',{headers})
  const prefs=await getPrefs(member)
  assert.equal(prefs.response.status,200)
  assert.deepEqual(prefs.data.followedSections.map(s=>[s.name,s.locale,s.articles.map(a=>a.title).sort()]),[['Calibration','en-us',['Align the blue marks','Read the dial']],['Calibration','fr',['Aligner les repères','Lire le cadran']],['Calibration','de',[]]])
  assert.equal((await getPrefs(other)).data.followedSections,undefined)
  assert.equal((await getPrefs(suspended)).response.status,401)
  const unfollow=(headers,origin='https://app.example')=>h.raw('/api/portal/p/preferences/sections/181/unfollow',{method:'POST',headers:{...headers,Origin:origin,'Content-Type':'application/json'},body:'{}'})
  assert.equal((await unfollow({})).response.status,401)
  assert.equal((await unfollow(member,'https://other.example.org')).response.status,403)
  assert.equal((await unfollow(other)).response.status,200)
  assert.deepEqual((await getPrefs(member)).data.followedSections,prefs.data.followedSections)
  assert.equal((await unfollow(member)).response.status,200)
  assert.deepEqual((await getPrefs(member)).data.followedSections.map(s=>s.locale),['fr','de'])
  const home=await h.raw('/api/knowledge/public/p/articles?locale=fr',{headers:{Authorization:''}})
  assert.equal(home.response.status,200)
  assert.match(JSON.stringify(home.data),/Aligner les repères/)
  assert.doesNotMatch(JSON.stringify(home.data),/Liste pour l’atelier|Réglages privés|Technician settings/)
  assert.equal(h.outbound,0)
 }finally{await h.close()}
}
