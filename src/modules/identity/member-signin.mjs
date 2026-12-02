import { createAuthHandler } from '../operator-auth/routes.mjs'
import { AuthError } from '../operator-auth/errors.mjs'
import { hashToken as hashLinkToken, validToken } from '../operator-auth/crypto.mjs'
import { requireOrigin, requirePost } from '../operator-auth/http.mjs'
import { hashToken } from '../../platform/auth.ts'
import { serverSecret } from '../../platform/db.ts'
import { clientAddress } from '../../platform/rate-limits.ts'
import { identity } from '../../site/identity.ts'
import { magicLinkLimit } from './magic-link.ts'
import { sessionCookie } from './session.ts'
import { signInFactor } from './two-factor/sign-in.ts'

const linkLifetime = 15 * 60 * 1000
const sessionLifetime = 24 * 60 * 60 * 1000
const inbox = '/conversations'
const presentation = {
  productName: identity.product,
  signInPath: identity.signInPath,
  accentColor: '#067b76',
  theme: identity.theme,
  mark: identity.mark,
}

const liveGrant = `FROM oa_tokens t
  JOIN oa_operators o ON o.id=t.operator_id AND o.version=t.operator_version
  JOIN h2h_first_owner owner ON owner.project_id=o.project_id AND owner.id<>o.id
  LEFT JOIN users u ON u.id=o.id AND lower(u.email)=lower(o.email)
  LEFT JOIN memberships m ON m.user_id=u.id AND m.project_id=o.project_id AND m.role='operator'
  LEFT JOIN identity_recovery_epochs e ON e.user_id=o.id
  WHERE t.token_hash=? AND t.kind='magic' AND t.consumed_at IS NULL AND t.revoked_at IS NULL
    AND t.created_at<=? AND t.expires_at>? AND t.expires_at<=t.created_at+?
    AND o.role='member' AND o.status='active' AND (
      (o.provisioned=1 AND m.user_id IS NOT NULL AND o.version=coalesce(e.epoch,0)) OR
      (o.provisioned=0 AND e.user_id IS NULL AND NOT EXISTS(
        SELECT 1 FROM users existing WHERE existing.id=o.id OR lower(existing.email)=lower(o.email)
      ))
    )`

const reservedGrant = `FROM oa_tokens t JOIN oa_operators o ON o.id=t.operator_id
  WHERE t.token_hash=? AND t.admission=?`

const invalid = () => new AuthError('invalid_or_expired', 400)

// Base parses and renders the confirmation request. Admission uses only native sessions.
export function handleMemberSignin(context) {
  const { DB: db, SESSION_SECRET: secret, APP_ORIGIN: origin, H2H_LOCAL: local } = context.env
  const config = { origin, local: local === 'true' }
  const findGrant = (digest, now) => db.prepare(`SELECT o.id,o.project_id,t.expires_at ${liveGrant}`)
    .bind(digest, now, now, linkLifetime).first()
  const digestFor = token => {
    if (typeof secret !== 'string' || secret.trim().length === 0) throw new AuthError('auth_unavailable', 503)
    return hashLinkToken(secret, 'link', token)
  }

  return createAuthHandler({
    presentation,
    async previewLink(request, token) {
      requireOrigin(request, config)
      if (!validToken(token)) return null
      const digest = await digestFor(token)
      const now = Date.now()
      const grant = await findGrant(digest, now)
      return grant ? { kind: 'magic', expiresInMinutes: Math.ceil((grant.expires_at - now) / 60000) } : null
    },
    async confirmLink(request, { token }) {
      requirePost(request, config)
      if (!validToken(token)) throw invalid()
      const digest = await digestFor(token)
      try {
        await magicLinkLimit(db, `consume:${clientAddress(context.req)}`, 60)
      } catch (error) {
        if (error.status === 429) throw new AuthError('rate_limited', 429)
        throw error
      }
      const grant = await findGrant(digest, Date.now())
      if (!grant) throw invalid()

      const factor = await signInFactor(db, grant.id, grant.project_id, 'operator')
      const session = serverSecret()
      const sessionHash = await hashToken(session)
      const now = Date.now()
      // D1 executes the batch atomically. Only its winning request provisions
      // the member and starts a session. Provisioning may change the native epoch.
      const [consumption] = await db.batch([
        db.prepare(`UPDATE oa_tokens SET consumed_at=?,admission=? WHERE id=(
          SELECT t.id ${liveGrant} AND o.id=? AND o.project_id=?
        ) RETURNING id`).bind(now, sessionHash, digest, now, now, linkLifetime, grant.id, grant.project_id),
        db.prepare(`INSERT INTO users(id,email,name,created_at)
          SELECT o.id,o.email,o.display_name,? ${reservedGrant} AND o.provisioned=0`)
          .bind(now, digest, sessionHash),
        db.prepare(`INSERT INTO memberships(project_id,user_id,role)
          SELECT o.project_id,o.id,'operator' ${reservedGrant} AND o.provisioned=0`)
          .bind(digest, sessionHash),
        db.prepare(`UPDATE oa_operators SET provisioned=1 WHERE provisioned=0 AND id=(
          SELECT t.operator_id ${reservedGrant}
        )`).bind(digest, sessionHash),
        db.prepare(`INSERT INTO sessions(token_hash,actor_id,project_id,role,expires_at)
          SELECT t.admission,m.user_id,m.project_id,m.role,?
          FROM oa_tokens t JOIN oa_operators o ON o.id=t.operator_id AND o.provisioned=1
          JOIN users u ON u.id=o.id AND lower(u.email)=lower(o.email)
          JOIN memberships m ON m.user_id=u.id AND m.project_id=o.project_id AND m.role='operator'
          WHERE t.token_hash=? AND t.admission=?`).bind(now + sessionLifetime, digest, sessionHash),
        // A reserved grant without a session fails the audit's required project
        // column and rolls back the entire batch.
        db.prepare(`INSERT INTO audit_events(id,project_id,at,category,action,outcome,actor_type,actor_id,source,target_type,target_id,detail_json)
          SELECT ?,s.project_id,?,'auth','sign_in.member_link_accepted','succeeded','user',s.actor_id,'dashboard','member',s.actor_id,'{}'
          FROM oa_tokens t LEFT JOIN sessions s ON s.token_hash=t.admission AND s.actor_id=t.operator_id
          WHERE t.token_hash=? AND t.admission=?`).bind(crypto.randomUUID(), now, digest, sessionHash),
        db.prepare('UPDATE oa_tokens SET admission=NULL WHERE token_hash=? AND admission=?').bind(digest, sessionHash),
      ])
      if (consumption.results.length !== 1) throw invalid()
      return {
        cookie: sessionCookie(session, request.url),
        returnTo: factor ? `/two-factor?returnTo=${encodeURIComponent(inbox)}` : inbox,
      }
    },
  })(context.req.raw)
}
