import test from 'node:test'
import {intercomExportJourney} from '../move-in/intercom-export.mjs'

test('moves the documented Intercom export, reconciles every row and checks both sides of the inbox', {timeout:480_000}, intercomExportJourney)
