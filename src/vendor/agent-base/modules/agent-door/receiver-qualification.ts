import type { EffectGuard } from './effect-types.ts'
import { CATALOGUE_V2, isClass, type ClassId } from './policy/catalogue.ts'

export interface ReceiverAuthority { epoch: number; bindings: readonly string[] }
export interface ReceiverDeployment { source_sha: string; fingerprint: string; version_id: string }
export interface ReceiverQualification {
  /** Read from the serving isolate's deployment bindings, independent of enrollment and incoming tokens. */
  deployment: ReceiverDeployment
  /** Receiver-owned effects served outside the MCP tool registry. */
  nativeSurfaces?: readonly string[]
}
interface ReceiverEffect { surface: string; classes: readonly ClassId[] }
export interface ReceiverEnrollment extends ReceiverDeployment {
  id: string
  deployment_id: string
  account_id: string
  script: string
  native_owner_id: string
  pair_generation: string
  consent_sha256: string
  artifact_sha256: string
  config_sha256: string
  graph_sha256: string
  qualification_sha256: string
  effects: readonly ReceiverEffect[]
}
export interface ReceiverClaim extends ReceiverEnrollment { binding_epoch: number }

type Options = { db: D1Database; seed: string; policySeed?: string; receiverQualification?: ReceiverQualification }
type Row = { id: string; scope: string; statement_json: string }
const idPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const textFields = ['version_id','deployment_id','account_id','script','native_owner_id','pair_generation'] as const
const digestFields = ['fingerprint','consent_sha256','artifact_sha256','config_sha256','graph_sha256','qualification_sha256'] as const
const identity = ['id','source_sha',...textFields,...digestFields] as const
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const closed = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value,key))
const matches = (value: unknown, pattern: RegExp): value is string => typeof value === 'string' && pattern.test(value)
const name = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 256 && value.trim() === value && !/[\x00-\x1f\x7f]/.test(value)
const surfaceId = (value: unknown): value is string => typeof value === 'string' && value.length <= 200 && /^[a-z][a-z0-9-]*\.[a-z][A-Za-z0-9._:/#-]*$/.test(value)
const unique = (values: readonly unknown[]) => new Set(values).size === values.length
const epoch = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0
const recognizableClass = (value: unknown): value is ClassId => isClass(value,CATALOGUE_V2)
// A claim may also name customer-send: the enrolled statement must list it for the surface, and the adopted
// document still decides each plan, so naming it never relaxes the owner's own rule for that class.
const claimClass = (value: unknown): value is ClassId => value === 'own-tool-work' || value === 'incumbent-read' || value === 'customer-send'

export function parseReceiverAuthority(value: unknown): ReceiverAuthority | null {
  if (!record(value) || !closed(value,['epoch','bindings']) || !epoch(value.epoch) || !Array.isArray(value.bindings) ||
      value.bindings.length > 64 || !value.bindings.every(id => matches(id,idPattern)) || !unique(value.bindings)) return null
  return {epoch:value.epoch,bindings:[...value.bindings].sort()}
}

function effects(value: unknown, validClass: (value: unknown) => value is ClassId): value is readonly ReceiverEffect[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 64 && value.every(effect =>
    record(effect) && closed(effect,['surface','classes']) && surfaceId(effect.surface) && Array.isArray(effect.classes) &&
    effect.classes.length > 0 && effect.classes.length <= 16 && effect.classes.every(validClass) && unique(effect.classes)) &&
    unique(value.map(effect => effect.surface))
}

function validIdentity(value: Record<string, unknown>) {
  return matches(value.id,idPattern) && matches(value.source_sha,/^[0-9a-f]{40}$/) && textFields.every(field => name(value[field])) &&
    digestFields.every(field => matches(value[field],/^[0-9a-f]{64}$/))
}

/** Call only for a supplied claim. A malformed claim must never acquire legacy authority. */
export function parseReceiverClaim(value: unknown): ReceiverClaim | null {
  if (!record(value) || !closed(value,[...identity,'binding_epoch','effects']) || !validIdentity(value) ||
      !epoch(value.binding_epoch) || !effects(value.effects,claimClass)) return null
  const claim = value as unknown as ReceiverClaim
  return Object.freeze({...claim,effects:Object.freeze(claim.effects.map(effect =>
    Object.freeze({surface:effect.surface,classes:Object.freeze([...effect.classes])})))})
}

const versionKey = (id: string) => /^[0-9a-f]{32}$|^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
  ? id.replaceAll('-','').toLowerCase() : id
const sameVersion = (left: string, right: string) => versionKey(left) === versionKey(right)

function serves(qualification: ReceiverQualification, statement: ReceiverEnrollment) {
  const {deployment} = qualification
  return name(deployment.version_id) && sameVersion(statement.version_id,deployment.version_id) &&
    statement.source_sha === deployment.source_sha && statement.fingerprint === deployment.fingerprint
}

function scopeKey(scopes: readonly string[]) {
  return scopes.length > 0 && scopes.length <= 32 && unique(scopes) &&
    scopes.every(scope => typeof scope === 'string' && /^[\x21\x23-\x5b\x5d-\x7e]{1,128}$/.test(scope)) ? [...scopes].sort().join(' ') : null
}

function enrollment(row: Row, qualification: ReceiverQualification, nativeOwner: string): ReceiverEnrollment | null {
  const value: unknown = JSON.parse(row.statement_json)
  if (!record(value) || !closed(value,[...identity,'effects']) || !validIdentity(value) ||
      value.id !== row.id || value.native_owner_id !== nativeOwner || scopeKey(row.scope.split(' ')) !== row.scope ||
      !effects(value.effects,recognizableClass)) return null
  const statement = value as unknown as ReceiverEnrollment
  return serves(qualification,statement) ? statement : null
}

const active = `FROM agent_door_receiver_qualifications WHERE business_id=? AND installation_id=? AND seed=? AND withdrawn_at IS NULL`
const rowGuard = (target: string[], row: Row): EffectGuard => ({
  sql:`EXISTS(SELECT 1 ${active} AND id=? AND scope=? AND statement_json=?)`,
  values:[...target,row.id,row.scope,row.statement_json],
})

/** Only a signed offered ID backed by a current local deployment is advertised. */
export async function receiverAdoption(options: Options, business: string, installation: string, mcpSurfaces: readonly string[],
  authority: ReceiverAuthority, nativeOwner: string) {
  const result = {bindings:[] as string[],surfaces:[] as string[],guard:{sql:'1',values:[]} as EffectGuard}
  const qualification = options.receiverQualification
  if (!qualification || !authority.bindings.length) return result
  const registered = new Set([...mcpSurfaces,...qualification.nativeSurfaces ?? []].filter(surfaceId))
  const target = [business,installation,options.policySeed ?? options.seed]
  const rows = await options.db.prepare(`SELECT id,scope,statement_json ${active} AND id IN
    (SELECT value FROM json_each(?)) ORDER BY id`).bind(...target,JSON.stringify(authority.bindings)).all<Row>()
  const surfaces = new Set<string>(), guards: EffectGuard[] = []
  for (const row of rows.results) {
    const statement = enrollment(row,qualification,nativeOwner)
    const supported = statement?.effects.filter(effect => registered.has(effect.surface))
    if (!supported?.length) continue
    result.bindings.push(row.id)
    for (const effect of supported) surfaces.add(effect.surface)
    guards.push(rowGuard(target,row))
  }
  if (guards.length) result.guard = {sql:guards.map(guard => guard.sql).join(' AND '),values:guards.flatMap(guard => guard.values)}
  result.surfaces = [...surfaces].sort()
  return result
}

/** Re-read the local enrollment at use or resume. The returned predicate also fences the final write. */
export async function receiverFence(options: Options, business: string, installation: string, claim: ReceiverClaim,
  scopes: readonly string[], authority: ReceiverAuthority, nativeOwner: string, surface?: string, classes?: readonly ClassId[]): Promise<EffectGuard | null> {
  const qualification = options.receiverQualification, scope = scopeKey(scopes)
  const verified = parseReceiverClaim(claim)
  if (!qualification || scope === null || !verified || authority.epoch !== verified.binding_epoch || !authority.bindings.includes(verified.id)) return null
  const target = [business,installation,options.policySeed ?? options.seed]
  const row = await options.db.prepare(`SELECT id,scope,statement_json ${active} AND id=? AND scope=?`).bind(...target,verified.id,scope).first<Row>()
  const statement = row && enrollment(row,qualification,nativeOwner)
  if (!row || !statement || !identity.every(field => field === 'version_id'
    ? sameVersion(verified[field],statement[field]) : verified[field] === statement[field])) return null
  const enrolled = new Map(statement.effects.map(effect => [effect.surface,effect.classes]))
  if (verified.effects.some(effect => {
    const allowed = enrolled.get(effect.surface)
    return !allowed || allowed.length !== effect.classes.length || !effect.classes.every(value => allowed.includes(value))
  })) return null
  if (surface !== undefined) {
    const allowed = verified.effects.find(effect => effect.surface === surface)?.classes
    if (!allowed || classes && (!classes.length || classes.some(value => !allowed.includes(value)))) return null
  }
  const guard = rowGuard(target,row)
  guard.sql += ` AND EXISTS(SELECT 1 FROM agent_door_state s JOIN agent_door_effect_head h USING(id)
    JOIN json_each(s.envelope,'$.effect_adoption.bindings') b
    WHERE s.id=1 AND s.local_paused=0 AND json_extract(s.envelope,'$.paused')=0
    AND json_extract(s.envelope,'$.catalogue')='rer-agent-classes/2'
    AND h.business=? AND h.installation=? AND json_extract(s.envelope,'$.business')=h.business AND json_extract(s.envelope,'$.sub')=h.installation
    AND json_extract(s.envelope,'$.seq')=h.seq AND json_extract(s.envelope,'$.revision')=h.revision AND json_extract(s.envelope,'$.iat')=h.iat
    AND json_extract(h.authority,'$.receiver_authority.epoch')=? AND json_extract(s.envelope,'$.effect_adoption.binding_epoch')=? AND b.value=?
    ${surface === undefined ? '' : "AND EXISTS(SELECT 1 FROM json_each(s.envelope,'$.effect_adoption.surfaces') WHERE value=?)"})`
  guard.values.push(business,installation,authority.epoch,authority.epoch,verified.id)
  if (surface !== undefined) guard.values.push(surface)
  return await options.db.prepare(`SELECT 1 WHERE ${guard.sql}`).bind(...guard.values).first() ? guard : null
}
