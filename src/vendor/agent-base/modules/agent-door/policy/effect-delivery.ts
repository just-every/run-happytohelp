import { parseReceiverAuthority, receiverAdoption, type ReceiverAuthority } from '../receiver-qualification.ts'
import { priorPolicy } from '../legacy-policy.ts'
import { businessRunning } from '../business-state.ts'
import { verifyJws } from '../credentials.ts'
import { error, json } from '../errors.ts'
import type { Runtime, Trust } from '../types.ts'
import { CATALOGUE_V2 } from './catalogue.ts'
import { canonical, document_sha256, type PolicyDocument } from './document.ts'

/** Only the privately reviewed operation rules have been qualified by this receiver. */
const reviewedDigest = 'c6d7ec891b216c877b41b2b3fb8c67fc0d9bd53442254a2bdcd7362d6c04f2bb'
type Envelope = Record<string, unknown>
interface SignedControl extends Envelope { seq:number; revision:number; business:string; iat:number; exp:number; paused:boolean }
interface Head { business:string; installation:string; seq:number; revision:number; iat:number; authority:string }
const trustedKeys = ['v','iss','business','revision','document_sha256','catalogue','confirmed_by','confirmed_at','iat']

export const freshDelivery = (value: Envelope, now: number) =>
  Number.isFinite(now) && Number.isSafeInteger(value.iat) && Number.isSafeInteger(value.exp) &&
  Number(value.iat) <= now / 1000 + 30 && Number(value.exp) > now / 1000 &&
  Number(value.exp) > Number(value.iat) && Number(value.exp) - Number(value.iat) <= 900

async function verifiedRevision(value: SignedControl, document: PolicyDocument, trust: Trust) {
  if (typeof value.revision_signature !== 'string' || value.revision === null) return null
  const claims = await verifyJws(value.revision_signature, 'rer-agent-policy-revision+jwt', trust.publicKeys)
  if (!claims || !trustedKeys.every(key => Object.hasOwn(claims,key)) || Object.keys(claims).length !== trustedKeys.length ||
      claims.v !== 1 || claims.iss !== trust.issuer || claims.business !== value.business || claims.revision !== value.revision ||
      claims.catalogue !== document.catalogue || typeof claims.confirmed_by !== 'string' || !claims.confirmed_by.trim() ||
      typeof claims.confirmed_at !== 'string' || !Number.isSafeInteger(claims.iat) ||
      Math.floor(Date.parse(claims.confirmed_at)/1000) !== claims.iat || Number(claims.iat) > value.iat ||
      claims.document_sha256 !== await document_sha256(document)) return null
  return { owner:claims.confirmed_by, document_sha256:claims.document_sha256 as string }
}

async function nativeCoverage(rt: Runtime, trust: Trust, value: SignedControl, document: PolicyDocument, revision: {owner:string; document_sha256:string}) {
  if (value.paused || revision.document_sha256 !== reviewedDigest || !rt.options.effectAuthority ||
      document.rules.some(rule => rule.do === 'approval' && (rule.approver?.length !== 1 || rule.approver[0] !== 'person:' + revision.owner))) return null
  try {
    if (!await businessRunning(rt.options.people)) return null
    const [native,person] = await Promise.all([
      rt.options.effectAuthority(value.business,trust.installationId), rt.options.people.sponsor({sub:revision.owner}),
    ])
    const member = person?.active && await rt.options.people.businessMember?.(person)
    if (!native || native.owner !== revision.owner || !native.guard?.sql?.trim() || !Array.isArray(native.guard.values) ||
        !member || member.id !== revision.owner || member.role !== 'owner') return null
    const surfaces = rt.tools.flatMap(tool => {
      const adapter = tool.effectPolicy
      if (!adapter || typeof adapter.prepare !== 'function' || typeof adapter.execute !== 'function' || !Array.isArray(adapter.surfaces)) return []
      return adapter.surfaces.filter(id => typeof id === 'string' && id.length <= 200 &&
        (id === tool.name || /^[:./#-]/.test(id.slice(tool.name.length)) && id.startsWith(tool.name)) &&
        /^[a-z][a-z0-9-]*\.[a-z][A-Za-z0-9._:/#-]*$/.test(id))
    })
    if (rt.options.capabilities === undefined || rt.options.capabilities.includes('resources')) {
      for (const resource of rt.options.resources ?? []) if (resource.effectSurface) surfaces.push(resource.effectSurface)
    }
    return {guard:native.guard, nativeOwner:native.receiverOwnerId ?? person!.id, surfaces:[...new Set(surfaces)].sort()}
  } catch { return null }
}

async function digest(value: unknown) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(value)))
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('')
}

export async function storeEffectDelivery(rt: Runtime, trust: Trust, raw: Envelope, document: PolicyDocument) {
  const value = raw as SignedControl
  if (document.catalogue !== CATALOGUE_V2 || !freshDelivery(value,rt.now()) || !value.seq || !value.revision) return error('policy_invalid')
  const revision = await verifiedRevision(value,document,trust)
  if (!revision) return error('policy_revision_invalid')
  const db = rt.options.db
  const {iat:_iat,exp:_exp,receiver_authority:rawAuthority,...control} = value
  const offered = parseReceiverAuthority(rawAuthority)
  if (rawAuthority !== undefined && (!offered || value.paused && offered.bindings.length)) return error('policy_invalid')
  const [head, stored, identity, signature] = await Promise.all([
    db.prepare('SELECT * FROM agent_door_effect_head WHERE id=1').first<Head>(),
    db.prepare('SELECT envelope FROM agent_door_state WHERE id=1').first<{envelope:string|null}>(),
    digest(control), digest(value.revision_signature),
  ])
  const old = head ? JSON.parse(head.authority) : null
  const oldOffer:ReceiverAuthority | undefined = old?.receiver_authority
  if (oldOffer && (!offered || offered.epoch < oldOffer.epoch ||
      offered.epoch === oldOffer.epoch && head?.seq === value.seq && canonical(oldOffer.bindings) !== canonical(offered.bindings))) {
    if (value.paused && head && value.seq > head.seq && value.business === head.business) await holdDowngrade(rt,trust,value)
    return error('policy_stale',409)
  }
  const newEpoch = !!offered && (!oldOffer || offered.epoch > oldOffer.epoch)
  const authority = JSON.stringify({document_sha256:revision.document_sha256,signature,identity,...(offered ? {receiver_authority:offered} : {})})
  if (head && (head.business !== value.business || head.installation !== trust.installationId || head.seq > value.seq ||
      head.revision > value.revision || (head.revision === value.revision && JSON.parse(head.authority).signature !== signature) ||
      (head.seq === value.seq && (old.identity !== identity || head.iat > value.iat || head.iat === value.iat && !newEpoch)))) return error('policy_stale',409)
  const prior = stored?.envelope ? JSON.parse(stored.envelope) : null
  if (prior && (prior.business !== value.business || prior.seq > value.seq || prior.revision > value.revision ||
      (!head && prior.seq === value.seq))) return error('policy_stale',409)
  if (!freshDelivery(value,rt.now())) return error('policy_invalid')

  // Install the signed fence before resolving any native authority. A missing adapter or
  // failed native predicate must leave this installation held at the new sequence.
  const predecessor = await priorPolicy(prior, trust, value.business, value.revision, rt.now())
  // The time a sequence was first adopted ends the long bearers issued before it; a same-sequence re-push keeps the earlier time.
  // The later of the door's clock and the envelope's signed issue time, so a door whose clock lags the issuer's cannot admit a bearer minted before the push.
  const adoptedAt = prior && prior.seq === value.seq ? prior.adopted_at as number | undefined : Math.max(Math.floor(rt.now() / 1000), value.iat)
  const encode = (surfaces: string[], bindings: string[] = []) => JSON.stringify({...value,...(adoptedAt === undefined ? {} : {adopted_at:adoptedAt}),effect_adoption:{
    ...revision,surfaces,...(offered ? {binding_epoch:offered.epoch,bindings} : {}),...(predecessor ? {predecessor} : {}),
  }})
  const held = encode([])
  const fence = head ? 'EXISTS (SELECT 1 FROM agent_door_effect_head WHERE id=1 AND seq=? AND iat=? AND authority=?)' :
    'NOT EXISTS (SELECT 1 FROM agent_door_effect_head WHERE id=1)'
  const headValues = head ? [head.seq,head.iat,head.authority] : []
  const [install] = await db.batch<{envelope:string}>([
    db.prepare(`INSERT INTO agent_door_state(id,envelope)
      SELECT 1,? WHERE ${fence} AND (SELECT envelope FROM agent_door_state WHERE id=1) IS ?
      ON CONFLICT(id) DO UPDATE SET envelope=excluded.envelope RETURNING envelope`)
      .bind(held,...headValues,stored?.envelope ?? null),
    db.prepare(`INSERT INTO agent_door_effect_head(id,business,installation,seq,revision,authority,iat)
      SELECT 1,?,?,?,?,?,? FROM agent_door_state WHERE id=1 AND envelope=? AND ${fence}
      ON CONFLICT(id) DO UPDATE SET seq=excluded.seq,revision=excluded.revision,authority=excluded.authority,iat=excluded.iat`)
      .bind(value.business,trust.installationId,value.seq,value.revision,authority,value.iat,held,...headValues),
  ])
  if (!install?.results[0]) return error('policy_stale',409)
  const coverage = await nativeCoverage(rt,trust,value,document,revision)
  let surfaces: string[] = [], bindings: string[] = []
  if (coverage && freshDelivery(value,rt.now())) {
    try {
      const local = offered ? await receiverAdoption(rt.options,value.business,trust.installationId,coverage.surfaces,offered,coverage.nativeOwner) : null
      const offeredSurfaces = [...new Set([...coverage.surfaces,...local?.surfaces ?? []])].sort()
      const enabled = await db.prepare(`UPDATE agent_door_state SET envelope=? WHERE id=1 AND envelope=?
        AND (${coverage.guard.sql}) ${local ? 'AND ('+local.guard.sql+')' : ''} AND EXISTS (SELECT 1 FROM agent_door_effect_head
        WHERE id=1 AND seq=? AND iat=? AND authority=?)`)
        .bind(encode(offeredSurfaces,local?.bindings),held,...coverage.guard.values,...local?.guard.values ?? [],value.seq,value.iat,authority).run()
      if (enabled.meta.changes) { surfaces = offeredSurfaces; bindings = local?.bindings ?? [] }
    } catch {
      // The native guard may reference a table or column the installation has not migrated yet.
      // Retain the already committed empty-surface fence.
    }
  }
  return json({adopted:{seq:value.seq,revision:value.revision},door:{classes:[],effects:{
    catalogue:document.catalogue,business:value.business,installation:trust.installationId,document_sha256:revision.document_sha256,surfaces,...(offered ? {binding_epoch:offered.epoch,bindings} : {}),
  }}})
}

/** Legacy deliveries cannot clear the effect head. A newer authentic control withdraws the old usable envelope. Stop or Pause can come
 * without the rules, to a tool that has not proved itself: that word pauses the envelope held here and leaves its rules as they are, and
 * only a later whole delivery ends the pause. A Business without rules names no revision. */
export async function holdDowngrade(rt: Runtime, trust: Trust, value: Envelope) {
  if (!freshDelivery(value,rt.now())) return
  const db = rt.options.db, pauses = value.paused === true && value.revision !== null
  await db.batch([
    db.prepare('UPDATE agent_door_effect_head SET seq=?,iat=? WHERE id=1 AND business=? AND installation=? AND seq<?')
      .bind(value.seq,value.iat,value.business,trust.installationId,value.seq),
    db.prepare(`UPDATE agent_door_state SET envelope=${pauses ? "json_set(envelope,'$.paused',json('true'),'$.seq',?,'$.iat',?,'$.exp',?,'$.adopted_at',?)" : 'NULL'} WHERE id=1 AND EXISTS
      (SELECT 1 FROM agent_door_effect_head WHERE business=? AND installation=? AND seq=?)
      AND json_extract(envelope,'$.seq')<?`).bind(...pauses ? [value.seq,value.iat,value.exp,Math.max(Math.floor(rt.now()/1000),Number(value.iat))] : [],
        value.business,trust.installationId,value.seq,value.seq),
  ])
}
