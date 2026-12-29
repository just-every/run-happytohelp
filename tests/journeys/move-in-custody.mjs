import {legacyV1CleanupJourney} from '../move-in/legacy-adoption-integration/v1-cleanup.mjs'
import test from 'node:test'
import {legacyCustodyJourney} from '../helpers/legacy-custody/journey.mjs'
import {custodyJourney} from '../move-in/custody-journey.mjs'
import {reviewAgainJourney} from '../move-in/review-again.mjs'

test('reviewers lose and regain import authority, keep later work after a stop and preserve privacy and erasure across fresh reviews',{timeout:180_000},async()=>{
 await custodyJourney()
 await reviewAgainJourney()
 await legacyCustodyJourney()
 await legacyV1CleanupJourney()
})
