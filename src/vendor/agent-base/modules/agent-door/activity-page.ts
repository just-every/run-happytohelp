import type { AuditRow } from './audit.ts'
import { escape, shell, time, zone } from './page-frame.ts'
import { actionName, activityOutcome } from './page-words.ts'
import { businessRole } from './people.ts'
import type { Person, Runtime } from './types.ts'

/** What agents did, for the owner. An agent that waits for work looks every minute or so, and those looks would bury what it did: the
 * dashboard lists what changed something, or was refused or asked for, and counts the looks. Every call stands on a page of its own. */
export const ACTIVITY_PAGE = '/agents/activity'
interface Call { sequence: number; row: string }
/** The dashboard goes back this many calls at most, so that a long history does not slow it down. */
const recentCalls = 5000, actsShown = 20, perPage = 50

function calls(rt: Runtime, rows: readonly Call[]): string {
  return `<ul class="stack">${rows.map(call => {
    const row = JSON.parse(call.row) as AuditRow, name = escape(actionName(rt, row.tool, row.resource))
    return `<li><p class="row-title">${row.approval ? `<a href="/agents/approvals/${escape(encodeURIComponent(row.approval.id))}">${name}</a>` : name}</p><p class="meta">${escape(row.tombstone ? 'Erased record' : row.agent.name)}${row.tombstone ? '' : ' for ' + escape(row.sponsor.name)} · ${escape(activityOutcome(row.decision, row.outcome, row.code))} · ${time(row.at)}</p></li>`
  }).join('')}</ul>`
}
const count = (value: number) => value.toLocaleString('en')

export async function recentActivity(rt: Runtime): Promise<string> {
  // A read that a person was asked about is an act: somebody decided it.
  const look = `json_extract(row,'$.tool') IN (SELECT value FROM json_each(?1)) AND json_extract(row,'$.approval') IS NULL`
  const near = `(SELECT sequence,at,row FROM agent_door_audit ORDER BY sequence DESC LIMIT ${recentCalls})`
  const reads = JSON.stringify(['resources/read', ...rt.tools.filter(tool => tool.readOnly).map(tool => tool.name)]), { db } = rt.options
  const [acts, looks] = await db.batch([
    db.prepare(`SELECT sequence,row FROM ${near} WHERE NOT (${look}) ORDER BY sequence DESC LIMIT ${actsShown}`).bind(reads),
    db.prepare(`SELECT count(*) AS total,count(*) FILTER(WHERE json_extract(row,'$.outcome') IN ('refused','failed')) AS refused,max(at) AS last,min(at) AS since FROM ${near} WHERE ${look}`).bind(reads),
  ])
  const done = acts.results as unknown as Call[], { total, refused, last, since } = looks.results[0] as { total: number; refused: number; last: string | null; since: string | null }
  const looked = total && last && since ? `<p class="meta" data-agent-looks="${total}">Agents also looked ${total === 1 ? `once, ${time(last)}` : `${count(total)} times since ${time(since)}, last ${time(last)}`}. Looking changes nothing.${refused ? ` Looks that did not work: ${count(refused)}.` : ''}</p>` : ''
  return `<section aria-labelledby="activity-title"><h2 id="activity-title">Recent activity</h2>${looked}${done.length ? calls(rt, done) : `<p class="muted">${total ? 'Agents have changed nothing yet.' : 'No agent activity yet.'}</p>`}${done.length || total ? `<p><a href="${ACTIVITY_PAGE}" data-all-activity>See every call</a></p>` : ''}</section>`
}

/** GET /agents/activity: every call, the newest first, looks included. A look for new work that found none left no row. */
export async function activityPage(rt: Runtime, request: Request, person: Person): Promise<Response> {
  const role = businessRole(rt.options.people, person), title = 'Every call'
  if (role !== 'owner' && role !== 'editor') return shell(rt, title, `<h1>${title}</h1><p>Only an owner or editor can see this.</p><a href="/agents">Open Agents</a>`, 403)
  const asked = Number(new URL(request.url).searchParams.get('before')), before = Number.isSafeInteger(asked) && asked > 0 ? asked : Number.MAX_SAFE_INTEGER
  const { results } = await rt.options.db.prepare('SELECT sequence,row FROM agent_door_audit WHERE sequence<? ORDER BY sequence DESC LIMIT ?').bind(before, perPage + 1).all<Call>(), rows = results.slice(0, perPage)
  const older = results.length > perPage ? `<p><a href="${ACTIVITY_PAGE}?before=${rows.at(-1)!.sequence}" data-older-activity>Older calls</a></p>` : ''
  return shell(rt, title, `<h1>${title}</h1><p class="lead">What agents asked of ${escape(rt.options.name)}, the newest first, with every look. An agent that asks for new work and finds none is not listed.</p><section aria-label="${title}">${rows.length ? calls(rt, rows) : '<p class="muted">No calls here.</p>'}${older}</section><p><a href="/agents">Open Agents</a></p>${zone}`)
}
