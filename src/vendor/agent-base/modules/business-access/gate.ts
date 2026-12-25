import { POLICY_BYTES, boundedText } from '../agent-door/body.ts'
import { isBusinessCredential } from '../agent-door/credentials.ts'
import { error } from '../agent-door/errors.ts'
import { relayDecisions } from '../agent-door/relay.ts'
import type { AgentDoorOptions, Runtime } from '../agent-door/types.ts'
import { ANSWER_PATH, ASKS_PATH, askDoor, type AskOptions } from './asks.ts'
import { PAUSED_BY_BUSINESS } from './begin.ts'
import { readLimits, takeLimits } from './limits.ts'
import { BUSINESS_ACCESS_HEADER, type Ask, type BusinessLink } from './setting.mjs'

export interface GateOptions extends AskOptions {
  ask: Ask
  /** This app's own door as it runs now, without a Business (`trust: null`). */
  door: AgentDoorOptions
  /** The app's business settings under this link, with its team adapter inside `onlyLess`. */
  settings(link: BusinessLink, request: Request): Promise<Response | null>
  /** The app's answer to `POST /api/rer/owner-claim-status` under this link. */
  ownerClaimStatus(link: BusinessLink, request: Request): Promise<Response>
  /** Paths under /api/rer that a person signed in here calls, not the Business. */
  native?: readonly string[]
}

const bearer = (request: Request) => request.headers.get('authorization')?.match(/^Bearer[ \t]+(\S+)$/i)?.[1]
/** The calls a Business makes. Whatever is not in the list below is closed, also a call nobody has thought of yet. */
const asBusiness = (request: Request, path: string, native: readonly string[]) => path.startsWith('/api/rer/') && !native.includes(path) || path === '/auth/business-open'
  || isBusinessCredential(bearer(request) ?? '')

/** The only place that reads what a Business sends to a tool that lets it ask and not enter. Null: no call of the Business. */
export async function businessGate(options: GateOptions, request: Request): Promise<Response | null> {
  const { ask, door } = options, path = new URL(request.url).pathname
  if (!asBusiness(request, path, options.native ?? [])) return null
  const rt: Runtime = { options: door, tools: door.tools, now: door.now ?? Date.now }
  const answer = await answered(options, rt, request, path) ?? error('business_may_only_ask', 403), response = new Response(answer.body, answer)
  response.headers.set(BUSINESS_ACCESS_HEADER, ask.mode)
  return response
}

async function answered({ ask, settings, ownerClaimStatus, ...options }: GateOptions, rt: Runtime, request: Request, path: string): Promise<Response | null> {
  if (path === ASKS_PATH || path === ANSWER_PATH) return askDoor(rt, ask, options, request)
  if (!ask.link || !ask.trust || ask.trust.appOrigin !== rt.options.origin) return null
  if (path === '/api/rer/owner-claim-status') return ownerClaimStatus(ask.link, request)
  if (path === '/api/rer/business-settings') return stops(rt, await settings(ask.link, request))
  if (path === '/api/rer/agent-policy') {
    if (request.method !== 'POST') return error('method_not_allowed', 405)
    try {
      const body = JSON.parse(await boundedText(request, POLICY_BYTES))
      return Object.keys(body).join() === 'policy' ? await takeLimits(rt, ask, body.policy) : error('policy_invalid')
    } catch { return error('policy_invalid') }
  }
  if (path === '/api/rer/agent-decisions') {
    const { business } = await readLimits(rt.options.db)
    if (!business) return new Response(null, { status: 404 })
    await fillFeed(rt.options.db, business)
    return relayDecisions({ ...rt, options: { ...rt.options, trust: ask.trust } }, request, business)
  }
  return null
}

/** The owner's own agents have no pass of the Business, so nothing puts their work in its feed as it happens. Making and ending a key is
 * the owner's own act and stays here. An execution follows its decision, and what changes later moves up by the door's own triggers. */
const fillFeed = (db: D1Database, business: string) => db.batch([
  db.prepare(`INSERT INTO agent_door_relay(decision_id,business) SELECT a.id,? FROM agent_door_audit a
    WHERE a.sequence>(SELECT relayed FROM agent_door_business_asks WHERE id=1) AND a.agent GLOB 'own:*' AND json_extract(a.row,'$.door')='mcp'
      AND json_extract(a.row,'$.tool') NOT GLOB 'agent-door.*' AND NOT EXISTS(SELECT 1 FROM agent_door_relay r WHERE r.decision_id=a.id) ORDER BY a.sequence`).bind(business),
  db.prepare('UPDATE agent_door_business_asks SET relayed=MAX(relayed,(SELECT COALESCE(MAX(sequence),0) FROM agent_door_audit)) WHERE id=1'),
])

/** Stop reaches the tool in the settings call. It pauses every agent once, those with the owner's own keys too. */
async function stops({ options: { db } }: Runtime, response: Response | null): Promise<Response | null> {
  await db.batch([
    db.prepare(`INSERT INTO agent_door_state(id,local_paused) SELECT 1,${PAUSED_BY_BUSINESS} WHERE EXISTS(SELECT 1 FROM agent_door_business_asks WHERE id=1 AND stopped=0)
      AND EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=1) ON CONFLICT(id) DO UPDATE SET local_paused=excluded.local_paused WHERE agent_door_state.local_paused=0`),
    db.prepare('UPDATE agent_door_business_asks SET stopped=1 WHERE id=1 AND EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=1)'),
  ])
  return response
}
