import type { ApprovalMark, ApprovalRecord, SavedApproval } from '../../vendor/agent-base/modules/agent-door/approvals'
import { settled } from '../../vendor/agent-base/modules/agent-door/interrupted'
import { decidePolicy, usage, usageToday } from '../../vendor/agent-base/modules/agent-door/audit'
import { givenYes } from './given-yes'
import { askingRule, askOf, businessRequest, BUSINESS_REQUEST_TOOL, soleOwner } from './today-request'
import { heldNow, type HeldNow } from './owner-today'
import { reportedState } from './press-state'
import { FACT_CHANGED } from './facts-told'
import { ASKED_NOT } from './reply-refusals'
import { asksOwner } from './ask-owner'
import { runtime } from './reply-permission'
import { REPLY_TOOL } from '../../platform/agent-message-tools'
import type { Env } from '../../platform/env'
import { businessRunning } from '../../vendor/agent-base/modules/agent-door/business-state'
import { companyDecision, restrictDecision } from '../../vendor/agent-base/modules/agent-door/company-policy'
import { usesEffects } from '../../vendor/agent-base/modules/agent-door/effect-admission'
import { verifyJws } from '../../vendor/agent-base/modules/agent-door/credentials'
import { ToolRefusal } from '../../vendor/agent-base/modules/agent-door/errors'
import { eventsTool } from '../../vendor/agent-base/modules/agent-door/events'
import { classify, context, digest, livePrincipal, sameFacts, selfEscalation, summary } from '../../vendor/agent-base/modules/agent-door/execution'
import { POLICY_CHANGE_HEADER } from '../../vendor/agent-base/modules/agent-door/native-approval-wire'
import { nativeProjection, type NativeLookup, type NativeRecord } from '../../vendor/agent-base/modules/agent-door/native-approval-record'
import { matchesRef } from '../../vendor/agent-base/modules/agent-door/people'
import { savedPrincipal } from '../../vendor/agent-base/modules/agent-door/principal'
import { canonical, document_sha256 } from '../../vendor/agent-base/modules/agent-door/policy/document'
import { policyState } from '../../vendor/agent-base/modules/agent-door/policy-store'
import { registry } from '../../vendor/agent-base/modules/agent-door/registry'
import { yesUnder } from '../../vendor/agent-base/modules/agent-door/standing'
import { nativeTarget } from '../../vendor/agent-base/modules/agent-door/target'
import type { AgentDoorOptions, Person, PolicyState, Runtime } from '../../vendor/agent-base/modules/agent-door/types'

/** The tool's own refusals that end the request, with a changed fact in `tells` and a customer who asked not to be written to. A record that moves during the read is no such one:
 * the next read finds it settled. */
const FINAL = ['ticket_closed_followup_required', 'followup_exists', 'reply_already_sent', 'reply_unconfirmed']

/** Whether a yes would carry the request out now, found as the yes itself finds it (approval-execution.ts): the same act on the same
 * words under the policy in force. `ended`: it can no longer do that. Null: nothing can be said now, and the request keeps waiting. */
async function waiting(env: Env, rt: Runtime, saved: SavedApproval, state: PolicyState, owner: Person): Promise<HeldNow | 'ended' | null> {
  if (usesEffects(state)) return 'ended'
  const principal = await livePrincipal(rt, savedPrincipal({ ...saved.principal, operationId: saved.principal.operationId ?? saved.decision_id, idempotencyKey: saved.key }, saved.door))
  if (!principal || saved.principal.scopes.some(scope => !principal.scopes.includes(scope))) return null
  const held = await heldNow(env, rt, saved)
  if (!held) return 'ended'
  const { tool, companyPolicy } = held, at: Runtime = { ...rt, options: { ...rt.options, companyPolicy } }
  if (tool.scope && !principal.scopes.includes(tool.scope)) return null
  try {
    const ctx = context(at, principal, saved.door, []), target = await nativeTarget(tool, saved.args, ctx)
    const authority = typeof tool.authority === 'function' ? await tool.authority(saved.args, ctx) : null
    if (tool.widens === false && authority?.widens || selfEscalation(authority, principal)) return 'ended'
    if (tool.revision && saved.expected_revision !== undefined && await tool.revision(saved.args, ctx) !== saved.expected_revision) return 'ended'
    const classes = await classify(tool, saved.args, ctx), used = await usage(at, state.document!, principal)
    const over = async (usageOf: Parameters<typeof decidePolicy>[1]['usageToday']) => {
      const policy = decidePolicy(at, { document: state.document, revision: state.revision, usageToday: usageOf,
        call: { specialist: principal.agent.specialist ?? null, agent: principal.agent.id, classes } })
      const company = ['blocked', 'unset'].includes(policy.result) ? undefined : await companyDecision(at, saved.tool, saved.args, classes, target, policy, ctx)
      return (await yesUnder(at, saved, tool, state.document, restrictDecision(policy, company), ref => matchesRef(at, owner, principal.person.id, ref), company)).over ||
        canonical(company ?? null) !== canonical(saved.evidence.company_policy ?? null)
    }
    // A daily limit that is used up lets a yes through again tomorrow.
    if (await over(usageToday(used))) return await over(() => 0) ? 'ended' : null
    const company_policy = saved.evidence.company_policy
    const shown = { ...await summary(tool, saved.args, ctx, target), ...(company_policy ? { company_policy } : {}) }
    return sameFacts(saved.classes, classes) && await digest(shown) === saved.summary_sha256 ? held : 'ended'
  } catch (cause) {
    if (!(cause instanceof ToolRefusal)) throw cause
    // Only a reply that waits for its own yes outlasts a new message on its ticket. Other words, and an article, are bound to the record as it was read.
    const outlasts = saved.tool === REPLY_TOOL && asksOwner(saved.tool, saved.args)
    return FINAL.includes(cause.code) || cause.code === 'revision_conflict' && !outlasts || [FACT_CHANGED, ASKED_NOT].includes(String(cause.details?.reason)) ? 'ended' : null
  }
}

const running = async (rt: Runtime, state: PolicyState, business: string) => state.business === business && !state.paused && !state.localPaused &&
  !!state.document && !!state.revision && state.seq !== null && !!state.expires && rt.now() < state.expires && await businessRunning(rt.options.people)

/** Whether a marked reply that nobody answered can no longer be sent by a yes. It has left the owner's Today, so the manager may ask
 * afresh. */
export async function markedIsOver(env: Env, origin: string, saved: SavedApproval): Promise<boolean> {
  // One bound to a reviewed effect plan is judged by that plan, not here.
  if (saved.evidence.effect) return false
  const { rt } = runtime(env, origin), state = await policyState(rt), owner = await soleOwner(rt, saved)
  return !!owner && await running(rt, state, saved.principal.grant!.business) && await waiting(env, rt, saved, state, owner) === 'ended'
}

/** One request that covers itself alone, or how it ended: a marked reply, also where a lasting yes covers other replies, and a call
 * the company's own policy holds. It is for the owner's Business, and for the access that made it. */
export async function readHeld(env: Env, rt: Runtime, record: NativeRecord, lookup: NativeLookup) {
  const { id, saved, grant } = record, manager = 'principal' in lookup
  const owned = !manager && lookup.ownerAuthority === true, follows = !manager && lookup.policyChange === true
  const state = await policyState(rt), owner = await soleOwner(rt, saved)
  if (!owner || !await running(rt, state, grant.business)) return null
  const ended = record.state === 'expired' || record.state === 'pending' && rt.now() >= Date.parse(saved.expires_at)
  const open = record.state === 'pending' && !ended
  if (open && !follows && state.revision !== saved.revision) return null
  const held = open ? await waiting(env, rt, saved, state, owner) : 'ended'
  if (!held) return null
  // Nothing moved while it was judged.
  const now = rt.now(), { seq } = await policyState(rt)
  const row = await rt.options.db.prepare('SELECT state,result FROM agent_door_approvals WHERE id=? AND version=? AND state=?')
    .bind(id, record.version, record.state).first<{state:string;result:string|null}>()
  if (seq !== state.seq || !row) return null
  const lease = state.expires!, actBy = Math.min(Date.parse(saved.expires_at), lease, owned ? Infinity : grant.expires * 1000)
  if (now >= (held === 'ended' ? lease : actBy)) return null
  const request = manager ? await businessRequest(rt, id, saved) : null
  return { ...nativeProjection(record, { nativeOwner: owner.id, effect: saved.digest, now, lease, actBy, ownerResponse: owned, manager, ended: ended || open && held === 'ended',
    decidedUnder: follows ? { catalogue: state.document!.catalogue, revision: state.revision!, sequence: state.seq!, digest: await document_sha256(state.document!) } : undefined }),
    ...(manager ? {} : { standing: false }), ...(request ? { business_request: { tool: BUSINESS_REQUEST_TOOL, arguments: request } } : {}),
    ...(owned && (!open || ended) ? {state:reportedState(row, record.state, saved.expires_at, now)} : {}),
    ...(!manager && lookup.describe ? { classes: saved.classes, ...(held === 'ended' ? {} : { ask: askOf(held.tool.title, held.words) }) } : {}) }
}

const TODAY_HEADER = 'Rer-Business-Today'
// EE needs the name and measured classes to keep Review available. A header alone does not entitle
// its bearer to the words, the customer or the unabridged owner preview.
const titleOnly = (title: string) => ({ title: title.slice(0,120), more: true })
/** A request that the company's own policy holds. The shared lookup (native-approval-record.ts) finds a request only by an effect plan, a
 * first ask of a kind or a company rule, so it answers that this one is not there. */
export async function policyRecord(rt: Runtime, { approval, decision, manager, business, owner }: Record<string, unknown>): Promise<NativeRecord | null> {
  const read = () => rt.options.db.prepare(`SELECT p.id,p.version,p.state,p.saved,p.approvals,p.result FROM agent_door_approvals p
    JOIN agent_door_audit a ON a.id=json_extract(p.saved,'$.decision_id') WHERE p.id=? AND a.id=? AND a.agent=?
    AND json_extract(a.row,'$.approval.id')=p.id AND json_extract(a.row,'$.outcome')='pending' AND json_extract(a.row,'$.decision')='approval'
    AND json_extract(a.row,'$.tombstone') IS NULL AND json_extract(p.saved,'$.tombstone') IS NULL`)
    .bind(approval, decision, manager).first<ApprovalRecord>()
  let row = await read()
  if (row && await settled(rt, row) !== row) row = await read()
  if (!row) return null
  const saved: SavedApproval = JSON.parse(row.saved), { principal, evidence } = saved, { grant } = principal, rule = askingRule(saved)
  if (saved.standing || evidence.effect || evidence.company_policy || saved.door !== 'mcp' || principal.source !== 'business' || !rule || !grant ||
    principal.agent.id !== manager || grant.business !== business || grant.subject !== owner || grant.installation !== rt.options.trust!.installationId) return null
  return { ...row, saved, grant, rule, answered: (JSON.parse(row.approvals) as ApprovalMark[]).map(mark => Date.parse(mark.at)), named: 'person:' + grant.subject, held: true }
}

/** What the shared door's signed read leaves out of the owner's Today: a call the company's policy holds, and the words of a first ask.
 * The door has verified the pull whenever it answers with a request, or says that there is none. */
export async function todayRead(env: Env, options: AgentDoorOptions, asked: Request, response: Response): Promise<Response> {
  const describe = asked.headers.get(TODAY_HEADER) === 'v1', answer = await response.clone().json() as { code?: string; approval?: string; state?: string; tool?: string; standing?: boolean }
  if (response.ok) {
    if (answer.approval && answer.state && answer.state !== 'pending') {
      const row = await env.DB.prepare("SELECT state,result,json_extract(saved,'$.expires_at') expires FROM agent_door_approvals WHERE id=?")
        .bind(answer.approval).first<{state:string;result:string|null;expires:string}>()
      if (row) {
        answer.state = reportedState(row, answer.state, row.expires, (options.now ?? Date.now)())
        response = Response.json(answer, response)
      }
    }
    if (answer.standing && options.tools.find(tool => tool.name === answer.tool)?.standing?.once) {
      answer.standing = false
      response = Response.json(answer, response)
    }
    if (!describe) return response
    if ('ask' in answer && answer.ask) return Response.json({ ...answer, ask: titleOnly((answer.ask as {title:string}).title) }, response)
    if ('classes' in answer) return response
    const row = await env.DB.prepare('SELECT saved FROM agent_door_approvals WHERE id=?').bind(answer.approval).first<{ saved: string }>()
    const saved = JSON.parse(row!.saved) as SavedApproval, tool = options.tools.find(item => item.name === saved.tool)
    if (!saved.standing || saved.evidence.effect || !tool) return response
    // As in the owner's own read (press-review.ts): once he said yes to the kind on another request, a yes to this one covers its words alone.
    const rt: Runtime = { options, tools: options.tools, now: options.now ?? Date.now }
    if (answer.state === 'pending' && answer.standing && await givenYes(rt, saved)) answer.standing = false
    return Response.json({ ...answer, classes: saved.classes, ...(answer.state === 'pending' ? { ask: titleOnly(tool.title) } : {}) }, response)
  }
  if (response.status !== 404 || answer.code !== 'native_approval_unavailable') return response
  const { pull } = await asked.json() as { pull: string }, claims = await verifyJws(pull, 'rer-native-approval-read+jwt', options.trust!.publicKeys)
  const rt: Runtime = { options, tools: registry(options), now: options.now ?? Date.now }
  rt.tools.push(eventsTool(rt))
  const record = claims && await policyRecord(rt, claims)
  // As in the shared read: while a yes is being carried out there is nothing to say.
  const read = record && record.state !== 'executing' && await readHeld(env, rt, record, { manager: record.saved.principal.agent.id, business: record.grant.business, owner: record.grant.subject,
    approval: record.id, decision: record.saved.decision_id, ownerAuthority: asked.headers.get('Rer-Native-Approval-Owner-Authority') === 'v1',
    policyChange: asked.headers.get(POLICY_CHANGE_HEADER) === 'v1', describe })
  return read && rt.now() / 1000 < Number(claims!.exp) ? Response.json({ ...read, ...(read.ask ? {ask:titleOnly(read.ask.title)} : {}), jti: claims!.jti }, { headers: response.headers }) : response
}
