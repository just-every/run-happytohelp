import type { ApprovalRecord, SavedApproval } from '../agent-door/approvals.ts'
import { boundedText } from '../agent-door/body.ts'
import { verifyJws } from '../agent-door/credentials.ts'
import { error, json } from '../agent-door/errors.ts'
import { digest } from '../agent-door/execution.ts'
import { createAgentDoor } from '../agent-door/index.ts'
import { isOwnKeyAgent, withOwnKeys } from '../agent-door/own-keys.ts'
import type { AgentDoorOptions, Person, Runtime } from '../agent-door/types.ts'
import type { Ask } from './setting.mjs'

export const ASKS_PATH = '/api/rer/asks', ANSWER_PATH = '/api/rer/asks/answer', ANSWER_TYPE = 'rer-carried-answer+jwt'
/** One request in the tool's own words. With "ask with words" this is the text that leaves the tool, and it can quote a customer. */
export interface AskedWords { title: string; subject?: string; to?: string[]; text?: string; lines?: string[]; more?: boolean }
export interface AskOptions {
  /** The words of a request, as its approval page shows them. */
  words(saved: SavedApproval): AskedWords
  /** The app's own door, for this owner as if they answered on the approval page. Left out, it is the shared door. */
  asOwner?(request: Request, owner: Person): Promise<Response | null>
}
type Status = 'executed' | 'rejected' | 'executing' | 'failed' | 'changed' | 'expired' | 'blocked' | 'already_executed' | 'already_rejected'
const LIFETIME = 15 * 60, NOTE_LENGTH = 1000, ASKS = 50

/** The owner whose helper calls, or null: only a key of the kind that may ask, made by somebody who is still an owner. */
async function helper(rt: Runtime, request: Request): Promise<Person | null> {
  const asking = rt.options.ownKeys?.ask ?? [], held = asking.length ? await withOwnKeys(rt.options).localCredentials?.(request) : null
  if (!held || !isOwnKeyAgent(held.agent.id) || !held.scopes.some(scope => asking.includes(scope))) return null
  const person = await rt.options.people.person(held.sponsor.id)
  return person?.active ? person : null
}
/** One exact draft at one moment. A word more, another reader, a later deadline or a run that came back gives another one. */
const version = (rt: Runtime, ask: Ask, { id }: ApprovalRecord, saved: SavedApproval) => digest({ v: 1, installation: ask.trust!.installationId, origin: rt.options.origin, approval: id,
  decision: saved.decision_id, digest: saved.digest, summary_sha256: saved.summary_sha256, expires_at: saved.expires_at, returned: saved.returned ?? null })
const read = (rt: Runtime, id: string) => rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(id).first<ApprovalRecord>()

async function waiting(rt: Runtime, ask: Ask, words: AskOptions['words']): Promise<Response> {
  const rows = (await rt.options.db.prepare(`SELECT p.*,a.at AS asked_at FROM agent_door_approvals p LEFT JOIN agent_door_audit a ON a.id=json_extract(p.saved,'$.decision_id')
    WHERE p.state='pending' AND json_extract(p.saved,'$.principal.agent.id') GLOB 'own:*' AND json_extract(p.saved,'$.expires_at')>? ORDER BY p.rowid DESC LIMIT ${ASKS}`)
    .bind(new Date(rt.now()).toISOString()).all<ApprovalRecord & { asked_at: string | null }>()).results
  return json({ v: 1, installation: ask.trust!.installationId, asks: await Promise.all(rows.map(async row => {
    const saved: SavedApproval = JSON.parse(row.saved)
    return { approval: row.id, decision: saved.decision_id, tool: saved.tool, asked_at: row.asked_at, expires_at: saved.expires_at,
      url: `${rt.options.origin}/agents/approvals/${encodeURIComponent(row.id)}`, version: await version(rt, ask, row, saved), ...(ask.carriesWords ? { words: words(saved) } : {}) }
  })) })
}

interface Answer { business: string; owner: string; approval: string; decision: string; version: string; answer: 'yes' | 'no'; note?: string }
const required = ['v', 'iss', 'aud', 'sub', 'business', 'owner', 'approval', 'decision', 'version', 'answer', 'jti', 'iat', 'exp']
async function signedAnswer(rt: Runtime, ask: Ask, request: Request): Promise<Answer | null> {
  let signed: unknown
  try {
    const body = JSON.parse(await boundedText(request, 16_384))
    if (Object.keys(body).join() !== 'signed') return null
    signed = body.signed
  } catch { return null }
  const trust = ask.trust!, value = typeof signed === 'string' ? await verifyJws(signed, ANSWER_TYPE, trust.publicKeys) : null
  const noted = value !== null && Object.hasOwn(value, 'note'), now = rt.now() / 1000
  if (!value || Object.keys(value).length !== required.length + Number(noted) || !required.every(name => Object.hasOwn(value, name)) ||
    value.v !== 1 || value.iss !== trust.issuer || value.aud !== trust.appOrigin || value.sub !== trust.installationId ||
    !['business', 'owner', 'approval', 'decision', 'version', 'jti'].every(name => typeof value[name] === 'string' && (value[name] as string).trim()) ||
    value.answer !== 'yes' && value.answer !== 'no' || noted && (value.answer !== 'no' || typeof value.note !== 'string' || value.note.length > NOTE_LENGTH) ||
    !Number.isSafeInteger(value.iat) || !Number.isSafeInteger(value.exp) || Number(value.iat) > now + 30 || Number(value.exp) <= now ||
    Number(value.exp) <= Number(value.iat) || Number(value.exp) - Number(value.iat) > LIFETIME) return null
  // The Business and its owner are those this tool has known since it was linked.
  const bound = await rt.options.db.prepare(`SELECT business,(SELECT owner_id FROM bs_settings WHERE singleton=1) AS owner FROM agent_door_business_asks WHERE id=1`)
    .first<{ business: string | null; owner: string | null }>()
  return bound && bound.business === value.business && (bound.owner === null || bound.owner === value.owner) ? value as unknown as Answer : null
}

const settled = (state: string): Status => ({ executed: 'already_executed', rejected: 'already_rejected', expired: 'expired', executing: 'executing' } as Record<string, Status>)[state] ?? 'failed'
const stopped = new Set(['agents_paused', 'decision_busy', 'approval_conflict', 'forbidden'])

/** What the owner said on Today to one exact draft, brought here by their own computer. It meets the approval page's own way in, so
 * it can do no more than their press there, and a yes covers this one request. */
async function answered(rt: Runtime, ask: Ask, options: AskOptions, owner: Person, said: Answer): Promise<Status> {
  const row = await read(rt, said.approval), saved: SavedApproval | null = row && JSON.parse(row.saved)
  if (!row || !saved?.principal || saved.decision_id !== said.decision || !isOwnKeyAgent(saved.principal.agent.id)) return 'changed'
  if (row.state !== 'pending') return settled(row.state)
  if (await version(rt, ask, row, saved) !== said.version) return 'changed'
  const people = { ...rt.options.people, session: async () => owner, provesPerson: async () => true }
  const asOwner = options.asOwner ?? (request => createAgentDoor({ ...rt.options, people }).handle(request))
  const at = `${rt.options.origin}/agents/api/approvals/${encodeURIComponent(row.id)}`
  const shown = await asOwner(new Request(at), owner), view = shown?.ok ? (await shown.json() as { approval: { state: string; yes?: string } }).approval : null
  if (!view) return 'blocked'
  if (view.state !== 'pending') return settled(view.state)
  // Only the owner's own press here can let a kind of call go from now on.
  if (said.answer === 'yes' && view.yes === 'standing') return 'blocked'
  const response = await asOwner(new Request(`${at}/${said.answer === 'yes' ? 'approve' : 'reject'}`, { method: 'POST', headers: { origin: rt.options.origin, 'content-type': 'application/json' },
    body: JSON.stringify({ revision: saved.revision, summary_sha256: saved.summary_sha256, ...(said.answer === 'yes' ? { yes: view.yes ?? 'once', ...(saved.returned ? { again_from: saved.returned.again_from } : {}) } : said.note ? { reason: said.note } : {}) }) }), owner)
  if (!response) return 'blocked'
  const body = await response.json() as { code?: string; approval?: { state?: string } }
  if (!response.ok) return body.code === 'approval_expired' ? 'expired' : response.status !== 409 || stopped.has(body.code ?? '') ? 'blocked' : 'changed'
  const state = body.approval?.state
  return state === 'executed' || state === 'rejected' ? state : state === 'pending' || state === 'executing' ? 'executing' : 'failed'
}

export async function askDoor(rt: Runtime, ask: Ask, options: AskOptions, request: Request): Promise<Response> {
  const answers = new URL(request.url).pathname === ANSWER_PATH
  if (request.method !== (answers ? 'POST' : 'GET')) return error('method_not_allowed', 405)
  const owner = await helper(rt, request)
  if (!owner || !ask.trust) return error('unauthenticated', 401)
  if (!answers) return waiting(rt, ask, options.words)
  if (!ask.carriesWords) return error('business_may_only_ask', 403)
  const said = await signedAnswer(rt, ask, request)
  if (!said) return error('answer_unauthenticated', 401)
  return json({ v: 1, approval: said.approval, decision: said.decision, answer: said.answer, status: await answered(rt, ask, options, owner, said) })
}
