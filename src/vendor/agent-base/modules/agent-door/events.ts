import type { SavedApproval } from './approvals.ts'
import { retire } from './retired-refs.ts'
import type { AgentEvent, EventActor, Principal, Runtime, ToolDefinition } from './types.ts'
import { templateMatches } from './registry.ts'
import { businessRole, matchingRefs } from './people.ts'

export async function appendEvents(rt: Runtime, drafts: Array<{ type: string; uri: string; actor: EventActor; data?: Record<string, unknown> }>, decisionId?: string) {
  const events: AgentEvent[] = drafts.map(event => ({ ...event.data, id: crypto.randomUUID(), type: event.type, uri: event.uri, actor: event.actor, at: new Date(rt.now()).toISOString() }))
  if (!events.length) return
  const rows = await rt.options.db.batch(await Promise.all(events.map(async event => {
    const stored = await retire(rt.options.db, event)
    return rt.options.db.prepare(`INSERT INTO agent_door_events(id,uri,event) SELECT ?,?,${stored.sql} WHERE NOT EXISTS(SELECT 1 FROM agent_door_audit WHERE id=? AND json_extract(row,'$.tombstone') IS NOT NULL)`).bind(event.id, event.uri, stored.value, decisionId ?? null)
  })))
  for (const [index, event] of events.entries()) if (rows[index]?.meta.changes) await rt.options.onEvent?.(event)
}
export const decidedEvent = (rt: Runtime, id: string, saved: Pick<SavedApproval, 'decision_id' | 'classes'>, person: { id: string; name: string }, state: string, code?: string) =>
  ({ type: 'approval.decided', uri: `${rt.options.origin}/agents/approvals/${id}`, actor: { kind: 'person' as const, person: { id: person.id, name: person.name } },
    data: { decision_id: saved.decision_id, classes: saved.classes, decision: 'approval', state, ...(code ? { code } : {}) } })
export async function eventVisible(rt: Runtime, principal: Principal, event: AgentEvent): Promise<boolean> {
  if (event.tombstone) return false
  const { person } = principal
  const resource = rt.options.resources?.find(resource => templateMatches(resource.uriTemplate, event.uri))
  if (resource) {
    if (resource.scope && !principal.scopes.includes(resource.scope)) return false
    try { return !!await resource.read(event.uri, { ...principal, db: rt.options.db }) } catch { return false }
  }
  if (event.uri.startsWith(`${rt.options.origin}/agents/approvals/`)) {
    const row = await rt.options.db.prepare('SELECT saved FROM agent_door_approvals WHERE id=?').bind(event.uri.split('/').pop()).first<{ saved: string }>()
    if (!row) return false
    const saved = JSON.parse(row.saved)
    return person.id === saved.principal.person.id || (await matchingRefs(rt, person, saved.principal.person.id, saved.approvers)).length > 0
  }
  if (event.uri.startsWith(`${rt.options.origin}/agents/reviews/`)) {
    const row = await rt.options.db.prepare('SELECT saved FROM agent_door_reviews WHERE id=?').bind(event.uri.split('/').pop()).first<{ saved: string }>()
    if (!row) return false
    const saved = JSON.parse(row.saved)
    return (await matchingRefs(rt, person, saved.principal.person.id, saved.reviewers)).length > 0
  }
  if (event.uri.startsWith(`${rt.options.origin}/agents/policy/`)) return !!businessRole(rt.options.people, person)
  return false
}
// A Worker request may run 1,000 D1 statements. Deciding whether the caller may see an event can
// read the record, so one call spends at most CHECK_BUDGET statements on those checks and reads at
// most SCAN_ROWS rows, leaving the rest for the door's own admission and audit. A record read is
// counted at RECORD_CHECK, the dearest a seed's read is measured at; Base's own approval and review
// checks at BASE_CHECK; policy events and tombstones cost nothing. A record is checked once a call.
const CHECK_BUDGET = 600, SCAN_ROWS = 2000, PAGE_ROWS = 200, RECORD_CHECK = 20, BASE_CHECK = 8
function checkCost(rt: Runtime, event: AgentEvent) {
  if (event.tombstone || event.uri.startsWith(`${rt.options.origin}/agents/policy/`)) return 0
  return event.uri.startsWith(`${rt.options.origin}/agents/`) ? BASE_CHECK : RECORD_CHECK
}
/**
 * Events after `after`, oldest first. `cursor` is a checkpoint after the last event whose
 * visibility this call decided, shown or not, so it can move without returning events: a caller
 * reads on with `after: cursor` until a call returns no events and the same cursor.
 */
export async function listEvents(rt: Runtime, principal: Principal, after: string | undefined, limit: number) {
  const position = after ? await rt.options.db.prepare('SELECT sequence FROM agent_door_events WHERE id=?').bind(after).first<{ sequence: number }>() : null
  if (after && !position) return { events: [], cursor: after }
  const events: AgentEvent[] = [], decided = new Map<string, boolean>()
  let sequence = position?.sequence ?? 0, cursor = after ?? null, spent = 0, scanned = 0
  for (;;) {
    const rows = (await rt.options.db.prepare(`SELECT sequence,id,event FROM agent_door_events WHERE sequence>? ORDER BY sequence LIMIT ${PAGE_ROWS}`).bind(sequence).all<{ sequence: number; id: string; event: string }>()).results
    for (const row of rows) {
      const event: AgentEvent = JSON.parse(row.event)
      let visible = event.tombstone ? false : decided.get(event.uri)
      if (visible === undefined) {
        const cost = checkCost(rt, event)
        if (spent && spent + cost > CHECK_BUDGET) return { events, cursor }
        spent += cost
        decided.set(event.uri, visible = await eventVisible(rt, principal, event))
      }
      sequence = row.sequence; cursor = row.id; scanned++
      if (visible) events.push(event)
      if (events.length === limit || scanned === SCAN_ROWS) return { events, cursor }
    }
    if (rows.length < PAGE_ROWS) break
  }
  return { events, cursor }
}
export const eventsTool = (rt: Runtime): ToolDefinition => ({
  name: `${rt.options.seed}.events.list`, title: 'List events', description: 'Read retained changes visible to the sponsoring person, oldest first. A call does a bounded amount of work, so it can return fewer than limit, or none, while cursor moves on: pass cursor as after and read on until a call returns no events and the same cursor.', scope: 'events:read', readOnly: true,
  inputSchema: { type: 'object', properties: { after: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 200 } }, additionalProperties: false },
  outputSchema: { type: 'object', properties: { events: { type: 'array', items: { type: 'object' } }, cursor: { type: ['string', 'null'] } }, required: ['events', 'cursor'], additionalProperties: false },
  classes: ['standard'], clauses: ['BASE-AGENT-010'], classify: () => [{ class: 'standard', facts: { measure: 1 } }],
  async run(args, ctx) { return { result: await listEvents(rt, { person: ctx.person, agent: ctx.agent, scopes: [...ctx.scopes], clientId: ctx.clientId }, args.after as string | undefined, Number(args.limit ?? 100)) } },
})
