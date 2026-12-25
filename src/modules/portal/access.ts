import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {serverSecret} from '../../platform/db'
import {sendEmail,emailConfigured,emailOffMessage} from '../integrations/email'
import {mayHaveLeft} from '../integrations/notification-delivery'
import {linkOrigin} from '../identity/magic-link'
import {knowledgeRateLimit} from '../knowledge/feedback'
import {activeSourceProjectSql} from '../knowledge/public-sources'
import {auditStatement} from '../audit/record'
import {reservePublicMail} from '../integrations/public-mail-allowance'
import {clientAddress} from '../../platform/rate-limits'
import {livePortalContact,portalCookie,resolvePortalActor} from './identity'
import {emailKey} from '../move-in/contact-keys'
import {mailboxProofSql} from '../identity/mailbox'
import {reconcileMailboxStatements} from './mailbox'
import {portalSameOrigin,portalReturnPath,portalBody,isPortalForm} from './security'

export const portalAccess=new Hono<AppEnv>()
// A typed widget address and imported address alone are never identity proof.
// Only a live, single-use portal mailbox challenge reaches this match. The
// reviewed source digest must still match the native contact's address index.
// This match is private to portal redemption and grants no widget identity.
const provenContact=`((lower(trim(ct.email))=t.email AND ${mailboxProofSql('ct')}) OR ct.id IN(
 SELECT k.contact_id FROM move_in_contact_keys k JOIN move_in_origins o ON o.project_id=k.project_id AND o.target_kind='contact' AND o.target_id=k.contact_id
 WHERE k.project_id=t.project_id AND t.email=? AND k.email_digest=? AND o.vendor='zendesk'
 AND k.email_digest=json_extract(o.source_json,'$.confirmedMailbox')))`
portalAccess.post('/:projectId/access/request',async c=>{
 portalSameOrigin(c.req.raw)
 const projectId=c.req.param('projectId'),body=await portalBody(c),email=typeof body.email==='string'?body.email.trim().toLowerCase():''
 if(email.length>320||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new HTTPException(400,{message:'Enter a valid email address'})
 const origin=linkOrigin(c.env)
 if(!origin||!emailConfigured(c.env))throw new HTTPException(503,{message:emailOffMessage})
 await knowledgeRateLimit(c.env,`portal-ip:${projectId}:${c.req.header('CF-Connecting-IP')||'unknown'}`,30)
 await knowledgeRateLimit(c.env,`portal-email:${projectId}:${email}`,5)
 await reservePublicMail(c.env,clientAddress(c.req),email,projectId)
 const aliases=(await c.env.DB.prepare('SELECT slug FROM public_project_aliases WHERE project_id=?').bind(projectId).all<{slug:string}>()).results.map(row=>row.slug)
 const token=serverSecret(),hash=await hashToken(token),now=Date.now(),returnPath=portalReturnPath(body.returnTo,projectId,aliases)
 await c.env.DB.batch([c.env.DB.prepare('DELETE FROM portal_links WHERE expires_at<?').bind(now),c.env.DB.prepare('DELETE FROM portal_session_proofs WHERE expires_at<?').bind(now)])
 const result=await c.env.DB.prepare(`INSERT INTO portal_links(token_hash,project_id,email,return_path,expires_at) SELECT ?,id,?,?,? FROM projects WHERE id=? AND ${activeSourceProjectSql('projects.id')}`).bind(hash,email,returnPath,now+900000,projectId).run()
 if(result.meta.changes){
  const url=new URL(`/api/portal/${encodeURIComponent(projectId)}/access/verify`,origin);url.searchParams.set('token',token)
  try{await sendEmail(c.env,{projectId,to:email,subject:'Sign in to your support requests',text:`Open this link within 15 minutes to view your support requests: ${url.href}\nIf you did not request this, ignore this email.`,idempotencyKey:`portal-access:${hash}`})}catch(error){if(!await mayHaveLeft(c.env,`portal-access:${hash}`)){await c.env.DB.prepare('DELETE FROM portal_links WHERE token_hash=?').bind(hash).run();throw error}}
  await auditStatement(c.env.DB,{projectId,category:'auth',action:'portal.access.requested',actor:{type:'system'},source:'api',detail:{method:'email_link'}}).run()
 }
 return isPortalForm(c)?c.redirect(`/portal/${encodeURIComponent(projectId)}?sent=1`,303):c.json({accepted:true},202)
})
portalAccess.get('/:projectId/access/verify',async c=>{
 const projectId=c.req.param('projectId'),token=c.req.query('token')||''
 if(!/^[a-f0-9]{64}$/.test(token))throw new HTTPException(400,{message:'Invalid or expired sign-in link'})
 const hash=await hashToken(token),session=serverSecret(),sessionHash=await hashToken(session),now=Date.now(),newContact=crypto.randomUUID()
 const eligibleLink=`t.token_hash=? AND t.project_id=? AND t.consumed_at IS NULL AND t.expires_at>? AND ${activeSourceProjectSql('t.project_id')}`
 // The return path's aliases are read first: the link is spent by this request's last D1 statement, so a refusal
 // of any statement leaves it unspent for the dispatch again (platform/d1-overload.ts).
 const aliases=(await c.env.DB.prepare('SELECT slug FROM public_project_aliases WHERE project_id=?').bind(projectId).all<{slug:string}>()).results.map(row=>row.slug)
 // All steps, and the audit row, run in one D1 transaction. Consumption follows the guarded session
 // insert, so concurrent clicks cannot mint a second session or revive history.
 // SQLite lower() only folds ASCII. Match a reviewed import with the same
 // workspace-bound digest used by the importer's live address index. Bind the
 // exact challenge address again inside the transaction.
 const challenge=await c.env.DB.prepare('SELECT email FROM portal_links WHERE project_id=? AND token_hash=?').bind(projectId,hash).first<{email:string}>()
 const confirmed=[challenge?.email??null,challenge?emailKey(projectId,challenge.email):null]
 const results=await c.env.DB.batch<any>([
  // The verified mailbox binding survives operator edits to contact text.
  // Only a missing contact retires it; blocked/erased contacts remain refused.
  c.env.DB.prepare(`DELETE FROM portal_identities WHERE EXISTS(SELECT 1 FROM portal_links t WHERE ${eligibleLink} AND t.project_id=portal_identities.project_id AND t.email=portal_identities.email) AND NOT EXISTS(SELECT 1 FROM contacts ct WHERE ct.id=portal_identities.contact_id AND ct.project_id=portal_identities.project_id)`).bind(hash,projectId,now),
  c.env.DB.prepare(`INSERT INTO contacts(id,project_id,email,external_id,is_verified,metadata_json,created_at) SELECT ?,t.project_id,t.email,?,1,'{"email_link_verified":1}',? FROM portal_links t WHERE ${eligibleLink} AND NOT EXISTS(SELECT 1 FROM portal_identities i WHERE i.project_id=t.project_id AND i.email=t.email) AND NOT EXISTS(SELECT 1 FROM contacts ct WHERE ct.project_id=t.project_id AND ${provenContact})`).bind(newContact,'portal:'+newContact,now,hash,projectId,now,...confirmed),
  c.env.DB.prepare(`INSERT OR IGNORE INTO portal_identities(project_id,email,contact_id,verified_at) SELECT t.project_id,t.email,COALESCE((SELECT ct.id FROM contacts ct WHERE ct.project_id=t.project_id AND ${provenContact} ORDER BY ct.created_at,ct.id LIMIT 1),(SELECT ct.id FROM contacts ct WHERE ct.id=? AND ct.project_id=t.project_id)),? FROM portal_links t WHERE ${eligibleLink} AND (EXISTS(SELECT 1 FROM contacts ct WHERE ct.id=? AND ct.project_id=t.project_id) OR EXISTS(SELECT 1 FROM contacts ct WHERE ct.project_id=t.project_id AND ${provenContact}))`).bind(...confirmed,newContact,now,hash,projectId,now,newContact,...confirmed),
  ...reconcileMailboxStatements(c.env,projectId,hash,now),
  c.env.DB.prepare(`INSERT INTO sessions(token_hash,actor_id,project_id,role,contact_id,expires_at) SELECT ?,i.contact_id,i.project_id,'contact',i.contact_id,? FROM portal_links t JOIN portal_identities i ON i.project_id=t.project_id AND i.email=t.email JOIN contacts ct ON ct.id=i.contact_id AND ct.project_id=i.project_id WHERE ${eligibleLink} AND ${livePortalContact()}`).bind(sessionHash,now+86400000,hash,projectId,now),
  c.env.DB.prepare(`INSERT INTO portal_session_proofs SELECT s.token_hash,s.project_id,s.contact_id,i.email,s.expires_at FROM sessions s JOIN portal_identities i ON i.project_id=s.project_id AND i.contact_id=s.contact_id WHERE s.token_hash=?`).bind(sessionHash),
  c.env.DB.prepare('UPDATE portal_links SET consumed_at=? WHERE token_hash=? AND consumed_at IS NULL AND EXISTS(SELECT 1 FROM portal_session_proofs WHERE token_hash=?) RETURNING return_path').bind(now,hash,sessionHash),
  auditStatement(c.env.DB,{projectId,category:'auth',action:'portal.access.verified',actor:{type:'system'},source:'api',detail:{method:'email_link'}},now,{sql:'EXISTS(SELECT 1 FROM portal_session_proofs WHERE token_hash=?)',params:[sessionHash]}),
 ])
 const link=results[results.length-2].results[0]
 if(!link)throw new HTTPException(400,{message:'Invalid or expired sign-in link'})
 c.header('Set-Cookie',portalCookie(session,c.req.url))
 return c.redirect(portalReturnPath(link.return_path,projectId,aliases),303)
})
portalAccess.post('/:projectId/access/logout',async c=>{
 portalSameOrigin(c.req.raw)
 const projectId=c.req.param('projectId'),identity=await resolvePortalActor(c.env,projectId,c.req.raw)
 if(identity)await c.env.DB.batch([c.env.DB.prepare('UPDATE sessions SET revoked_at=? WHERE token_hash=? AND project_id=?').bind(Date.now(),identity.sessionHash,projectId),c.env.DB.prepare('DELETE FROM portal_session_proofs WHERE token_hash=? AND project_id=?').bind(identity.sessionHash,projectId),auditStatement(c.env.DB,{projectId,category:'auth',action:'portal.access.signed_out',actor:{type:'system'},source:'api'})])
 c.header('Set-Cookie',portalCookie('',c.req.url,0))
 return isPortalForm(c)?c.redirect(`/portal/${encodeURIComponent(projectId)}`,303):c.json({signedOut:true})
})
