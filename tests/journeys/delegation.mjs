import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,realpath,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {startApp} from './kit/app.mjs'
import {customerFixture} from '../helpers/delegation-journey/fixture.mjs'
import {client,newVisitor,runCase} from '../helpers/delegation-journey/case.mjs'
import {refusals} from '../helpers/delegation-journey/refusals.mjs'
import {push001Outcomes} from '../helpers/delegation/push-001-outcomes.mjs'
import {consentJourney} from '../helpers/delegation/consent.mjs'
import {relayStopJourney} from '../helpers/agent-door/relay-stop.mjs'
import {legacyApprovalUpgradeJourney} from '../helpers/agent-door/legacy-upgrade.mjs'
import {installerDraftJourney} from '../helpers/agent-door/installer-draft.mjs'
import {specialistDraftJourney} from '../helpers/agent-door/specialist-draft.mjs'
import {specialistApprovalPrivacyJourney} from '../helpers/agent-door/specialist-approval-privacy.mjs'
import {nativeDraftPrepareJourney} from '../helpers/agent-door/native-draft-prepare.mjs'
import {agentDoorOverloadProof} from '../helpers/agent-door/overload.mjs'

// The agent-fix journey runs the real packaged connector, paired to the real
// application on loopback; only the paid Codex CLI is scripted, against a
// disposable customer system.
let app,fixture,scratch,api,actor
before(async()=>{
 // As an ordinary `rer deploy` leaves it: no RER_INSTALLATION_ID, so grants belong to the app's own address.
 app=await startApp({listen:true});fixture=await customerFixture();scratch=await mkdtemp(join(await realpath(tmpdir()),'h2h-delegation-journey-'))
 const workspace=await app.seedWorkspace('fix',{name:'Agent fix journey',allowedOrigin:app.url});api=client(app.url,workspace.tokens.owner);actor={id:workspace.users.owner,projectId:workspace.projectId}
 await app.presenceAwayOff(workspace.projectId)
 // Work in another conversation never enters a delegated job's evidence.
 await (await newVisitor({origin:app.url,api,projectId:actor.projectId})).say('OUTSIDE SCOPED CONVERSATION')
})
after(async()=>{await fixture?.close();await app?.close();if(scratch)await rm(scratch,{recursive:true,force:true})})

test('a visitor\'s report is investigated read-only, an approved resolve child changes the customer system once, a separate investigation confirms it, and the person\'s Send reaches the visitor exactly once',async()=>{
 const seven=await runCase({origin:app.url,api,actor,fixture,directory:join(scratch,'case'),mobile:true})
 assert.equal(seven.jobs.length,3);assert.equal(seven.fixtureEvents.filter(event=>event.method==='POST').length,1)

 const deliveryFault=enabled=>app.db.prepare(enabled?"CREATE TRIGGER journey_delivery_fault BEFORE UPDATE OF status ON local_receipts WHEN NEW.status='sent' BEGIN SELECT RAISE(ABORT,'Journey simulated receipt acknowledgement outage: delivery unconfirmed'); END":'DROP TRIGGER journey_delivery_fault').run()
 await refusals({origin:app.url,api,actor,fixture,directory:join(scratch,'refusals'),deliveryFault})
 await push001Outcomes({app,api,actor,directory:join(scratch,'push-001')})
})

test('a connected application gets selected access only through native consent with an exact callback, a single-use code and PKCE; it repairs and publishes an article atomically with exact replay, meets stale, category and audience revisions as conflicts, loses erased evidence, and ends with membership loss or revocation',consentJourney)

test('a selected draft-preparation grant saves one native draft without reading or delivering the reply',nativeDraftPrepareJourney)

test('legacy Business approval principals survive upgrade, execute while running and stop after detachment without changing audit bytes',legacyApprovalUpgradeJourney)

test('Business relay pulls require durable running state and stop after signed detachment while the native owner retains access',relayStopJourney)

// The production router, native owner/password and shared policy run over real D1.
test('the support agent door binds Business ids to native people, preserves scoped reads and native transactions, enforces policy, replay, revision, Pause and consent, keeps internal work private, sends approved customer replies, publishes articles and erases its copies of erased people and customers',async()=>{
 const {agentDoorJourney}=await import('../helpers/agent-door/journey.mjs')
 await agentDoorJourney()
})

test('a paired agent read recovers once and withholds replay advice after admission, and writes keep their original keys',{timeout:420_000},agentDoorOverloadProof)
test('the installer prepares its exact workspace draft once and loses access on revocation', installerDraftJourney)
test('the specialist reads the waiting conversation and company knowledge, and its own words stay unsent for a person', specialistDraftJourney)
test('an approved specialist read stays private through erasure and an approved write leaves exactly one attributed, unsent Inbox draft', specialistApprovalPrivacyJourney)
