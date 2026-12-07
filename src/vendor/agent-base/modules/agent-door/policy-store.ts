import { retiredMarker, retire } from './retired-refs.ts'
import { verifyJws } from './credentials.ts'
import { offers } from './capabilities.mjs'
import { SCHEMA, type PolicyDocument, answered, canonical, completeness, document_sha256, validateDocument, DocumentInvalid } from './policy/document.ts'
import { CATALOGUE, CATALOGUE_V2, classIds, isCatalogue } from './policy/catalogue.ts'
import { storeEffectDelivery, holdDowngrade } from './policy/effect-delivery.ts'
import { error, json } from './errors.ts'
import type { PolicyState, Runtime } from './types.ts'

// Local credentials already carry the sponsor and scopes. A paired Business
// supplies its signed policy, including an explicit removal or pause.
const localDefault: PolicyDocument = {
  schema: SCHEMA, catalogue: CATALOGUE, rules: [
    { id: 'provider-step', class: 'gated', do: 'approval', approver: ['role:owner'], wait: 'P1D' },
    { id: 'payment', class: 'money', do: 'approval', approver: ['role:owner'], wait: 'P1D' },
    { id: 'approved-tools', class: '*', do: 'autonomous' },
  ], spend: { none: true },
}

export async function policyState(rt: Runtime): Promise<PolicyState> {
  const row = await rt.options.db.prepare(`SELECT s.*,h.business AS head_business,h.installation AS head_installation,
    h.seq AS head_seq,h.revision AS head_revision,h.iat AS head_iat,h.authority AS head_authority
    FROM (SELECT 1 AS id) singleton LEFT JOIN agent_door_state s USING(id) LEFT JOIN agent_door_effect_head h USING(id)`)
    .first<{ envelope: string | null; local_document: string | null; local_revision: number; local_paused: number;
      head_business:string|null; head_installation:string|null; head_seq:number|null; head_revision:number|null; head_iat:number|null; head_authority:string|null }>()
  const envelope = row?.envelope ? JSON.parse(row.envelope) : null
  if (row?.head_authority || envelope?.catalogue === CATALOGUE_V2) {
    const head = row?.head_authority ? JSON.parse(row.head_authority) : null
    const current = head && rt.options.trust && row!.head_installation === rt.options.trust.installationId &&
      envelope?.iss === rt.options.trust.issuer && envelope?.aud === rt.options.trust.appOrigin &&
      envelope?.sub === row!.head_installation && envelope?.business === row!.head_business &&
      envelope?.catalogue === CATALOGUE_V2 && envelope?.document?.catalogue === CATALOGUE_V2 && envelope?.seq === row!.head_seq && envelope?.revision === row!.head_revision &&
      envelope?.iat === row!.head_iat && envelope?.effect_adoption?.document_sha256 === head.document_sha256 &&
      typeof envelope.effect_adoption.owner === 'string' && Array.isArray(envelope.effect_adoption.surfaces)
    const effectAdoption = current ? envelope.effect_adoption : {owner:'',document_sha256:head?.document_sha256 ?? '',surfaces:[]}
    return { effectAdoption, document: current && effectAdoption.surfaces.length ? envelope.document ?? null : null,
      paused: !current || envelope.paused, localPaused: !!row?.local_paused, business: row?.head_business ?? null,
      seq: row?.head_seq ?? null, revision: row?.head_revision ?? null, expires: current ? envelope.exp * 1000 : null,
      iat: row?.head_iat ?? null, revoked: current && envelope.revoked || {agents:[],consents:[]} }
  }
  return { revoked: rt.options.trust ? envelope?.revoked ?? { agents: [], consents: [] } : { agents: [], consents: [] }, business: rt.options.trust ? envelope?.business ?? null : null, seq: rt.options.trust ? envelope?.seq ?? null : null,
    revision: rt.options.trust ? envelope?.revision ?? null :
      rt.options.requireLocalPolicy && !row?.local_document ? null : row?.local_revision ?? 0,
    paused: !!rt.options.trust && !!envelope?.paused, localPaused: !!row?.local_paused,
    document: rt.options.trust ? envelope?.document ?? null : row?.local_document ? JSON.parse(row.local_document) : rt.options.requireLocalPolicy ? null : structuredClone(localDefault),
    expires: rt.options.trust ? envelope?.exp * 1000 || null : null, iat: envelope?.iat ?? null }
}
export const declaredClasses = (rt: Runtime) => classIds.filter(cls => rt.tools.some(tool => tool.classes.includes(cls)) || offers(rt.options.capabilities, 'resources') && rt.options.resources?.some(resource => resource.classes.includes(cls)))
export const unanswered = (rt: Runtime, state: PolicyState) => declaredClasses(rt).filter(cls => !answered(state.document, cls))
export const setupUrl = (rt: Runtime, state: PolicyState) => rt.options.trust && state.business
  ? `${rt.options.trust.issuer}/business/${encodeURIComponent(state.business)}/settings/policy` : `${rt.options.origin}/agents`
export function policyRefusal(rt: Runtime, state: PolicyState, classes = declaredClasses(rt)) {
  if (state.paused || state.localPaused) return { code: 'agents_paused', fields: {} }
  if (rt.options.trust && state.expires !== null && state.expires <= rt.now()) return { code: 'policy_unavailable', fields: {} }
  const missing = classes.filter(cls => !answered(state.document, cls))
  if (!state.document || missing.length) return { code: 'policy_unset', fields: { unanswered: missing, setup_url: setupUrl(rt, state) } }
  return null
}
export function publicState(rt: Runtime, state: PolicyState) {
  const missing = unanswered(rt, state)
  return { paired: !!rt.options.trust, paused: { business: state.paused, local: state.localPaused }, policy: {
    spend_caps: state.document?.spend && 'caps' in state.document.spend ? 'not_enforced' : state.document?.spend && 'none' in state.document.spend ? 'none' : null,
    source: rt.options.trust || state.effectAdoption ? 'business' : 'local', business: state.business, seq: state.seq, revision: state.revision,
    expires_at: state.expires === null ? null : new Date(state.expires).toISOString(), complete: !state.effectAdoption && !!state.document && !missing.length, unanswered: missing,
    ...(state.effectAdoption ? {effects: {surfaces: state.effectAdoption.surfaces}} : {}),
  } }
}
export async function adoptPolicy(rt: Runtime, request: Request): Promise<Response> {
  const { trust, db } = rt.options
  if (!trust) return error('not_found', 404)
  if (request.method !== 'POST') return error('method_not_allowed', 405)
  let body: unknown
  try { body = await request.json() } catch { return error('policy_invalid') }
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).join() !== 'policy' || typeof (body as { policy?: unknown }).policy !== 'string') return error('policy_invalid')
  const value = await verifyJws((body as { policy: string }).policy, 'rer-agent-policy+jwt', trust.publicKeys)
  const keys = ['v', 'iss', 'aud', 'sub', 'business', 'seq', 'revision', 'paused', 'catalogue', 'document', 'revision_signature', 'iat', 'exp']
  if (!value || Object.keys(value).some(key => !keys.includes(key) && key !== 'revoked' && !(key === 'receiver_authority' && value.catalogue === CATALOGUE_V2)) || keys.some(key => !(key in value)) || value.v !== 1 || value.iss !== trust.issuer || value.aud !== trust.appOrigin || value.sub !== trust.installationId || !isCatalogue(value.catalogue) || typeof value.business !== 'string' || !value.business || typeof value.paused !== 'boolean'
    || !Number.isSafeInteger(value.seq) || Number(value.seq) < 0 || !Number.isSafeInteger(value.iat) || !Number.isSafeInteger(value.exp) || Number(value.exp) * 1000 <= rt.now()
    || (value.revision !== null && (!Number.isSafeInteger(value.revision) || Number(value.revision) < 1))) return error('policy_invalid')
  if (value.revoked !== undefined) {
    const revoked = value.revoked as Record<string, unknown>
    if (!revoked || typeof revoked !== 'object' || Array.isArray(revoked) || Object.keys(revoked).sort().join() !== 'agents,consents' || ![revoked.agents, revoked.consents].every(list => Array.isArray(list) && list.every(id => typeof id === 'string' && id.trim().length))) return error('policy_invalid')
  }
  let receipt: Response | undefined
  if (value.document !== null) {
    let document: PolicyDocument
    try { document = validateDocument(value.document) } catch (cause) { return error('policy_document_invalid', 400, cause instanceof DocumentInvalid ? { path: cause.path } : {}) }
    if (document.catalogue !== value.catalogue) return error('policy_document_invalid', 400, { path: '$.catalogue' })
    if (value.catalogue === CATALOGUE_V2) {
      receipt = await storeEffectDelivery(rt,trust,value,document)
      if (!receipt.ok) return receipt
    } else {
      const unscoped = document.rules.findIndex(rule => rule.max_per_day !== undefined && rule.seed === undefined)
      if (unscoped !== -1) return error('policy_document_invalid', 400, { path: `$.rules[${unscoped}].seed` })
      const refs = [...new Set([...document.rules.flatMap(rule => rule.approver ?? []), ...document.reviewers ?? []].filter(ref => ref.startsWith('person:')))]
      const unresolved = (await Promise.all(refs.map(async ref => (await rt.options.people.sponsor({ sub: ref.slice(7) }))?.active || await retiredMarker(db, ref) ? null : ref))).filter(ref => ref !== null)
      if (unresolved.length) return error('policy_refs_unresolved', 400, { refs: unresolved })
      const revision = typeof value.revision_signature === 'string' ? await verifyJws(value.revision_signature, 'rer-agent-policy-revision+jwt', trust.publicKeys) : null
      if (!revision || revision.business !== value.business || revision.revision !== value.revision || value.revision === null || revision.document_sha256 !== await document_sha256(document)) return error('policy_revision_invalid')
    }
  } else if (value.revision_signature !== null || value.catalogue === CATALOGUE_V2) return error('policy_revision_invalid')
  if (!receipt) {
    const stored = await db.prepare('SELECT envelope FROM agent_door_state WHERE id=1').first<{ envelope: string | null }>()
    const previous = stored?.envelope ? JSON.parse(stored.envelope) as Record<string, unknown> : null
    // The time a sequence was first adopted ends the long bearers issued before it; a same-sequence re-push keeps the earlier time.
    // The later of the door's clock and the envelope's signed issue time, so a door whose clock lags the issuer's cannot admit a bearer minted before the push.
    const adoptedAt = previous && previous.seq === value.seq ? previous.adopted_at as number | undefined : Math.max(Math.floor(rt.now() / 1000), value.iat as number)
    const authority = (envelope: Record<string, unknown>) => Object.fromEntries(Object.entries(envelope).filter(([key]) => key !== 'iat' && key !== 'exp' && key !== 'adopted_at'))
    if (previous && previous.seq === value.seq && canonical(authority(previous)) !== canonical(authority(value))) return error('policy_stale', 409)
    // The equal-sequence comparison and update must refer to the same stored
    // envelope, even if another adoption wins while signatures are verified.
    const result = await db.prepare(`INSERT INTO agent_door_state(id,envelope) SELECT 1,? WHERE NOT EXISTS(SELECT 1 FROM agent_door_effect_head WHERE id=1) ON CONFLICT(id) DO UPDATE SET envelope=excluded.envelope WHERE json_extract(agent_door_state.envelope,'$.catalogue') IS NOT ? AND (agent_door_state.envelope IS NULL OR json_extract(agent_door_state.envelope,'$.seq')<? OR (json_extract(agent_door_state.envelope,'$.seq')=? AND json_extract(agent_door_state.envelope,'$.iat')<? AND agent_door_state.envelope=?))`)
      .bind(JSON.stringify(adoptedAt === undefined ? value : { ...value, adopted_at: adoptedAt }), CATALOGUE_V2, value.seq, value.seq, value.iat, stored?.envelope ?? null).run()
    if (!result.meta.changes) {
      await holdDowngrade(rt,trust,value)
      return error('policy_stale', 409)
    }
  }
  if (value.revoked) {
    const revoked = value.revoked as { agents: string[]; consents: string[] }
    const pending = (await db.prepare("SELECT id,saved FROM agent_door_approvals WHERE state='pending'").all<{ id: string; saved: string }>()).results
    const expired = pending.filter(row => { const { principal } = JSON.parse(row.saved); return revoked.agents.includes(principal.agent.id) || principal.consent && revoked.consents.includes(principal.consent) })
    if (expired.length) await db.batch(expired.map(row => db.prepare("UPDATE agent_door_approvals SET state='expired' WHERE id=? AND state='pending'").bind(row.id)))
  }
  return receipt ?? json({ adopted: { seq: value.seq, revision: value.revision }, door: { classes: declaredClasses(rt).map(cls => ({ class: cls, tools: rt.tools.filter(tool => tool.classes.includes(cls)).map(tool => tool.name).sort().slice(0, 20) })) } })
}
export async function localPolicy(rt: Runtime, request: Request): Promise<Response> {
  if (rt.options.trust) return error('policy_managed_by_business', 409)
  const state = await policyState(rt)
  if (state.effectAdoption) return error('policy_managed_by_business', 409)
  if (request.method === 'GET') return json({ document: state.document, revision: state.revision, complete: !!state.document && !completeness(state.document, declaredClasses(rt)).length })
  if (request.method !== 'PUT') return error('method_not_allowed', 405)
  let document
  try { document = validateDocument((await request.json() as { document: unknown }).document) }
  catch (cause) { return error('policy_document_invalid', 400, { path: cause instanceof DocumentInvalid ? cause.path : '$' }) }
  if (document.catalogue !== CATALOGUE) return error('policy_document_invalid', 400, { path: '$.catalogue' })
  if (document.spend && 'caps' in document.spend) return error('spend_caps_not_enforced', 409)
  const problems = completeness(document, declaredClasses(rt))
  if (problems.length) return error('policy_incomplete', 409, { problems })
  const stored = await retire(rt.options.db, document)
  const row = await rt.options.db.prepare(`INSERT INTO agent_door_state(id,local_document,local_revision) VALUES(1,${stored.sql},1) ON CONFLICT(id) DO UPDATE SET local_document=excluded.local_document,local_revision=agent_door_state.local_revision+1 RETURNING local_revision`).bind(stored.value).first<{ local_revision: number }>()
  return json({ revision: row!.local_revision, complete: true })
}
