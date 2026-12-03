import assert from 'node:assert/strict'
import {nativeHarness} from './harness.mjs'
import {apply,review,rows,undo,upload} from './journey-kit.mjs'
import {assertBusinessEquality} from './business-equality.mjs'
import {staffFixture} from './staff-fixture.mjs'
import {staffGrantJourney} from './staff-grant.mjs'

export async function zendeskStaffJourney(){
 const h=await nativeHarness()
 try{
  const {archive,ndjson}=staffFixture()
  const before=await h.snapshot()
  const ready=await review(h,'zendesk',archive,'export_2026_12_03_102938.zip')
  assert.deepEqual(ready.plan.staff.map(({id,access})=>[id,access]),[
   ['51','carry'],['52','carry'],['53','held'],['54','held'],['55','held'],['56','held']
  ])
  const decision=(kind,id)=>ready.plan.decisions.find(row=>row.kind===kind&&row.sourceId===id)
  const target=decision('user','51').targets.find(row=>row.kind==='staff')
  for(const [kind,id] of [['identity','3051'],['group_membership','6101']]){
   assert.deepEqual(decision(kind,id).carriedWith,{kind:'staff',id:target.id})
   assert.deepEqual(decision(kind,id).omissions,[])
  }
  assert.equal(decision('identity','3053').carriedWith,undefined)
  assert.ok(decision('group','61').omissions.every(row=>row.reason!=='group_memberships_and_default_require_native_review'))
  assert.ok(decision('group','62').omissions.some(row=>row.reason==='group_memberships_and_default_require_native_review'))
  assertBusinessEquality(before,await h.snapshot())
  await apply(h,ready)
  const staff=await rows(h,`SELECT users.id, users.name, membership.role, group_concat(groups.name) groups, role.ticket_scope_json scope
   FROM move_in_origins origin JOIN users ON users.id=origin.target_id
   JOIN memberships membership ON membership.project_id=origin.project_id AND membership.user_id=users.id
   LEFT JOIN member_roles member ON member.project_id=membership.project_id AND member.user_id=users.id
   LEFT JOIN project_roles role ON role.project_id=member.project_id AND role.id=member.role_key
   LEFT JOIN ticket_group_members assignment ON assignment.project_id=membership.project_id AND assignment.user_id=users.id
   LEFT JOIN ticket_groups groups ON groups.project_id=assignment.project_id AND groups.id=assignment.group_id
   WHERE origin.target_kind='staff' GROUP BY users.id ORDER BY users.name`)
  assert.deepEqual(staff.map(({id,...access})=>access),[
   {name:'Ruth Clarke',role:'operator',groups:'Restoration',scope:JSON.stringify({groupIds:(await rows(h,"SELECT id FROM ticket_groups WHERE name='Restoration'")).map(row=>row.id),includeUngrouped:false})},
   {name:'Wayne Li',role:'admin',groups:null,scope:null}
  ])
  assert.deepEqual(await rows(h,`SELECT contacts.name, companies.name company, COALESCE(json_extract(contacts.metadata_json,'$.is_blocked'),0) blocked
   FROM contacts JOIN contact_companies link ON link.project_id=contacts.project_id AND link.contact_id=contacts.id
   JOIN companies ON companies.project_id=link.project_id AND companies.id=link.company_id ORDER BY contacts.name`),[
   {name:'Iris Peake',company:'Harbor Tours',blocked:0},{name:'Leon Moray',company:'Harbor Tours',blocked:1}
  ])
  assert.deepEqual(await rows(h,`SELECT c.subject,g.name FROM conversations c LEFT JOIN ticket_groups g ON g.id=c.group_id AND g.project_id=c.project_id ORDER BY c.subject`),[
   {subject:'Lantern restoration',name:'Restoration'},{subject:'Shipment confirmation',name:null}
  ])
  const after=await h.snapshot()
  // Membership changes invalidate existing audience evidence, including when
  // undo restores the same roster. The other workspace's fence stays intact.
  const advanceAudiences=audiences=>audiences.map(row=>row.project_id==='p'
   ? {...row,revision:{sqliteInteger:String(BigInt(row.revision.sqliteInteger)+BigInt(staff.length))}}
   : row)
  // The integration fence advances for each user and membership mutation.
  const advanceIntegrations=epochs=>epochs.map(row=>({...row,
   revision:{sqliteInteger:String(BigInt(row.revision.sqliteInteger)+BigInt(2*staff.length))}}))
  assert.deepEqual(after.edition_audiences,advanceAudiences(before.edition_audiences))
  assert.deepEqual(after.integration_authority_epoch,advanceIntegrations(before.integration_authority_epoch))
  assert.deepEqual(after.identity_tokens,before.identity_tokens)
  assert.deepEqual(after.sessions,before.sessions)
  assert.deepEqual(after.credentials,before.credentials)
  assert.equal(h.outbound,0)
  assert.equal((await upload(h,'zendesk',archive,'export_2026_12_03_102938.zip')).id,ready.id)
  const repeated=await review(h,'zendesk',ndjson,'export_2026_12_03_102938_1.json')
  await apply(h,repeated)
  assertBusinessEquality(after,await h.snapshot())
  await undo(h,ready)
  const removed=new Set(staff.map(row=>row.id))
  // Deleted staff keep their recovery fence, so recreating the deterministic ID
  // cannot revive approval or recovery state from the previous membership.
  const recoveryEpochs=after.identity_recovery_epochs.map(row=>removed.has(row.user_id)
   ? {...row,epoch:{sqliteInteger:String(BigInt(row.epoch.sqliteInteger)+1n)}}
   : row)
  assert.deepEqual(after.identity_recovery_epochs.filter(row=>!removed.has(row.user_id)),before.identity_recovery_epochs)
  assertBusinessEquality({...before,edition_audiences:advanceAudiences(after.edition_audiences),
   identity_recovery_epochs:recoveryEpochs,integration_authority_epoch:advanceIntegrations(after.integration_authority_epoch)},await h.snapshot())
  assert.equal(h.outbound,0)
  await staffGrantJourney(h,ndjson)
 }finally{await h.close()}
}
