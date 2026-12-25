import assert from 'node:assert/strict'
import {randomUUID, webcrypto} from 'node:crypto'

import {accessToken, policyEnvelope, seconds, signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

export async function pairedDraftPolicy(email){
  const origin='https://app.example', issuer='https://business.example.test', installationId=randomUUID(), kid=randomUUID()
  const keys=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
  const publicKeys={[kid]:await webcrypto.subtle.exportKey('jwk',keys.publicKey)}
  const signer={privateKey:keys.privateKey,issuer,kid,installationId}
  const context={origin,signer,business:'synthetic-support',seq:0,revision:0,
    person:{sub:randomUUID(),email},agentId:randomUUID(),consent:randomUUID(),surface:{tools:[],specialist:'support agent'}}
  return {
    reader:scope=>accessToken(context,{scope}),
    bindings:{APP_ORIGIN:origin,RER_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_ISSUER:issuer,
      RER_OWNER_CLAIM_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(publicKeys),
      RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installationId,email,keys:publicKeys})},
    async bind(app){
      const iat=seconds(),settings=await signJws(keys.privateKey,kid,'rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installationId,
        business:context.business,email,owner_id:context.person.sub,jti:randomUUID(),iat,exp:iat+300,rev:1,values:{},logo:null,team:null})
      await app.ok('/api/rer/business-settings',{body:{settings}})
    },
    async adopt(app,document){
      const {policy,payload}=await policyEnvelope(context,document)
      await app.ok('/api/rer/agent-policy',{body:{policy}})
      context.seq=payload.seq
      context.revision=payload.revision
    }
  }
}

export async function seedMigratedRequest(app, project, question) {
  const contact = randomUUID(), ticket = randomUUID(), message = randomUUID()
  const requesterName = 'Synthetic Earlier Requester', subject = 'Synthetic Earlier Login Request'
  const sourceContact = '9876543210012', sourceTicket = '9876543210013', sourceMessage = '9876543210014'
  const created = Date.now() - 600_000
  // Represent retained Zendesk history directly so the import door stays off.
  await app.db.batch([
    app.db.prepare('INSERT INTO contacts(id,project_id,name,external_id,created_at) VALUES(?,?,?,?,?)')
      .bind(contact, project, requesterName, `import:zendesk:${sourceContact}`, created),
    app.db.prepare(`INSERT INTO conversations(id,project_id,contact_id,requester_id,status_id,status_category,subject,revision,last_message_id,created_at,updated_at)
      VALUES(?,?,?,?,'open','open',?,1,?,?,?)`).bind(ticket, project, contact, contact, subject, message, created, created),
    app.db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
      VALUES(?,?,?,?,?,'contact',?,1,?)`).bind(message, project, ticket, `import:${sourceMessage}`, contact, question, created),
    app.db.prepare(`INSERT INTO move_in_conversations(conversation_id,project_id,vendor,source_id,subject,source_state,source_channel)
      VALUES(?,?,'zendesk',?,?,'open','email')`).bind(ticket, project, sourceTicket, subject),
    app.db.prepare(`INSERT INTO move_in_origins(project_id,target_kind,target_id,vendor,source_id,source_json,revision)
      VALUES(?,'conversation',?,'zendesk',?,?,?)`)
      .bind(project, ticket, sourceTicket, JSON.stringify({vendor:'zendesk', kind:'ticket', id:sourceTicket}), randomUUID()),
    app.db.prepare(`INSERT INTO move_in_message_sources(message_id,project_id,author_json,source_id,source_time,time_provenance)
      VALUES(?,?,?,?,?,'source')`).bind(message, project, JSON.stringify({id:sourceContact, name:requesterName, role:'contact'}), sourceMessage, JSON.stringify(new Date(created)))
  ])
  return {ticket, protectedFields:{contact, ticket, message, requesterName, subject, sourceContact, sourceTicket, sourceMessage}}
}

export async function confirmNoDelivery(app, exercise) {
  const tables = ['messages', 'conversation_outbox', 'email_deliveries', 'integration_deliveries', 'rer_mailbox_outbox', 'local_jobs', 'ik_jobs']
  const counts = () => app.first(`SELECT ${tables.map(table => `(SELECT count(*) FROM ${table}) AS ${table}`).join(', ')}`)
  const [before, transcript] = await Promise.all([counts(), app.sql('SELECT * FROM messages ORDER BY id')])
  await app.takeJobs() // The synthetic visitors' original messages enqueue their own chat recovery.
  await exercise()
  // The only job a Pause and Resume on the way may leave: the assistant looks for customers who still wait. Nobody does,
  // so running it writes, sends and asks nothing, as the checks below hold.
  const project = await app.first('SELECT project_id FROM h2h_business_project'), queued = await app.takeJobs()
  assert.deepEqual(queued.filter(job => job.type !== 'ai.takeup' || job.projectId !== project.project_id), [], 'draft preparation enqueued no jobs')
  if (queued.length) assert.deepEqual((await app.runJobs(queued)).retried, [], 'and it ends')
  assert.deepEqual(await app.takeJobs(), [], 'and taking up enqueued none')
  assert.deepEqual(await counts(), before, 'draft preparation changed no message, delivery, outbox or job counts')
  assert.deepEqual(await app.sql('SELECT * FROM messages ORDER BY id'), transcript, 'the visitor transcript remained intact')
  assert.equal(app.requests.length, 0, 'no outbound provider request was made')
}
