import {activationJourney} from '../helpers/first-run/activation.mjs'
import {firstRunOutcomes} from '../helpers/first-run/outcomes.mjs'
import test from 'node:test'
import {provisioningJourney} from '../helpers/first-run/provisioning.mjs'

test('a first owner provisions useful support, observes actual Setup receipts, installs a provider and answers within the daily allowance while local and uncertain mail stay honest',async()=>{await provisioningJourney();await firstRunOutcomes();await activationJourney()})

import {siteReadJourney} from '../helpers/first-run/site-read.mjs'
test('a new owner imports their website as private searchable knowledge once, keeps their own edits and deletes the source without later jobs bringing it back',siteReadJourney)
import {companyContentJourney,companyContactHostJourney} from '../helpers/first-run/company.mjs'
test('first content opens the installation help center and preserves the owner’s edits across setups',companyContentJourney)
import '../helpers/first-run/company-offers.mjs'
test('the contact shortcut on a published help host selects the same workspace as its help center',companyContactHostJourney)

import {companyInstall,hostedProfile,hostedProfileOwnerConflict,hostedProfileLoopback} from '../helpers/first-run/company-install.mjs'
import {ownerClaimStatusJourney} from '../helpers/first-run/owner-claim-status.mjs'
test('installation answers prepare customer chat and a signed Business agent can work before the native owner signs in',companyInstall)
test('a signed Business grant reads the current native owner and import switch without a session',ownerClaimStatusJourney)
test('a hosted declaration carries saved company answers only for the same owner',hostedProfile)
test('a hosted declaration uses the actual owner binding to scope saved company answers',hostedProfileOwnerConflict)
test('a hosted declaration does not inherit a local widget address',hostedProfileLoopback)
