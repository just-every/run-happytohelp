import {helpScoutReview} from '../move-in/helpscout-review.mjs'
import {helpScoutBusinessJourney} from "../move-in/helpscout-business.mjs"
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

// Each phase owns fresh installations. Await registrations as well as phases so
// this file stays sequential even when the caller enables test concurrency.
async function phases(journeys){
 for(const journey of journeys){
  const start=Date.now()
  try{await journey()}finally{console.log('IMPORT_ADMISSION_PHASE',JSON.stringify({journey:journey.name,duration_ms:Date.now()-start}))}
 }
}

await test('review an export, import its history and private notes, repeat and repackage without effects, then undo exactly',{timeout:480_000},async()=>{
 await phases([reviewImportJourney,async function zendeskAndHelpScoutReplies(){await vendorRepliesJourney(vendors.slice(0,2))},legacyAdoptionJourney])
})

await test('adopt mounted history, recover Worker stops and expired or orphaned attachments, and enforce authority and ordering',{timeout:480_000},async()=>{
 await phases([legacyPackageAdmission,mountedAdoptionJourney,outcomesJourney,mountedOrderingJourney,async function expiredAndOrphanedAttachmentRecovery(){await reservationAttachments(['stop-expiry','orphan'])}])
})

await test('erase mounted import states, preserve Freshdesk and Intercom replies and recover signed-out attachment custody',{timeout:480_000},async()=>{
 await phases([mountedErasureStates,async function freshdeskAndIntercomReplies(){await vendorRepliesJourney(vendors.slice(2))},async function signedOutAttachmentRecovery(){await reservationAttachments(['signout'])}])
})

await test('import a documented synthetic Zendesk workspace with a field ledger, repeat it through NDJSON and undo exactly',{timeout:480_000},zendeskFidelityJourney)

await test("move a Help Scout API export through the Business agent door and reconcile its native records", {timeout:480_000}, helpScoutBusinessJourney)

await test('Help Scout import review covers source identities, receipt totals and Docs audiences', {timeout:480_000}, helpScoutReview)
