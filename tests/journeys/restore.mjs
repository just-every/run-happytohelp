import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,cp,readFile,writeFile,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {readArtifact} from '../helpers/artifact-payloads.mjs'
import {sha256} from '../helpers/recovery/snapshot.mjs'
import {recoveryComparison} from '../helpers/recovery/comparison.mjs'
import {recoveryRestoreJourney} from '../helpers/identity/recovery-restore/journey.mjs'
import {excludedTable} from '@runeditrun/rer/modules/portability/catalogue'
import {archivePolicy} from '../../scripts/installer/portability-policy.mjs'
import journalPolicy,{journalStops} from '../../scripts/installer/journal-archive-policy.mjs'
import {inboxRebuildSql} from '../../scripts/installer/inbox-entries-sql.mjs'
import {cutoverRebuildSql} from '../../scripts/installer/cutover-bounds-sql.mjs'
import {contactTallyRebuildSql} from '../../scripts/installer/contact-bounds-sql.mjs'
import {reportProjectionRebuildSql} from '../../scripts/installer/reports-rebuild.mjs'

test('a populated packaged install restores from its documented credential-free backup into a fresh destination with every row, object and metadata equal, sessions and password sign-in working, setup closed and delegated credentials gone',{timeout:20*60_000},async()=>{
 const scratch=await mkdtemp(join(tmpdir(),'h2h-recovery-')),output=process.env.H2H_EVIDENCE_DIR?await mkdtemp(join(resolve(process.env.H2H_EVIDENCE_DIR),'recovery-')):scratch
 try{
  // The actual artifact this build emitted, identified by its bytes and migration ledger.
  const build=join(scratch,'build');await mkdir(build);await cp('delivery-artifact',join(build,'delivery-artifact'),{recursive:true})
  const source=join(build,'delivery-artifact/happytohelp-worker-artifact.json'),artifact=await readArtifact(source),bytes=await readFile(source)
  await writeFile(join(build,'delivery-artifact/artifact.json'),bytes)
  await writeFile(join(build,'build.json'),JSON.stringify({sourceSha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),artifactSha256:sha256(bytes),migrations:artifact.deploymentSpec.migrations.map(({name,sha256})=>({name,sha256}))}))
  await recoveryRestoreJourney()
  await recoveryComparison(build,join(output,'proof'))
 }finally{await rm(scratch,{recursive:true,force:true})}
})

// A table every import rebuilds from the restored rows must not travel: its rows follow write history, so a restored export would order them differently.
test('every derived table an import rebuilds stays out of the archive, so a restored export equals its source',()=>{
 const rebuilt=[...new Set([inboxRebuildSql,cutoverRebuildSql,contactTallyRebuildSql,reportProjectionRebuildSql].flatMap(sql=>[...sql.matchAll(/DELETE FROM (\w+)/g)].map(match=>match[1])))]
 assert.ok(rebuilt.length,'the rebuild statements name the derived tables')
 for(const table of rebuilt)assert.ok(excludedTable(table,archivePolicy),table+' is rebuilt by import and is not archived')
})

test('a later do-not-write mark needs its customer message and Pause needs its AI stop, without replacing the older desk',async()=>{
 // The journal dispatcher takes these fields from the later row, including
 // their removal. No log entry, whole contact or whole settings row is a rule.
 assert.deepEqual(journalPolicy.contactStops,{
  contacts:['metadata_json.do_not_write'],
  project_settings:['settings_json.ai_reply_stopped','settings_json.ai_reply_mode','settings_json.ai_reply_mode_since'],
 })
 const mark={message_id:'request',conversation_id:'ticket',at:25,by:{type:'user',id:'owner'}}
 const customer={project_id:'desk',id:'person',email:'person@example.test',metadata_json:'{"provided_name":"Earlier"}'}
 const message={project_id:'desk',id:'request',conversation_id:'ticket',actor_id:'person',actor_role:'contact',content:'Please stop mailing me.'}
 const settings={project_id:'desk',settings_json:'{"timezone":"UTC","ai_reply_mode":"draft"}'}
 const held={ai_reply_mode:'off',ai_reply_mode_since:30,ai_reply_stopped:{by:'here',at:30,mode:'draft'},timezone:'Asia/Tokyo'}
 const later=async(metadata,ai=held)=>journalStops([{items:[
  {kind:'row',table:'agent_door_state',row:{id:1,local_paused:1}},
  {kind:'row',table:'contacts',row:{...customer,metadata_json:JSON.stringify(metadata)}},
  {kind:'row',table:'project_settings',row:{...settings,settings_json:JSON.stringify(ai)}},
  {kind:'row',table:'audit_events',row:{action:'contact.do_not_write_set',detail_json:JSON.stringify(mark)}},
 ]}])
 const restore=(stops,source)=>{
  stops.input('contacts',customer)
  stops.input('project_settings',settings)
  stops.input('projects',{id:'desk'})
  if(source)stops.input('messages',source)
  stops.check()
 }
 const stops=await later({do_not_write:mark})
 restore(stops,message)
 for(const missing of [null,{...message,erased_at:50},{...message,project_id:'another'},{...message,conversation_id:'other'},{...message,actor_role:'operator'}]){
  const broken=await later({do_not_write:mark})
  assert.throws(()=>restore(broken,missing),/do-not-write/)
 }
 // After a correction the old audit entry does not require the message.
 restore(await later({}),null)
 await assert.rejects(later({},{...held,ai_reply_mode:'auto'}),/AI stop/)
 const absent=await later({do_not_write:mark})
 absent.input('messages',message)
 absent.input('project_settings',settings)
 assert.throws(()=>absent.check(),/matching contact/)
 const unmatched=await later({})
 assert.throws(()=>unmatched.check(),/matching project settings/)
 const unpaired=await later({},{ai_reply_mode:'off'})
 assert.throws(()=>restore(unpaired,message),/Pause has no matching AI stop/)
 const louder=await later({},{ai_reply_mode:'auto'})
 assert.throws(()=>restore(louder,message),/allow more replies/)
})
