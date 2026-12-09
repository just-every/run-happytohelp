import type {Env} from '../../platform/env'
import {emailConfigured,sendEmail,type EmailInput} from '../integrations/email'
import {ownerRelayMail,relayConfigured,sendRelayMail} from '../integrations/rer-relay-mail'
import {ownerOnlyMail} from '../integrations/rer-mail-contract'

/** MAIL_RECIPIENTS=owner: the installation sends one message, the owner's own sign-in link, and only to the
 * configured owner address (H2H_SETUP_OWNER_EMAIL, else OWNER_EMAIL). Every other mail stays off exactly as
 * with MAIL_PROVIDER=none (emailExplicitlyOff), so customers and teammates receive nothing. The transport is
 * the owner's own provider, or with MAIL_PROVIDER=rer the platform's owner-only relay. */
const transport=(env:Env):Env=>({...env,MAIL_RECIPIENTS:undefined})
const address=/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/

/** The one address an owner-only installation may mail, or null when owner-only sign-in mail is unavailable. */
export function ownerSigninAddress(env:Env){
 if(!ownerOnlyMail(env))return null
 const value=env.H2H_SETUP_OWNER_EMAIL||env.OWNER_EMAIL,owner=typeof value==='string'?value.trim().toLowerCase():''
 return address.test(owner)&&(ownerRelayMail(env)?relayConfigured(env):emailConfigured(transport(env)))?owner:null
}

/** Sends only when the sole recipient is the configured owner, checked before any request leaves. */
export async function sendOwnerSignin(env:Env,input:Pick<EmailInput,'to'|'subject'|'text'|'idempotencyKey'>){
 const owner=ownerSigninAddress(env)
 if(!owner||input.to!==owner)throw new Error('recipient_not_owner')
 if(ownerRelayMail(env))return sendRelayMail(env,{...input,to:owner})
 return sendEmail(transport(env),{to:owner,subject:input.subject,text:input.text,idempotencyKey:input.idempotencyKey})
}

/** A hosted sign-in grant can create a session without mailing a link. Both proof
 * rows therefore require the delivery for the exact token this owner consumed. */
export function ownerMailboxProofStatements(db:D1Database, sessionHash:string, tokenHash:string, owner:string) {
 const verifiedOwner = `FROM h2h_first_owner o
   JOIN oa_operators x ON x.id=o.id
   JOIN sessions s ON s.actor_id=o.id AND s.project_id=o.project_id AND s.role='owner'
   JOIN magic_signins t ON t.user_id=o.id AND t.project_id=o.project_id AND t.email=o.email
   JOIN email_deliveries d ON d.id='magic-signin:'||t.token_hash AND d.recipient=lower(o.email)
   WHERE s.token_hash=? AND t.token_hash=? AND lower(o.email)=?`
 return [
  db.prepare(`INSERT INTO oa_owner_mailboxes(operator_id,project_id,operator_version,email)
    SELECT o.id,o.project_id,o.version,lower(o.email) ${verifiedOwner}
    ON CONFLICT(operator_id) DO UPDATE SET project_id=excluded.project_id,operator_version=excluded.operator_version,email=excluded.email`)
    .bind(sessionHash,tokenHash,owner),
  db.prepare(`INSERT INTO oa_local_mail_authority(operator_id,operator_version)
    SELECT o.id,o.version ${verifiedOwner}
    ON CONFLICT(operator_id) DO UPDATE SET operator_version=excluded.operator_version`)
    .bind(sessionHash,tokenHash,owner),
 ]
}
