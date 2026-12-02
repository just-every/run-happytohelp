import test from 'node:test'
import {intercomReviewJourney} from '../move-in/intercom-review.mjs'
import {intercomExportJourney} from '../move-in/intercom-export.mjs'

test('moves the documented Intercom export, reconciles every row and checks both sides of the inbox', {timeout:480_000}, intercomExportJourney)

test('reviews incomplete and repeated Intercom files through the agent and native routes', {timeout:480_000}, intercomReviewJourney)
