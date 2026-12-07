import { canonical } from './policy/document.ts'
import type { AgentDoorOptions, Person, Trust } from './types.ts'

export interface SponsorGuard { sql: string; params: (string | number)[] }
export interface OwnerSponsorOptions {
  /** Run the existing signed native owner-status route. It must remain a read. */
  status(request: Request): Promise<Response>
  /** Seed-owned SELECT yielding the current attested owner id and email, including native custody fences. */
  nativeOwner: SponsorGuard
  doorKey: string
  scopes: readonly string[]
  /** Apply this guard in the native person lookup along with current permission and factor checks. */
  person(id: string, guard: SponsorGuard): Promise<Person | null>
}

export function publicRing(trust: Trust): string {
  return canonical(Object.fromEntries(Object.entries(trust.publicKeys).map(([kid, key]) =>
    [kid, [key.kty, key.crv, key.x, key.y]])))
}

const currentPolicy = `state.id=1 AND state.local_paused=0 AND json_extract(state.envelope,'$.paused')=0
  AND json_extract(state.envelope,'$.exp')>unixepoch() AND json_extract(state.envelope,'$.document') IS NOT NULL
  AND json_extract(state.envelope,'$.catalogue')='rer-agent-classes/1'
  AND NOT EXISTS(SELECT 1 FROM agent_door_effect_head WHERE id=1)`
export const freshBusiness = 'NOT EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1)'

export function currentSponsor(options: AgentDoorOptions): SponsorGuard {
  const owner = options.ownerSponsor, trust = options.trust
  if (!owner || !trust || trust.appOrigin !== options.origin) return { sql: 'SELECT NULL WHERE 0', params: [] }
  return {
    sql: `SELECT binding.challenge,binding.native_owner_id FROM agent_door_owner_sponsors binding
      JOIN agent_door_state state ON ${currentPolicy}
      JOIN (${owner.nativeOwner.sql}) native ON native.id=binding.native_owner_id AND native.email=binding.email COLLATE NOCASE
      WHERE binding.ended IS NULL AND binding.issuer=? AND binding.installation=? AND binding.origin=? AND binding.key_ring=?
      AND binding.door_key=? AND json_extract(state.envelope,'$.business')=binding.business
      AND json_extract(state.envelope,'$.iss')=binding.issuer AND json_extract(state.envelope,'$.aud')=binding.origin
      AND json_extract(state.envelope,'$.sub')=binding.installation AND json_extract(state.envelope,'$.seq')=binding.seq
      AND json_extract(state.envelope,'$.revision_signature')=binding.revision_signature AND ${freshBusiness}
      AND NOT EXISTS(SELECT 1 FROM ik_door_revoked_keys r WHERE r.installation_id=binding.door_key
        AND r.kid IN (binding.binding_kid,binding.revision_kid))`,
    params: [...owner.nativeOwner.params, trust.issuer, trust.installationId, trust.appOrigin, publicRing(trust), owner.doorKey],
  }
}

export function ownerSponsorGuard(options: AgentDoorOptions, challenge: string, nativeId: string): SponsorGuard {
  if (!options.ownerSponsor || options.trust?.appOrigin !== options.origin) return { sql: 'SELECT NULL WHERE 0', params: [] }
  const query = currentSponsor(options)
  return { sql: query.sql + ' AND binding.challenge=? AND binding.native_owner_id=?', params: [...query.params, challenge, nativeId] }
}

export async function boundPerson(options: AgentDoorOptions, challenge: string, nativeId: string) {
  if (!options.ownerSponsor) return null
  const guard = ownerSponsorGuard(options, challenge, nativeId)
  if (!await options.db.prepare(guard.sql).bind(...guard.params).first()) return null
  const person = await options.ownerSponsor.person(nativeId, guard)
  return person?.id === nativeId && person.active ? person : null
}

export async function ownerAdmission(options: AgentDoorOptions, business: string, subject: string, email: string) {
  if (!options.ownerSponsor || !options.trust || options.trust.appOrigin !== options.origin) return null
  const query = currentSponsor(options)
  const row = await options.db.prepare(query.sql + ' AND binding.business=? AND binding.owner_id=? AND binding.email=?')
    .bind(...query.params, business, subject, email).first<{ challenge: string; native_owner_id: string }>()
  if (!row) return null
  const person = await options.ownerSponsor.person(row.native_owner_id, ownerSponsorGuard(options, row.challenge, row.native_owner_id))
  return person?.active && person.id === row.native_owner_id ? { person, ownerSponsor: row.challenge } : null
}

export { currentPolicy }
