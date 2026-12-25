import type { Principal, Runtime } from './types.ts'

const looks = { window: 0, counts: new Map<string, number>() }
/** Whether this name is a read that a program repeats and that writes nothing while it is empty (`empty` in types.ts). */
export const isLook = (rt: Runtime, name: unknown) => rt.tools.some(tool => tool.name === name && !!tool.empty)
/** Admits such a look without a write: it is counted in this isolate, on top of the calls the database counts. An agent that is new here,
 * or under another name, is written down first, as for any call. Whoever admits it calls `countLook` afterwards when it was recorded. */
export async function admitLook(rt: Runtime, principal: Principal): Promise<'revoked' | number | null> {
  const window = Math.floor(rt.now() / 60000), { id, name, specialist } = principal.agent, { person } = principal
  const agent = await rt.options.db.prepare('SELECT name,specialist,sponsor,sponsor_name,revoked,window,requests FROM agent_door_agents WHERE id=?')
    .bind(id).first<{ name: string; specialist: string | null; sponsor: string; sponsor_name: string; revoked: number; window: number; requests: number }>()
  if (!agent || agent.revoked || agent.sponsor !== person.id || agent.name !== name || agent.specialist !== (specialist ?? null) || agent.sponsor_name !== person.name)
    return admit(rt, principal)
  if (looks.window !== window) { looks.window = window; looks.counts.clear() }
  const seen = looks.counts.get(id) ?? 0
  if ((agent.window === window ? agent.requests : 0) + seen >= (rt.options.limits?.requestsPerMinute ?? 600)) return untilNext(rt, window)
  looks.counts.set(id, seen + 1)
  return null
}
/** A look that was recorded after all counts in the database like any call, and there alone. */
export async function countLook(rt: Runtime, principal: Principal) {
  const seen = looks.counts.get(principal.agent.id)
  if (seen) looks.counts.set(principal.agent.id, seen - 1)
  await admit(rt, principal)
}
const untilNext = (rt: Runtime, window: number) => Math.max(1, Math.ceil(((window + 1) * 60000 - rt.now()) / 1000))

/** Persist identity and atomically count capacity before any tool admission. */
export async function admit(rt: Runtime, principal: Principal): Promise<'revoked' | number | null> {
  const db = rt.options.db, window = Math.floor(rt.now() / 60000)
  const agent = await db.prepare(`INSERT INTO agent_door_agents(id,name,specialist,sponsor,sponsor_name,window,requests)
    VALUES(?,?,?,?,?,?,0) ON CONFLICT(id) DO UPDATE SET name=excluded.name,specialist=excluded.specialist,sponsor_name=excluded.sponsor_name
    WHERE agent_door_agents.sponsor=excluded.sponsor AND agent_door_agents.revoked=0 RETURNING revoked,sponsor`).bind(principal.agent.id, principal.agent.name,
    principal.agent.specialist ?? null, principal.person.id, principal.person.name, window).first<{ revoked: number; sponsor: string }>()
  if (!agent || agent.revoked || agent.sponsor !== principal.person.id) return 'revoked'
  const counted = await db.prepare(`UPDATE agent_door_agents SET requests=CASE WHEN window=? THEN requests+1 ELSE 1 END,window=?
    WHERE id=? AND revoked=0 AND (window<>? OR requests<?) RETURNING requests`)
    .bind(window, window, principal.agent.id, window, rt.options.limits?.requestsPerMinute ?? 600).first()
  return counted ? null : untilNext(rt, window)
}
