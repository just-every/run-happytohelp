import {turnAuthors} from '../helpers/agent-door/turn-authors.mjs'
import test from 'node:test'
import {installation} from '../helpers/agent-door/turn-fixture.mjs'
import {upgrade,widgetFile,apiReply,reviewedMail,mergeErasure,importedHistory,portalForm} from '../helpers/agent-door/turn-admission.mjs'
import {retryDelivery,relayRefusals,controls} from '../helpers/agent-door/turn-delivery.mjs'

test('customer turns at native admission, scoped reads, duplicate and erasure',async()=>{
 await upgrade()
 await installation(widgetFile)
 await installation(apiReply)
 await installation(reviewedMail)
 await installation(mergeErasure)
 await installation(importedHistory)
 await installation(portalForm)
})

test('customer turn relay across outage, response loss, restart, refusals, Stop and revocation',async()=>{
 await installation(retryDelivery)
 await installation(relayRefusals)
 await installation(controls)
})

test('public authors survive mailbox verification and reassignment under scoped reads',()=>installation(turnAuthors,name=>name<'373_ticket_contact_origins.sql'))
