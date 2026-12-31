import { workStatus } from './activity.ts'
import type { AuditRow } from './audit.ts'
import { usesEffects } from './effect-admission.ts'
import { connectionName, onlyThisComputer } from './own-key-connection.ts'
import { ownKeyScript } from './own-key-script.ts'
import { KEY_DAYS, KEY_NAME_LENGTH, offeredScopes, OWN_KEYS_API, ownKeys, type KeyAccess, type KeyState } from './own-keys.ts'
import { action, askForProof, escape, shell, time, zone } from './page-frame.ts'
import { actionName, policyAnswer } from './page-words.ts'
import { businessRole } from './people.ts'
import { personProven } from './person-proof.ts'
import { policyRefusal, policyState } from './policy-store.ts'
import { activeStanding, standingApplies } from './standing.ts'
import type { Person, PolicyState, Runtime, ToolDefinition } from './types.ts'

type OwnKey = Awaited<ReturnType<typeof ownKeys>>[number]
/** What the app shows in place of the form while this session cannot make a key. */
export interface KeyGate { html: string; script: string }
const TITLE = 'Your own agent'
const accessWords: Record<KeyAccess, string> = { look: 'Look only', work: 'Look and work', ask: 'Look, work and ask' }
const stateWords: Record<KeyState, string> = {
  active: 'Can call', stopped: 'Stopped', expired: 'Ended: its end date passed',
  access_ended: 'Ended: the access of the person who made it changed', not_offered: 'Ended: this app no longer offers this access',
}

/** What each choice opens, and what the agent policy says today about every action that changes something. */
async function opens(rt: Runtime, state: PolicyState, access: KeyAccess): Promise<string> {
  const scopes = offeredScopes(rt.options.ownKeys!, access)
  const tools = rt.tools.filter(tool => tool.exposure !== 'invoke' && scopes.includes(tool.scope))
  // A key is a new agent, so a rule for one agent says nothing about it.
  const document = state.document && { ...state.document, rules: state.document.rules.filter(rule => rule.agent === undefined) }
  // What only `ask` opens is there to ask for, until a rule of the owner's names what leaves the company and lets it go.
  const lets = !rt.options.trust && !!document?.rules.some(rule => rule.class === 'external') && policyAnswer(document, 'external').startsWith('Allow')
  const asked = (tool: ToolDefinition) => !lets && tool.classes.includes('external') && rt.options.ownKeys!.ask?.includes(tool.scope)
  const said = (tool: ToolDefinition) => [...new Set(tool.classes.map(cls => document ? policyAnswer(document, cls) : 'Not answered'))]
  // With a Business, a kind of customer send that the policy lets run still waits for the owner's first yes to that kind.
  const firstWaits = async (tool: ToolDefinition) => (await Promise.all(Object.keys(tool.standing?.words ?? {}).map(async surface => !!state.business
    && standingApplies(tool, surface, document, { result: 'autonomous', classes: [] }, { seed: rt.options.policySeed ?? rt.options.seed })
    && !await activeStanding(rt, surface, state.business, rt.options.trust!.installationId)))).some(Boolean)
  const lines = await Promise.all(tools.map(async tool => {
    if (tool.readOnly) return { title: tool.title }
    const texts = said(tool)
    if (asked(tool) && texts.every(text => text.startsWith('Allow') || text === 'Ask first')) return { title: `${tool.title}: waits for your yes each time` }
    return { title: tool.title, texts, asks: texts.every(text => text.startsWith('Allow')) && await firstWaits(tool) }
  }))
  const unasked = lines.flatMap(({ title, texts, asks }) => !texts || !texts.every(text => text.startsWith('Allow')) ? []
    : title + (asks || texts.some(text => text.endsWith('exceptions')) ? ' (not in every case)' : ''))
  return `${unasked.length ? `<p class="meta" data-own-key-unasked>Your policy now allows these without asking you: ${escape(unasked.join(', '))}.</p>` : ''}<details><summary>What this opens</summary><ul class="items">${lines.map(({ title, texts, asks }) => `<li>${escape(title)}${texts ? `: ${escape(texts.join(' or '))}${asks ? '. The first that sends something out waits for your yes' : ''}` : ''}</li>`).join('')}</ul></details>`
}

async function makeForm(rt: Runtime, state: PolicyState): Promise<string> {
  const opened = Object.fromEntries(await Promise.all((['look', 'work', 'ask'] as const).map(async access => [access, await opens(rt, state, access)]))) as Record<KeyAccess, string>
  const choice = (access: KeyAccess, help: string) => `<label class="choice"><input type="radio" name="access" value="${access}"${access === 'look' ? ' checked' : ''} aria-describedby="access-${access}"> ${accessWords[access]}</label><div id="access-${access}"><p class="meta">${help}</p></div>${opened[access]}`
  return `<section aria-labelledby="make-title" data-own-key-make><h2 id="make-title">Make a key</h2><form action="${OWN_KEYS_API}" method="post" data-own-key-form>
<div class="field"><label for="key-name">Name of the agent</label><p id="key-name-help" class="meta">You see this name beside everything it does.</p><input id="key-name" name="name" required maxlength="${KEY_NAME_LENGTH}" autocomplete="off" aria-describedby="key-name-help"></div>
<fieldset class="field"><legend>What may it do?</legend>${choice('look', 'It reads. It cannot change anything.')}${offeredScopes(rt.options.ownKeys!, 'work').length ? choice('work', 'It can save drafts and do internal work. You send replies yourself. Your <a href="/agents#policy-title">agent policy</a> decides which changes wait for your yes. A key never gives that yes.') : ''}${offeredScopes(rt.options.ownKeys!, 'ask').length ? choice('ask', 'It can also send replies to customers here and in a connected help desk. ' + (rt.options.trust ? 'Each reply needs your approval and must follow your Business policy.' : 'With <strong>Ask first</strong>, you review each reply on <a href="/agents">Agents</a>. A rule you save for sending outside can let replies go without asking.')) : ''}</fieldset>
<div class="field"><label for="key-days">How long does it work?</label><select id="key-days" name="days">${KEY_DAYS.map(days => `<option value="${days}"${days === 30 ? ' selected' : ''}>${days} days</option>`).join('')}</select></div>
<p class="field"><button type="submit">Make key</button></p></form></section>`
}

/** Filled by the page script from the one answer that carries the key. The server never writes it into a page. */
function handOver(rt: Runtime): string {
  const part = (id: string, label: string, help = '') => `<div class="field"><h3 id="${id}-label">${label}</h3>${help ? `<p class="meta">${help}</p>` : ''}<pre id="${id}" class="words" tabindex="0" role="region" aria-labelledby="${id}-label"></pre><button type="button" class="secondary" data-copy="${id}" aria-describedby="${id}-label">Copy</button></div>`
  const claude = 'Run the whole block below in Bash or zsh. Wait for “Paste key (hidden)”, then copy the <strong>Key</strong> above, paste it there and press Enter. Nothing shows as you paste. Never paste the key at a shell prompt.'
  return `<section aria-labelledby="made-title" data-own-key-made hidden><h2 id="made-title" tabindex="-1">Your key is ready</h2>
<p><strong>This key is shown only this once.</strong> Give it to your agent now. Whoever holds it can do what it opens, so keep it out of chats and shared files.</p><p data-key-ends></p>
${onlyThisComputer(rt.options.origin) ? '<p class="notice" data-this-computer>This address works only on this computer, while the app is running. Your agent must run here too.</p>' : ''}
${part('key-address', 'Address')}${part('key-token', 'Key', 'The agent sends it as a bearer token.')}
${part('key-claude-code', 'Claude Code', claude)}
<p>Run <code>claude mcp list</code> to check the connection. Claude Code saves the key in plain text in your user settings for later sessions. If it cannot read JSON from standard input, update Claude Code and run the block again.</p>
<p class="meta">Replacing a key? After saving, find the old connection name under Keys. For a connection made before 0.4.156, check <code>claude mcp list</code> for <code>${escape(rt.options.seed)}</code> instead. Stop the old key here and run <code>claude mcp remove --scope user NAME</code> with that name.</p>
${part('key-codex', 'Codex', 'Add this to ~/.codex/config.toml. If this key replaces another, delete the lines of the old one.')}
<p class="field"><button type="button" data-own-key-done>I have saved it</button></p></section>`
}

/** A key keeps the access it was made with. What a new one of the same choice would open besides, by the titles of its tools. */
function newer(rt: Runtime, key: OwnKey): string {
  const missing = offeredScopes(rt.options.ownKeys!, key.access).filter(scope => !key.scopes.includes(scope))
  const titles = rt.tools.filter(tool => tool.exposure !== 'invoke' && missing.includes(tool.scope)).map(tool => tool.title)
  return key.state === 'active' && titles.length ? `<p class="notice" data-own-key-older>This key was made before a newer version of this app. It goes on as before and does not open: ${escape(titles.join(', '))}. For that, make a new key, give it to your agent and stop this one.</p>` : ''
}

function keyItem(rt: Runtime, key: OwnKey, person: Person, needsAnswers: boolean): string {
  const row: AuditRow | null = key.last && JSON.parse(key.last.row)
  const link = row?.approval ? `<a href="/agents/approvals/${escape(encodeURIComponent(row.approval.id))}">${escape(actionName(rt, row.tool, row.resource))}</a>` : row && escape(actionName(rt, row.tool, row.resource))
  const maker = key.made_by.id === person.id ? '' : ` by ${escape(key.made_by.name ?? 'someone no longer here')}`
  const live = key.state === 'active' || key.state === 'access_ended' || key.state === 'not_offered'
  return `<li data-own-key="${escape(key.id)}" data-own-key-state="${key.state}"><p class="row-title">${escape(key.name)} <span class="tag">${accessWords[key.access]}</span></p>
<p class="meta">Connection name <code>${escape(connectionName(rt.options.seed, key.id))}</code></p>
<p class="meta">${needsAnswers && key.state === 'active' ? 'Waiting for your answers' : stateWords[key.state]}${key.stopped_at ? ` ${time(key.stopped_at)}` : ''} · made ${time(key.made_at)}${maker}${key.state === 'stopped' ? '' : ` · end date ${time(key.ends_at)}`}</p>${newer(rt, key)}
<p class="meta" data-own-key-used>${key.last_used_at ? `Last used ${time(key.last_used_at)}` : 'Not used yet'}</p>
${row && link ? `<p data-own-key-last>Last action: ${link} <span class="meta">${escape(workStatus(rt, key.last!, row))} · ${time(row.at)}</span></p>` : ''}
${live ? action(`/agents/api/agents/${encodeURIComponent(key.agent)}/revoke`, 'Stop', `data-own-key-stop aria-label="Stop ${escape(key.name)}"`) : ''}</li>`
}

function keyList(rt: Runtime, keys: OwnKey[], person: Person, needsAnswers: boolean): string {
  const items = (list: OwnKey[]) => `<ul class="stack">${list.map(key => keyItem(rt, key, person, needsAnswers)).join('')}</ul>`
  const active = keys.filter(key => key.state === 'active'), ended = keys.filter(key => key.state !== 'active')
  return `<section aria-labelledby="keys-title"><h2 id="keys-title">Keys</h2>${keys.length ? `<p class="meta">Connections set up before 0.4.156 used <code>${escape(rt.options.seed)}</code> instead of the names below. Check your client before removing one.</p>` : ''}${active.length ? `<p class="meta">Stop ends a key at once. Its next call is refused, and what it asked for can no longer run.</p>${items(active)}` : '<p class="muted">No key works now.</p>'}${ended.length ? `<details data-own-keys-ended><summary>Ended keys: ${ended.length}</summary>${items(ended)}</details>` : ''}</section>`
}

/** A Business that signs its agents' work by its effects admits only what it signed itself. */
const signedOnly = '<p class="notice" data-own-keys-signed>Your Business signs what each agent may do here, so a key made on this page cannot call. Let agents in from your Business.</p>'

/** GET /agents/keys: the owner lets an agent in, sees what it did last and stops it. */
export async function ownKeysPage(rt: Runtime, request: Request, person: Person, gate: KeyGate | null = null): Promise<Response> {
  if (businessRole(rt.options.people, person) !== 'owner') return shell(rt, TITLE, `<h1>${TITLE}</h1><p>Only an owner can let an agent in.</p><a href="/agents">Open Agents</a>`, 403)
  const [state, keys, proven] = await Promise.all([policyState(rt), ownKeys(rt), personProven(rt, request)])
  const refusal = policyRefusal(rt, state), signed = usesEffects(state), open = !signed && !gate && proven
  const needsAnswers = refusal?.code === 'policy_unset' && !rt.options.trust && !state.document
  const waits = needsAnswers
    ? '<p class="notice" data-own-keys-wait="policy_unset">Your agent sees no tools until you save the answers under Agents. The answers are filled in and ask you before sending anything to a customer. <a href="/agents#policy-title">Open Agents</a>, review them and choose <strong>Save policy</strong>.</p>'
    : refusal && `<p class="notice" data-own-keys-wait="${refusal.code}">${refusal.code === 'agents_paused' ? 'Agents are paused, so no key can call until you resume them.' : 'The agent policy is not complete, so some calls are refused.'} <a href="/agents">Open Agents</a></p>`
  const make = signed ? signedOnly : gate ? gate.html : proven ? handOver(rt) + await makeForm(rt, state) : await askForProof(rt, 'make a key')
  return shell(rt, TITLE, `<h1>${TITLE}</h1><p class="lead">Make a key, give it to an agent you run, such as Claude Code or Codex, and stop it when you like. It works under the same rules as every other agent here.</p>${signed ? '' : waits ?? ''}${make}${keyList(rt, keys, person, needsAnswers)}<p><a href="/agents">Open Agents</a></p>${zone}`, 200, false, open ? ownKeyScript : signed ? '' : gate?.script ?? '')
}
