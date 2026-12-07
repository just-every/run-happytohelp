import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {seconds,signJws,canonical} from '../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

export const historyPolicy=JSON.parse(await readFile(new URL('../fixtures/business-effect-policy.json',import.meta.url),'utf8'))
export const historySurface=JSON.parse(await readFile(new URL('../helpers/agent-door/catchup-surface-journey.json',import.meta.url),'utf8'))
export const historyOwner=historyPolicy.rules.find(rule=>rule.class==='last-copy-loss').approver[0].slice('person:'.length)

export async function historyEffectsJourney({env,deployment,reviewer,scope,policy,signer,sub,sha,ok,json,session,orderFor,sign,token,done,mcp,listHistory,tool,labels,stage,until,baseline,digests,workspace,count,baseCounts,deliveries,startDeliveries,t,body,manifest}){
 const document=historyPolicy,iat=seconds(),head={revision:policy.revision+1,seq:policy.seq+1,digest:sha(canonical(document))}
 const signature=await signJws(signer.privateKey,signer.kid,'rer-agent-policy-revision+jwt',{v:1,iss:signer.issuer,catalogue:document.catalogue,
  business:policy.business,revision:head.revision,document_sha256:head.digest,confirmed_by:sub,confirmed_at:new Date(iat*1000).toISOString(),iat})
 const order=orderFor(head)
 const enrollment={id:randomUUID(),source_sha:deployment.RER_DEPLOY_SOURCE,fingerprint:deployment.RER_DEPLOY_FINGERPRINT,
  version_id:deployment.RER_VERSION.id,deployment_id:'synthetic-deployment',account_id:'synthetic-account',script:'synthetic-happytohelp',
  native_owner_id:reviewer,pair_generation:'synthetic-generation-1',consent_sha256:sha(order.digest),artifact_sha256:sha('artifact'),
  config_sha256:sha('config'),graph_sha256:sha('graph'),qualification_sha256:sha('qualification'),
  effects:historySurface.journey.map(step=>({surface:step.tool+'.history',classes:step.expect}))}
 await t.rows('INSERT INTO agent_door_receiver_qualifications(id,business_id,installation_id,seed,scope,statement_json) VALUES(?,?,?,?,?,?)',
  enrollment.id,policy.business,signer.installationId,'happytohelp',scope,JSON.stringify(enrollment))
 const receiver_authority={epoch:1,bindings:[enrollment.id]}
 const receiver={...enrollment,binding_epoch:receiver_authority.epoch}
 const seal=(seq,paused=false)=>signJws(signer.privateKey,signer.kid,'rer-agent-policy+jwt',{v:1,iss:signer.issuer,aud:env.origin,sub:signer.installationId,
  business:policy.business,seq,revision:head.revision,document,catalogue:document.catalogue,revision_signature:signature,iat,exp:iat+300,paused,
  receiver_authority:paused?{epoch:receiver_authority.epoch+1,bindings:[]}:receiver_authority})
 const receipt=await ok('/api/rer/agent-policy',json({policy:await seal(head.seq)},session))
 assert.ok(receipt.door.effects.surfaces.includes(tool('discard')+'.history'))
 const bound={receiver,catalogue:document.catalogue,installation_id:signer.installationId,revision:head.revision,seq:head.seq,document_sha256:head.digest}
 const bearer=await token(order.digest,{seed:'happytohelp',policy:bound})
 assert.deepEqual(await listHistory(bearer),historySurface.journey.map(step=>step.tool).sort())
 for(const [changes,expected] of [
  [{executor:randomUUID()},'order_actor_mismatch'],[{sponsor:randomUUID(),reviewer:randomUUID()},'order_actor_mismatch'],
  [{generation:'retired-pair'},'order_pair_changed'],[{worker:sha('other-worker')},'order_receiver_changed'],[{policy:{...head,digest:sha('other-policy')}},'order_policy_changed'],
 ]){
  if(changes.sponsor)changes.reviewer=changes.sponsor
  const foreign=orderFor(head,changes),other=await token(foreign.digest,{seed:'happytohelp',policy:bound})
  assert.equal((await mcp(other,tool('order'),{order:await sign(foreign)})).refused,expected)
 }
 assert.equal((await mcp(bearer,tool('order'),{order:await sign(orderFor(head,{generation:'another'}))})).refused,'order_consent_mismatch')
 await done(bearer,tool('order'),{order:await sign(order)})
 const beforeArchive=await count('ik_door_archives')
 assert.equal((await done(bearer,tool('reviews'))).reviews.length,labels.length)
 const held=await mcp(bearer,tool('discard'),{label:labels[0]})
 assert.equal(held.refused,'receiver_surface_unqualified')
 assert.ok((await done(bearer,tool('reviews'))).reviews.every(r=>r.state==='ready'))
 assert.equal(await count('ik_door_archives'),beforeArchive)
 const wrong=await stage(bearer,Buffer.from(JSON.stringify({ticket:{id:1,status:'open'}})),'not-history.json')
 assert.equal((await mcp(bearer,tool('plan'),{uploadId:wrong})).refused,'order_source_mismatch')
 const plan=await done(bearer,tool('plan'),{uploadId:await stage(bearer,body)})
 assert.equal(plan.manifest.digest,manifest.digest)
 assert.ok(plan.unmapped.some(r=>r.sourceId==='7806'&&r.reasons.some(reason=>reason.includes('6201'))))
 for(const label of labels){
  const preserved=await done(bearer,tool('plan'),{reviewLabel:label})
  assert.equal(preserved.state,'source_retained')
  assert.equal((await done(bearer,tool('discard'),{label})).state,'discarded')
 }
 assert.equal(await count('ik_door_archives'),beforeArchive+labels.length)
 assert.equal((await done(bearer,tool('discard'),{label:labels[0]})).state,'discarded')
 const apply=await until(bearer,'apply',plan.planId,'completed',{reviewedFingerprint:plan.fingerprint})
 assert.ok(apply.job.id)
 assert.equal((await done(bearer,tool('status'),{planId:plan.planId})).job.state,'completed')
 assert.equal((await done(bearer,tool('reconcile'),{planId:plan.planId})).ok,true)
 const imported={contacts:await count('contacts')-baseCounts.contacts,tickets:await count('conversations')-baseCounts.conversations,
  messages:await count('messages')-baseCounts.messages,media:await count('media')}
 assert.deepEqual(imported,{contacts:7,tickets:7,messages:102,media:0})
 await until(bearer,'undo',plan.planId,'undone')
 assert.deepEqual(await digests(workspace),baseline)
 assert.deepEqual({...await digests(deliveries),outbound:await t.outbound()},startDeliveries)
 await t.rows("UPDATE agent_door_receiver_qualifications SET withdrawn_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",enrollment.id)
 const before=await count('ik_door_uploads')
 assert.ok((await mcp(bearer,tool('upload'),{vendor:'zendesk',name:'withdrawn.ndjson',bundleSha256:sha('x'),totalBytes:1,totalChunks:1,index:0,chunkSha256:sha('x'),base64:'eA=='})).refused)
 assert.equal(await count('ik_door_uploads'),before)
 await ok('/api/rer/agent-policy',json({policy:await seal(head.seq+1,true)},session))
 assert.ok((await mcp(bearer,tool('reviews'))).refused)
 assert.equal((await t.rows('SELECT count(*) n FROM ik_door_settings WHERE enabled=1'))[0].n,0)
 console.log('HTH_HISTORY_RECEIPT '+JSON.stringify({binding:enrollment.id,plan:plan.planId,manifest:manifest.digest,
  applyJob:apply.job.id,imported,originalReviews:labels.length,archivedOriginals:await count('ik_door_archives')-beforeArchive,
  reconciled:true,workspaceRestored:true,deliveryDelta:0,withdrawnUploadDelta:0}))
}
