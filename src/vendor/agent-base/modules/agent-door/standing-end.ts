import type { ToolDefinition } from './types.ts'

/** The last day a standing approval holds, as YYYY-MM-DD in UTC. It is kept in the mark of the yes that gave it, so a yes given before
 * end dates existed has none and goes on as it was. */
export type LastDay = string
const day = 86_400_000
const longest = 366
export const dayOf = (now: number): LastDay => new Date(now).toISOString().slice(0, 10)

/** What the owner may choose from: the day the tool proposes, first, and the others. Null for a kind without an end date. */
export function endChoices(tool: ToolDefinition | undefined, now: number): LastDay[] | null {
  const ends = tool?.standing?.ends
  return ends ? [ends.days, ...ends.choices.filter(days => days !== ends.days)].map(days => dayOf(now + days * day)) : null
}
/** The day he chose, or the proposed one when his answer names none. Null: no day, one that is over, or one too far away. */
export function chosenEnd(choices: LastDay[], value: unknown, now: number): LastDay | null {
  if (value === undefined) return choices[0]!
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value) || Number.isNaN(Date.parse(value)) || dayOf(Date.parse(value)) !== value) return null
  return value >= dayOf(now) && value <= dayOf(now + longest * day) ? value : null
}
/** Read beside a row of agent_door_standing_approvals. */
export const untilColumn = `(SELECT json_extract(yes.approvals,'$[#-1].until') FROM agent_door_approvals yes WHERE yes.id=granted_by_approval) AS until`
export const hasEnded = (row: { until?: LastDay | null }, now: number) => !!row.until && row.until < dayOf(now)
