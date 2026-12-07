import { verifyJws } from './credentials.ts'
import { error, json } from './errors.ts'
import { currentPolicy, currentSponsor, freshBusiness, publicRing } from './owner-sponsor.ts'
import { document_sha256, validateDocument } from './policy/document.ts'
import type { Runtime } from './types.ts'

export const OWNER_SPONSOR_BINDING_PATH = '/api/rer/agent-sponsor-binding'

const fields = ['v','iss','aud','sub','business','seq','revision','owner_id','native_owner_id','email','jti','iat','exp']
const id = (value: unknown): value is string => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 512
const integer = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value)

// Both tokens are verified under the paired ring. Match their signing keys as well as their challenges.
function jwsKeyId(token: string): string | null {
  try {
    const bytes = Uint8Array.from(atob(token.split('.')[0]!.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0))
    const { kid } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    return id(kid) ? kid : null
  } catch { return null }
}

async function policyOwner(rt: Runtime, policy: Record<string, unknown>) {
  const trust = rt.options.trust
  if (!trust || policy.iss !== trust.issuer || policy.aud !== trust.appOrigin || policy.sub !== trust.installationId
    || typeof policy.revision_signature !== 'string') return null
  const revision = await verifyJws(policy.revision_signature, 'rer-agent-policy-revision+jwt', trust.publicKeys)
  const kid = jwsKeyId(policy.revision_signature)
  if (!revision || !kid || revision.v !== 1 || revision.iss !== trust.issuer || revision.catalogue !== policy.catalogue
    || revision.business !== policy.business || !id(revision.confirmed_by) || revision.revision !== policy.revision
    || revision.document_sha256 !== await document_sha256(validateDocument(policy.document))) return null
  return { id: revision.confirmed_by, kid }
}

/** Only advertise to a caller that just posted a valid policy. A hint never authorizes a bind. */
export async function advertiseOwnerBinding(rt: Runtime, response: Response) {
  const { ownerSponsor: owner, trust, db } = rt.options
  if (!owner || !trust || trust.appOrigin !== rt.options.origin) return
  const { adopted, door } = await response.clone().json() as { adopted: { seq: number; revision: number | null }; door?: { effects?: unknown } }
  if (adopted.revision === null || door?.effects) return
  const query = currentSponsor(rt.options)
  const state = await db.prepare(`SELECT state.envelope FROM agent_door_state state WHERE ${currentPolicy} AND ${freshBusiness}
    AND json_extract(state.envelope,'$.seq')=? AND json_extract(state.envelope,'$.revision')=?
    AND EXISTS(${owner.nativeOwner.sql}) AND NOT EXISTS(${query.sql})`)
    .bind(adopted.seq, adopted.revision, ...owner.nativeOwner.params, ...query.params).first<{ envelope: string }>()
  if (!state) return
  const authority = await policyOwner(rt, JSON.parse(state.envelope))
  if (authority && !await db.prepare('SELECT 1 FROM ik_door_revoked_keys WHERE installation_id=? AND kid=?')
    .bind(owner.doorKey, authority.kid).first()) response.headers.set('Rer-Agent-Sponsor-Binding', 'v1')
}

export async function bindOwner(rt: Runtime, request: Request): Promise<Response> {
  const { trust, db, ownerSponsor: owner, origin } = rt.options
  if (!trust || !owner) return error('not_found', 404)
  if (request.method !== 'POST') return error('method_not_allowed', 405)
  if (new URL(request.url).origin !== origin || trust.appOrigin !== origin) return error('origin_refused', 403)
  const auth = request.headers.get('authorization')
  const statusToken = auth?.match(/^Bearer ([^\s]+)$/)?.[1]
  if (!statusToken) return error('grant_required', 401)
  const input = await request.json().catch(() => null) as { binding?: unknown } | null
  if (!input || Object.keys(input).join() !== 'binding' || typeof input.binding !== 'string' || input.binding.length > 16384) return error('binding_invalid')
  const claims = await verifyJws(input.binding, 'rer-agent-sponsor-binding+jwt', trust.publicKeys)
  const kid = jwsKeyId(input.binding), now = Math.floor(rt.now() / 1000)
  if (!claims || !kid || jwsKeyId(statusToken) !== kid || Object.keys(claims).length !== fields.length || !fields.every(k => Object.hasOwn(claims, k))
    || claims.v !== 1 || claims.iss !== trust.issuer || claims.aud !== origin || claims.sub !== trust.installationId
    || !id(claims.business) || !id(claims.owner_id) || !id(claims.native_owner_id) || !id(claims.jti) || !id(claims.email)
    || claims.email !== claims.email.toLowerCase() || !integer(claims.seq) || !integer(claims.revision)
    || !integer(claims.iat) || !integer(claims.exp) || claims.iat > now || claims.exp <= now
    || claims.exp <= claims.iat || claims.exp - claims.iat > 300) return error('binding_invalid', 403)

  const status = await owner.status(new Request(new URL('/api/rer/owner-claim-status', origin), {
    method: 'POST', headers: { authorization: auth!, 'content-type': 'application/json' }, body: '{}',
  }))
  if (!status.ok) return error('owner_unverified', status.status)
  const statusClaims = await verifyJws(statusToken, 'rer-import-grant+jwt', trust.publicKeys)
  if (!statusClaims || !integer(statusClaims.exp)) return error('owner_unverified', 403)
  const attested = await status.json() as { v?: number; installationId?: string; appOrigin?: string; email?: string;
    challenge?: string; owner?: { id?: string; role?: string; status?: string } }
  if (attested.v !== 1 || attested.installationId !== trust.installationId || attested.appOrigin !== origin
    || attested.challenge !== claims.jti || attested.email !== claims.email || attested.owner?.id !== claims.native_owner_id
    || attested.owner.role !== 'owner' || attested.owner.status !== 'active') return error('owner_mismatch', 403)

  const stored = await db.prepare(`SELECT envelope FROM agent_door_state state WHERE ${currentPolicy}`).first<{ envelope: string }>()
  if (!stored) return error('policy_unavailable', 409)
  const policy = JSON.parse(stored.envelope)
  if (policy.iss !== trust.issuer || policy.sub !== trust.installationId || policy.aud !== origin || policy.business !== claims.business
    || policy.seq !== claims.seq || policy.revision !== claims.revision || typeof policy.revision_signature !== 'string') return error('policy_mismatch', 409)
  const authority = await policyOwner(rt, policy)
  if (!authority || authority.id !== claims.owner_id) return error('policy_owner_mismatch', 403)
  const revisionKid = authority.kid

  // The grant, status and policy reads convey no authority if custody changes before this insert.
  // A concurrent duplicate consumes no second challenge and cannot retire the successful binding.
  const result = await db.prepare(`INSERT INTO agent_door_owner_sponsors
    (challenge,business,owner_id,native_owner_id,email,issuer,installation,origin,key_ring,door_key,binding_kid,revision_kid,seq,revision,revision_signature)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,? FROM agent_door_state state WHERE ${currentPolicy} AND state.envelope=? AND ?>unixepoch()
    AND ${freshBusiness} AND EXISTS(SELECT 1 FROM (${owner.nativeOwner.sql}) native WHERE native.id=? AND native.email=? COLLATE NOCASE)
    AND NOT EXISTS(SELECT 1 FROM ik_door_revoked_keys WHERE installation_id=? AND kid IN (?,?))
    ON CONFLICT(challenge) DO NOTHING`)
    .bind(claims.jti, claims.business, claims.owner_id, claims.native_owner_id, claims.email, trust.issuer, trust.installationId, origin,
      publicRing(trust), owner.doorKey, kid, revisionKid, claims.seq, claims.revision, policy.revision_signature, stored.envelope,
      Math.min(claims.exp, statusClaims.exp), ...owner.nativeOwner.params, claims.native_owner_id, claims.email, owner.doorKey, kid, revisionKid).run()
  return result.meta.changes ? json({ bound: true, seq: claims.seq, revision: claims.revision }) : error('binding_unavailable', 409)
}
