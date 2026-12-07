import { businessRunning } from './business-state.ts'
import type { EffectGuard } from './effect-types.ts'
import { CATALOGUE, CATALOGUE_V2 } from './policy/catalogue.ts'
import type { EffectGrant, PolicyState, Principal, Runtime } from './types.ts'

/** Recheck custody of the native installer row, including for a principal restored from saved work. */
export async function installerContinuity(rt: Runtime, state: PolicyState, principal: Principal):
  Promise<{grant: EffectGrant; guard: EffectGuard} | null> {
  const { trust, people, db, origin } = rt.options
  const adoption = state.effectAdoption, previous = adoption?.predecessor, handle = principal.installerGrantId
  if (!handle || principal.source !== 'local' || principal.consent !== undefined || !trust || origin !== trust.appOrigin || !previous || previous.document.catalogue !== CATALOGUE ||
      !adoption?.surfaces.length || state.document?.catalogue !== CATALOGUE_V2 || !state.business ||
      state.paused || state.localPaused || !state.expires || state.expires <= rt.now() ||
      previous.revoked?.agents.includes(principal.agent.id) || state.revoked.agents.includes(principal.agent.id)) return null

  const wrapped = handle.startsWith('native:')
  const id = wrapped ? handle.slice('native:'.length) : handle
  const wrapper = wrapped ? await rt.options.nativeInstaller?.(principal,id) : null
  if (wrapped && (!wrapper?.installer || !wrapper.agentId || !Array.isArray(wrapper.scopes) || !wrapper.scopes.length ||
      !wrapper.guard?.sql?.trim() || !Array.isArray(wrapper.guard.values))) return null
  if (!wrapped && principal.clientId !== `installer-grant:${id}`) return null
  const installer = wrapper?.installer ?? rt.options.installer
  const agent = wrapper?.agentId ?? principal.agent.id, scopes = wrapper?.scopes ?? principal.scopes
  if (!installer?.keys || previous.revoked?.agents.includes(agent) || state.revoked.agents.includes(agent)) return null
  const row = await db.prepare(`SELECT id,job,kid,scopes,expires_at FROM agent_door_installer_grants
    WHERE id=? AND agent=? AND sponsor=? AND revoked_at IS NULL AND expires_at>?`)
    .bind(id, agent, principal.person.id, rt.now())
    .first<{id:string; job:string; kid:string; scopes:string; expires_at:number}>()
  if (!row || !Object.hasOwn(installer.keys,row.kid)) return null
  const job = installer.jobs.find(candidate => candidate.id === row.job)
  const granted: string[] = JSON.parse(row.scopes)
  if (!job || scopes.some(scope => !granted.includes(scope) || !job.scopes.includes(scope))) return null

  const [sponsor, native, running, authority] = await Promise.all([
    installer.sponsor(), people.person(principal.person.id), businessRunning(people),
    rt.options.effectAuthority?.(state.business,trust.installationId),
  ])
  if (!running || !sponsor?.active || !native?.active || native.id !== principal.person.id || sponsor.id !== native.id ||
      !authority?.owner || authority.owner !== adoption.owner || !authority.guard?.sql?.trim() || !Array.isArray(authority.guard.values)) return null
  const member = await people.businessMember?.(native)
  const mapped = member?.id && await people.sponsor({sub:member.id})
  if (!member || !mapped || !mapped.active || mapped.id !== native.id || mapped.email.trim().toLowerCase() !== native.email.trim().toLowerCase()) return null
  const grant: EffectGrant = {subject:member.id,email:native.email.trim().toLowerCase(),issuer:trust.issuer,audience:origin+'/mcp',
    business:state.business,installation:trust.installationId,expires:row.expires_at/1000,seq:previous.seq,
    revision:previous.revision,policyDigest:previous.document_sha256,catalogue:CATALOGUE}

  // Issuance also uses this predicate. An installer seat can rotate only while its exact row and both authorities are live.
  const guard: EffectGuard = {sql:`(${authority.guard.sql}) ${wrapper ? 'AND ('+wrapper.guard.sql+')' : ''} AND EXISTS (
    SELECT 1 FROM agent_door_installer_grants g
    LEFT JOIN agent_door_agents a ON a.id=g.agent
    JOIN agent_door_state s ON s.id=1
    JOIN agent_door_effect_head h ON h.id=s.id AND h.business=? AND h.installation=? AND h.seq=? AND h.revision=? AND h.iat=?
      AND h.seq=json_extract(s.envelope,'$.seq') AND h.revision=json_extract(s.envelope,'$.revision') AND h.iat=json_extract(s.envelope,'$.iat')
    WHERE g.id=? AND g.agent=? AND g.sponsor=? AND g.kid=? AND g.job=? AND g.scopes=? AND g.revoked_at IS NULL
      AND g.expires_at=? AND g.expires_at>CAST(strftime('%s','now') AS INTEGER)*1000+CAST(substr(strftime('%f','now'),4,3) AS INTEGER)
      AND (a.id IS NULL OR (a.revoked=0 AND a.sponsor=g.sponsor))
      AND s.local_paused=0 AND json_extract(s.envelope,'$.paused')=0 AND json_extract(s.envelope,'$.exp')>unixepoch()
      AND json_extract(s.envelope,'$.catalogue')=? AND json_array_length(s.envelope,'$.effect_adoption.surfaces')>0
      AND json_extract(s.envelope,'$.effect_adoption.document_sha256')=? AND json_extract(s.envelope,'$.effect_adoption.owner')=?
      AND json_extract(s.envelope,'$.effect_adoption.predecessor.document_sha256')=?
      AND json_extract(s.envelope,'$.effect_adoption.predecessor.seq')=? AND json_extract(s.envelope,'$.effect_adoption.predecessor.revision')=?
      AND NOT EXISTS(SELECT 1 FROM json_each(s.envelope,'$.revoked.agents') WHERE value IN (g.agent,?))
      AND NOT EXISTS(SELECT 1 FROM json_each(s.envelope,'$.effect_adoption.predecessor.revoked.agents') WHERE value IN (g.agent,?)))`,
    values:[...authority.guard.values,...(wrapper?.guard.values ?? []),state.business,trust.installationId,state.seq,state.revision,state.iat,
      id,agent,native.id,row.kid,row.job,row.scopes,row.expires_at,
      CATALOGUE_V2,adoption.document_sha256,adoption.owner,previous.document_sha256,previous.seq,previous.revision,principal.agent.id,principal.agent.id]}
  return await db.prepare('SELECT 1 WHERE '+guard.sql).bind(...guard.values).first() ? {grant,guard} : null
}
