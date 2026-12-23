import { businessRunning } from './business-state.ts'
import { verifyJws } from './credentials.ts'
import { decidePolicy, policySeed } from './audit.ts'
import { error, json, ToolRefusal } from './errors.ts'
import { appendEvents } from './events.ts'
import { policyState } from './policy-store.ts'
import { pullBody } from './relay.ts'
import { hasEnded, untilColumn } from './standing-end.ts'
import { effectStanding, standingApplies, takeBack, type StandingRow } from './standing.ts'
import type { ClassId } from './policy/catalogue.ts'
import type { Person, Runtime } from './types.ts'

export const STANDING_READ_PATH = '/api/rer/standing-approvals-read'
const pullType = 'rer-standing-approvals-read+jwt'
const pullClaims = ['v', 'iss', 'aud', 'sub', 'business', 'owner', 'jti', 'iat', 'exp']
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const offersStanding = (rt: Runtime) => rt.tools.some(tool => tool.standing)
const kindTool = (rt: Runtime, surface: string) => rt.tools.find(item => item.standing && Object.hasOwn(item.standing.words, surface))
const columns = 'id,business,installation,owner,native_owner,surface,rule,classes,granted_at,granted_by_approval,revoked_at,revoked_by,'
  + untilColumn

/** Whether the row would answer the next call of its kind under the policy adopted now. */
async function inForce(rt: Runtime, row: StandingRow, nativeOwner: string | undefined) {
  if (hasEnded(row, rt.now())) return false
  const state = await policyState(rt)
  if (!nativeOwner || row.native_owner !== nativeOwner || state.paused || state.localPaused || !state.document) return false
  const classes = (JSON.parse(row.classes) as ClassId[]).map(cls => ({ class: cls, facts: { measure: 1 } }))
  const decision = decidePolicy(rt, { document: state.document, revision: state.revision, call: { specialist: null, agent: '', classes }, usageToday: () => 0 })
  const tool = kindTool(rt, row.surface)
  if (state.effectAdoption) return !!effectStanding(tool, row.surface, state.document, decision, row.owner, state.effectAdoption.surfaces)
  // The row answers any of the owner's agents, so a rule scoped to one agent counts.
  return standingApplies(tool, row.surface, state.document, decision, { seed: policySeed(rt) })
}
/** Business's Today carries only the kinds a tool relays; the others stay on the tool's own page. */
const relayed = (rt: Runtime, surface: string) => kindTool(rt, surface)?.standing?.relay !== false

/** Platform's Today reads the tool's standing approvals on every load; it keeps no copy. */
export async function relayStanding(rt: Runtime, request: Request): Promise<Response> {
  const { trust } = rt.options
  if (!trust || !offersStanding(rt)) return error('not_found', 404)
  if (request.method !== 'POST') return json({ code: 'method_not_allowed' }, 405, { allow: 'POST' })
  const url = new URL(request.url)
  if (url.protocol !== 'https:' || url.origin !== rt.options.origin || url.origin !== trust.appOrigin || url.search || url.hash) return error('not_found', 404)
  const pull = await pullBody(request)
  if (pull === null) return error('standing_read_invalid')
  const value = await verifyJws(pull, pullType, trust.publicKeys)
  if (!value || Object.keys(value).length !== pullClaims.length || pullClaims.some(key => !Object.hasOwn(value, key))) return error('standing_read_unauthenticated', 401)
  const { v, iss, aud, sub, business, owner, jti, iat, exp } = value
  const now = rt.now() / 1000
  if (v !== 1 || iss !== trust.issuer || aud !== trust.appOrigin || sub !== trust.installationId || !nonempty(business) || !nonempty(owner) ||
    !nonempty(jti) || typeof iat !== 'number' || !Number.isSafeInteger(iat) || typeof exp !== 'number' || !Number.isSafeInteger(exp) ||
    !Number.isFinite(now) || iat > now || now >= exp || exp - iat > 60) return error('standing_read_unauthenticated', 401)
  try {
    const state = await policyState(rt)
    // The pull names the Business owner; the tool reads its rows only for the person who is that owner here.
    const person = await rt.options.people.sponsor({ sub: owner })
    const member = person?.active ? await rt.options.people.businessMember?.(person) : null
    if (state.business !== business || member && (member.role !== 'owner' || member.id !== owner))
      return error('standing_unavailable', 404)
    const nativeOwner = member ? person!.id : undefined
    const rows = (await rt.options.db.prepare(`SELECT ${columns} FROM agent_door_standing_approvals
      WHERE business=? AND installation=? AND owner=? AND revoked_at IS NULL ORDER BY surface`).bind(business, trust.installationId, owner).all<StandingRow>()).results
    const standing = []
    for (const row of rows.filter(item => relayed(rt, item.surface) && !hasEnded(item, rt.now()))) standing.push({ id: row.id, surface: row.surface, granted_at: row.granted_at, granted_by_approval: row.granted_by_approval,
      in_force: await inForce(rt, row, nativeOwner) })
    if (rt.now() / 1000 >= exp) return error('standing_unavailable', 404)
    return json({ v: 1, jti, business, installation: trust.installationId, owner, native_owner: nativeOwner ?? null,
      observed_at: new Date(rt.now()).toISOString(), business_stopped: state.paused || !await businessRunning(rt.options.people),
      local_stopped: state.localPaused, standing })
  } catch (cause) {
    return error('standing_unavailable', cause instanceof ToolRefusal ? 404 : 503)
  }
}

/** The native owner's own door: list, read and take back. Take-back is one statement on one row. */
export async function standingDoor(rt: Runtime, request: Request, person: Person, id?: string, action?: string): Promise<Response> {
  if (!offersStanding(rt)) return error('not_found', 404)
  if (!id) {
    if (request.method !== 'GET') return error('method_not_allowed', 405)
    const rows = (await rt.options.db.prepare(`SELECT ${columns} FROM agent_door_standing_approvals WHERE native_owner=? ORDER BY granted_at DESC LIMIT 50`)
      .bind(person.id).all<StandingRow & { revoked_at: string | null }>()).results
    return json({ standing: await Promise.all(rows.map(row => view(rt, row, person))) })
  }
  const row = await rt.options.db.prepare(`SELECT ${columns} FROM agent_door_standing_approvals WHERE id=?`).bind(id).first<StandingRow & { revoked_at: string | null }>()
  if (!row || row.native_owner !== person.id) return error('not_found', 404)
  if (request.method === 'GET' && !action) return json({ standing: await view(rt, row, person) })
  if (request.method !== 'POST' || action !== 'take-back') return error('method_not_allowed', 405)
  if (row.revoked_at === null && !await takeBack(rt, id, person)) return error('standing_conflict', 409)
  const current = (await rt.options.db.prepare(`SELECT ${columns} FROM agent_door_standing_approvals WHERE id=?`).bind(id).first<StandingRow & { revoked_at: string | null }>())!
  if (row.revoked_at === null) {
    await appendEvents(rt, [{ type: 'approval.standing.revoked', uri: `${rt.options.origin}/agents/standing/${id}`,
      actor: { kind: 'person', person: { id: person.id, name: person.name } }, data: { standing_approval: id, surface: row.surface } }])
  }
  return json({ standing: await view(rt, current, person) })
}

async function view(rt: Runtime, row: StandingRow & { revoked_at: string | null }, person: Person) {
  const tool = kindTool(rt, row.surface)
  return { id: row.id, surface: row.surface, tool: tool?.name ?? null, words: tool?.standing?.words[row.surface] ?? null,
    granted_at: row.granted_at, granted_by_approval: row.granted_by_approval, revoked_at: row.revoked_at,
    until: row.until ?? null, ended: hasEnded(row, row.revoked_at ? Date.parse(row.revoked_at) : rt.now()),
    in_force: row.revoked_at === null && await inForce(rt, row, person.id) }
}
