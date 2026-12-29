import {zendeskFidelityJourney} from '../move-in/zendesk-fidelity.mjs'
import {mountedErasureStates} from '../move-in/legacy-adoption-integration/erasure-states.mjs'
import {mountedOrderingJourney} from '../move-in/legacy-adoption-integration/ordering.mjs'
import {legacyAdoptionJourney} from '../helpers/legacy-adoption/journey.mjs'
import {mountedAdoptionJourney} from '../move-in/legacy-adoption-integration/journey.mjs'
import {reservationAttachments} from '../move-in/legacy-adoption-integration/reservation-attachments.mjs'
import {legacyPackageAdmission} from '../move-in/legacy-adoption-integration/admission.mjs'
import test from 'node:test'
import {outcomesJourney} from '../move-in/outcomes.mjs'
import {vendorRepliesJourney} from '../move-in/vendor-replies.mjs'
import {vendors} from '../move-in/vendor-reply-kit.mjs'
import {reviewImportJourney} from '../move-in/review-import.mjs'
import {correctedOwnerJourney,correctedAgentJourney} from '../move-in/corrected-zendesk.mjs'
import {reviewAgainJourney} from '../move-in/review-again.mjs'

// Each phase owns fresh installations. Await registrations as well as phases so
// this file stays sequential even when the caller enables test concurrency.
async function phases(journeys){
 for(const journey of journeys){
  const start=Date.now()
  try{await journey()}finally{console.log('IMPORT_ADMISSION_PHASE',JSON.stringify({journey:journey.name,duration_ms:Date.now()-start}))}
 }
}

await test('a corrected Zendesk upload needs a fresh owner review after undo, while an agent keeps the disputed comment',{timeout:240_000},async()=>{
 await phases([correctedOwnerJourney,correctedAgentJourney])
})

await test('a corrected Zendesk file keeps private originals, a single pending review and erasure across reviews',{timeout:180_000},reviewAgainJourney)

await test('review an export, import its history and private notes, repeat and repackage without effects, then undo exactly',{timeout:480_000},async()=>{
 await phases([reviewImportJourney,async function zendeskAndHelpScoutReplies(){await vendorRepliesJourney(vendors.slice(0,2))},legacyAdoptionJourney])
})

await test('adopt mounted history, recover Worker stops and expired or orphaned attachments, and enforce authority and ordering',{timeout:480_000},async()=>{
 await phases([legacyPackageAdmission,mountedAdoptionJourney,outcomesJourney,mountedOrderingJourney,async function expiredAndOrphanedAttachmentRecovery(){await reservationAttachments(['stop-expiry','orphan'])}])
})

await test('erase mounted import states, preserve Freshdesk and Intercom replies and recover signed-out attachment custody',{timeout:480_000},async()=>{
 await phases([mountedErasureStates,async function freshdeskAndIntercomReplies(){await vendorRepliesJourney(vendors.slice(2))},async function signedOutAttachmentRecovery(){await reservationAttachments(['signout'])}])
})

await test('after a Zendesk move-in, unrelated fresh mail starts its own ticket while keyed replies and live threads continue',{timeout:240_000},async()=>{
 const {freshMailAfterMoveIn}=await import('../move-in/fresh-mail.mjs')
 await freshMailAfterMoveIn()
})

await test('import a documented synthetic Zendesk workspace with a field ledger, repeat it through NDJSON and undo exactly',{timeout:480_000},zendeskFidelityJourney)

await test('move Lantern Wharf from its Zendesk account and Help Center files, repeat and undo', {timeout:480_000}, async()=>{
 const {lanternWharfJourney}=await import('../move-in/lantern-wharf.mjs')
 const {zendeskStaffJourney}=await import('../move-in/staff-journey.mjs')
 await phases([zendeskStaffJourney,lanternWharfJourney])
})

await test('move in through several packed files, discard an unwanted review without workspace effects and review the file again',{timeout:480_000},async()=>{
 const {packedMoveAndDiscardJourney}=await import('../move-in/discard-review.mjs')
 const {agentFilesJourney}=await import('../move-in/agent-files-journey.mjs')
 const {renewedLinksJourney}=await import('../move-in/went-on.mjs')
 const {uploadFollowJourney}=await import('../move-in/upload-follow-journey.mjs')
 const {returnJourney}=await import('../move-in/return-journey.mjs')
 const {thereAndBackJourney,monthHereJourney}=await import('../move-in/there-and-back.mjs')
 const {zendeskFollowJourney}=await import('../move-in/follow-journey.mjs')
 // The company that does not move in at all: its agent works in the desk it keeps.
 const {keptDeskJourney,oneKindThereJourney}=await import('../outside-desk/journey.mjs'),{freshdeskJourney}=await import('../outside-desk/second-desk.mjs'),{plainKeyJourney}=await import('../outside-desk/plain-key.mjs'),{changedSinceReadJourney}=await import('../outside-desk/changed-since.mjs')
 await packedMoveAndDiscardJourney()
 await agentFilesJourney()
 await renewedLinksJourney()
 await uploadFollowJourney()
 await returnJourney()
 const {peopleHereJourney,typedAddressJourney}=await import('../move-in/people-here.mjs')
 await peopleHereJourney();await typedAddressJourney()
 await thereAndBackJourney()
 await monthHereJourney()
 await zendeskFollowJourney()
 await keptDeskJourney()
 await changedSinceReadJourney()
 await oneKindThereJourney()
 await freshdeskJourney()
 await plainKeyJourney()
})

await test('a firm without mail or a Business lets its own agent into the desk it keeps',{timeout:240_000},async()=>{
 const {ownKeyKeptDeskJourney}=await import('../outside-desk/own-key.mjs')
 await ownKeyKeptDeskJourney()
})

await test('Zendesk packing keeps source thread order, reconciles history, preserves complete threads and refuses missing or repeated list pages',async t=>{
 const {paginatedZendeskFiles,incompleteZendeskPages}=await import('../move-in/zendesk-packing.mjs')
 await paginatedZendeskFiles()
 await incompleteZendeskPages(t)
})

await test('Zendesk review preserves publication, replay and customer preferences',async t=>{
 const {zendeskReviewEdges}=await import('../move-in/zendesk-review-edges.mjs')
 await zendeskReviewEdges(t)
})
