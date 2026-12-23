import test from 'node:test'
import {automaticJourney,managedAutomaticJourney,effectNoticeJourney,noticeAuthorityJourney} from '../helpers/notify/automatic.mjs'
import {aiRepliesJourney} from '../helpers/agent-door/ai-replies.mjs'
import {quietStartJourney} from '../helpers/notify/quiet-start.mjs'

test('sponsored notice controls preserve routing, ticket work and edits across restore',automaticJourney)
test('managed notice controls preserve signed inbound, threaded replies and future choices',managedAutomaticJourney)
test('effect policy retains disabled choices and classifies notice controls',effectNoticeJourney)
test('sponsorship requires a live manager, respects approval and ends with withdrawal, and an agent quiets AI replies freely but lets AI write to customers only as policy allows',async()=>{
 await noticeAuthorityJourney()
 await aiRepliesJourney()
})
test('a new installation under a rule to ask first writes to no customer by itself until its owner turns a message on, and otherwise starts as before',quietStartJourney)

import {managerJourney} from '../helpers/notify/manager.mjs'
import {workflowJourney} from '../helpers/notify/workflow.mjs'
import {surveyJourney} from '../helpers/notify/survey.mjs'
import {agentAnswersJourney} from '../helpers/notify/agent-answers.mjs'
test('a manager controls independent notice families across approved and autonomous solves, timers and partial failure',managerJourney)
test('a held customer action advances past pending work while routing and staff mail continue, once for a message an agent leaves unanswered',async t=>{await workflowJourney(t);await agentAnswersJourney(t)})
test('survey email holds survive delayed discovery and allow a new eligible cycle',surveyJourney)
