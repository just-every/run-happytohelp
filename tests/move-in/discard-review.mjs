import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {packZendesk} from '../../scripts/pack-zendesk-offline.mjs'
import {nativeHarness} from './harness.mjs'
import {assertBusinessEquality} from './business-equality.mjs'
import {root,json,review,apply,rows} from './journey-kit.mjs'

const at='2024-01-01T00:00:00Z'
const user=name=>({id:1,role:'end-user',name,email:'synthetic-discard-1@example.test',created_at:at})
const ticket=id=>({id,requester_id:1,subject:`synthetic-discard-${id}`,status:'open',created_at:at,updated_at:at,via:{channel:'email'},comment_count:1,comments:[{id:id*10,author_id:1,body:`synthetic-discard body ${id}`,public:true,created_at:at}]})

/** A move in several packed files: a person repeated unchanged in a later file
 * is the same source, while a really changed person still conflicts. A review
 * nobody wants is discarded with its private files, writing nothing to the
 * workspace, and the same file can then be reviewed again. */
export async function packedMoveAndDiscardJourney(){
 const dir=await mkdtemp(join(tmpdir(),'synthetic-discard-'))
 const pack=async(name,users,tickets)=>{
  await writeFile(join(dir,`${name}-users.json`),JSON.stringify({users}))
  await writeFile(join(dir,`${name}-tickets.json`),JSON.stringify({tickets}))
  await writeFile(join(dir,`${name}.json`),JSON.stringify({format:'happytohelp-zendesk-offline-v1',files:[{kind:'user',path:`${name}-users.json`},{kind:'ticket',path:`${name}-tickets.json`}]}))
  return packZendesk(join(dir,`${name}.json`))
 }
 const h=await nativeHarness()
 try{
  await apply(h,await review(h,'zendesk',await pack('first',[user('Synthetic Discard')],[ticket(1001)]),'first.ndjson'))
  const second=await review(h,'zendesk',await pack('second',[user('Synthetic Discard')],[ticket(1002),ticket(1001)]),'second.ndjson')
  assert.equal(second.plan.counts.rejected,0,JSON.stringify(second.plan.decisions.map(d=>d.rejection)))
  const changed=await review(h,'zendesk',await pack('changed',[user('Synthetic Discard Renamed')],[ticket(1003)]),'changed.ndjson')
  assert.equal(changed.plan.decisions.find(d=>d.kind==='user').rejection,'source_changed_conflict')

  const before=await h.snapshot(),custody=async()=>(await (await h.files).list({prefix:`move-in/p/${changed.id}/`})).objects.length
  assert.ok(await custody()>0)
  assert.equal((await h.raw(`${root}/${changed.id}/discard`,{...json({}),actor:'foreign'})).response.status,404)
  assert.deepEqual((await h.call(`${root}/${changed.id}/discard`,json({}))).data,{id:changed.id,discarded:true})
  assertBusinessEquality(before,await h.snapshot(),'a discarded review writes nothing to the workspace')
  assert.ok(!(await h.call(root)).data.some(run=>run.id===changed.id))
  assert.equal(await custody(),0)
  for(const table of ['move_in_records','move_in_identity_links'])assert.equal((await rows(h,`SELECT 1 FROM ${table} WHERE run_id=?`,changed.id)).length,0)
  assert.equal((await rows(h,"SELECT 1 FROM audit_events WHERE action='import.discard'")).length,1)

  const again=await review(h,'zendesk',await pack('changed',[user('Synthetic Discard Renamed')],[ticket(1003)]),'changed.ndjson')
  assert.notEqual(again.id,changed.id)
  await apply(h,second)
  assert.equal((await h.raw(`${root}/${second.id}/discard`,json({}))).response.status,409,'an applied import is undone, never discarded')
  assert.equal((await rows(h,'SELECT 1 FROM conversations')).length,2)
 }finally{await h.close();await rm(dir,{recursive:true,force:true})}
}
