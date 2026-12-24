import { returnedUnused } from './interrupted.ts'
import type { Decision, PolicyCall } from './policy/decide.ts'
import { scopeFields, type ApproverRef, type PolicyDocument, type Rule } from './policy/document.ts'
import type { ClassId } from './policy/catalogue.ts'
import type { EffectGuard } from './effect-types.ts'
import type { ClassAndFacts, CompanyPolicyDecision, Person, PolicyState, Principal, Runtime, ToolContext, ToolDefinition } from './types.ts'
import type { SavedApproval } from './approvals.ts'
import { dayOf, hasEnded, untilColumn, type LastDay } from './standing-end.ts'
import { digest } from './execution.ts'
import { decidePolicy } from './audit.ts'
import { matchesRef } from './people.ts'
import { CATALOGUE } from './policy/catalogue.ts'
import { policyState } from './policy-store.ts'
import { businessRunning } from './business-state.ts'

/**
 * The tool's own hold on a customer-reaching kind. When the owner's policy would let his manager's call run, the
 * first call of a kind the tool declares in `standing` waits for his yes on the exact words. His yes sends it and
 * writes one standing row in the same batch as his approval mark; later calls of the kind send while the row is
 * active; his take-back revokes it. A policy rule that names customer sends and lets them go is his yes already. A cap or
 * review of its own on such a rule, an approval rule, a block or a company hold is stricter, so it keeps deciding and the
 * hold stays out of its way. A cap or review in a rule for all classes (`*`) says nothing about customer sends: it applies
 * as well as the hold, not instead of it. The row lives in the tool's database, so a tool update
 * leaves it standing.
 */
export interface StandingKind { surface: string; owner: string; rule: string; classes: ClassId[]; fingerprint: string }
export interface StandingRow {
  id: string; business: string; installation: string; owner: string; native_owner: string; surface: string
  rule: string; classes: string; granted_at: string; granted_by_approval: string; until?: LastDay | null
}

/** The hold's rule id in decisions, approval reads and rows: no policy rule asked, the tool did. Business's Today matches it. */
export const STANDING_RULE = 'ask-customer-send'
const limits = ['max', 'max_per_day', 'counterparty', 'direction'] as const
/** The class a customer send carries under the /1 catalogue; Business's Today weighs only its rules and `*`. */
const SENDS = 'external'
/** Who is calling, as far as it is known: a rule scoped to another seed, specialist or agent cannot decide the call. */
export type StandingCall = Pick<PolicyCall, 'seed'> & Partial<Pick<PolicyCall, 'specialist' | 'agent'>>
export const standingCall = (rt: Runtime, principal: Principal): StandingCall =>
  ({ seed: rt.options.policySeed ?? rt.options.seed, specialist: principal.agent.specialist ?? null, agent: principal.agent.id })
const reaches = (rule: Rule, call: StandingCall) => (['seed', 'specialist', 'agent'] as const)
  .every(key => rule[key] === undefined || call[key] === undefined || rule[key] === call[key])

/** The owner already answered for customer sends: a rule that names their class, and not only `*`, lets this call run. A
 * rule for one seed, specialist or agent answers for that one alone. */
const answersSends = (document: PolicyDocument, call: StandingCall) => document.rules.some(rule => rule.class === SENDS && rule.do === 'autonomous' &&
  (['seed', 'specialist', 'agent'] as const).every(key => rule[key] === undefined || rule[key] === call[key]))

/** The one eligibility predicate, used at the call, the first send and the signed read: the policy lets the call run, at once
 * or with a review, no customer-send rule that reaches this call says so itself or carries a cap, counterparty, direction or
 * review, and no company hold. Business's Today asks under the same rule (firstSendStands) but also weighs the limits of
 * `*` and every other seed's rules, so the tool asks whenever Today would. */
export function standingApplies(tool: ToolDefinition | undefined, surface: string | null, document: PolicyDocument | null,
  decision: Pick<Decision, 'result' | 'classes'>, call: StandingCall, company?: CompanyPolicyDecision | null): boolean {
  return mayStand(tool, surface, document, decision, call, company) && !answersSends(document!, call)
}
/** Whether nothing stricter than a plain yes of this kind is in force: what a request already waiting needs to go on. */
function mayStand(tool: ToolDefinition | undefined, surface: string | null, document: PolicyDocument | null,
  decision: Pick<Decision, 'result' | 'classes'>, call: StandingCall, company?: CompanyPolicyDecision | null): boolean {
  if (!surface || !tool?.standing || !Object.hasOwn(tool.standing.words, surface) || !document || company && company.decision !== 'allow') return false
  if (decision.result !== 'autonomous' && decision.result !== 'review') return false
  return !document.rules.some(rule => rule.class === SENDS && reaches(rule, call) && (rule.do === 'review' || limits.some(field => rule[field] !== undefined)))
}

/** Whether an approver named by the policy in force is who the request already asks: the same ref, or one person under both. */
export async function sameApprover(rt: Runtime, asked: string[], sponsor: string, ref: string): Promise<boolean> {
  if (asked.includes(ref)) return true
  const { people } = rt.options
  const who = (name: string) => name.startsWith('person:') ? people.sponsor({ sub: name.slice(7) }) : name === 'sponsor' ? people.person(sponsor) : null
  for (const item of asked) {
    // Only the owner's role has one holder, so it also stands for the person the policy names.
    const person = await who(item) ?? (item === 'role:owner' ? await who(ref) : null)
    if (person && await matchesRef(rt, person, sponsor, item) && await matchesRef(rt, person, sponsor, ref)) return true
  }
  return false
}

/**
 * What a yes to a /1 request already waiting does under the policy in force. A new policy number alone ends nothing: the
 * yes counts while that policy lets the call run or asks nobody but the people who give it. `over` says why it does not.
 * A first ask is stricter, as when it was opened: it ends with a limit or review on customer sends, a company hold or any
 * approver beside the owner, and his yes keeps the kind `standing` only where the policy would let the next call run by itself.
 */
export async function yesUnder(rt: Runtime, saved: Pick<SavedApproval, 'standing' | 'principal'>, tool: ToolDefinition | undefined, document: PolicyDocument | null,
  decision: Decision, asksThem: (ref: string) => Promise<boolean>, company?: CompanyPolicyDecision | null): Promise<{ standing: boolean; over?: string }> {
  const over = (code: string) => ({ standing: false, over: code })
  if (document?.catalogue !== CATALOGUE) return over('policy_changed')
  if (decision.result === 'blocked') return over('policy_blocked')
  if (decision.result === 'unset') return over('policy_unset')
  const call = standingCall(rt, saved.principal)
  if (decision.result === 'review' && !(saved.standing && standingApplies(tool, saved.standing.surface, document, decision, call, company))) return over('review_required')
  const refs = decision.result === 'approval' ? decision.approvers ?? [] : []
  for (const ref of refs) if (!await asksThem(ref)) return over('approver_changed')
  if (!saved.standing) return { standing: false }
  if (refs.length && tool?.standing?.standsOnly) return over('approval_evidence_changed')
  // His own ask each time is weighed by the same limits as a call his policy lets run.
  const open = { ...decision, result: 'autonomous' as const }
  if (refs.length > 1 || refs[0] === 'sponsor' || !mayStand(tool, saved.standing.surface, document, open, call, company)) return over('policy_limited')
  // Where a rule names customer sends and lets them go, it answers every later one: this yes covers these words only.
  return { standing: !refs.length && !answersSends(document, call) }
}

/**
 * Under a reviewed /2 document his own policy asks him for each customer-send plan. His yes to the first plan of a kind
 * stands for the kind when that ask is his alone and unscoped, every other class runs on its own, and no cap, review or
 * company hold decides it.
 */
export function effectStanding(tool: ToolDefinition | undefined, surface: string, document: PolicyDocument | null,
  decision: Pick<Decision, 'result' | 'classes' | 'approvers'>, owner: string | undefined, adopted: readonly string[] | undefined,
  company?: CompanyPolicyDecision | null): Omit<StandingKind, 'fingerprint'> | null {
  if (!tool?.standing || !Object.hasOwn(tool.standing.words, surface) || !tool.effectPolicy?.surfaces.includes(surface) ||
      !document || !owner || !adopted?.includes(surface) || company && company.decision !== 'allow') return null
  const named = 'person:' + owner
  if (decision.result !== 'approval' || decision.approvers?.length !== 1 || decision.approvers[0] !== named) return null
  const classes = decision.classes.map(item => item.class)
  let ask: Rule | undefined
  for (const item of decision.classes) {
    if (item.class !== 'customer-send') { if (item.do !== 'autonomous') return null; continue }
    ask = document.rules.find(rule => rule.id === item.rule)
    if (item.do !== 'approval' || !ask || ask.class !== 'customer-send' || ask.do !== 'approval' ||
        scopeFields.some(field => ask![field] !== undefined) || ask.approver?.length !== 1 || ask.approver[0] !== named) return null
  }
  if (!ask || document.rules.some(rule => (rule.class === '*' || classes.includes(rule.class as ClassId)) &&
      limits.some(field => rule[field] !== undefined))) return null
  return { surface, owner, rule: ask.id, classes: [...classes].sort() }
}

/** The kind this call sends, while the installation answers to a Business. Local installations keep their own policy. */
export async function callKind(rt: Runtime, tool: ToolDefinition, args: Record<string, unknown>, ctx: ToolContext, classes: ClassAndFacts[]) {
  return tool.standing && rt.options.trust ? await tool.standing.kind(args, ctx, classes) : null
}

/** The exact action his first yes covers: the tool, its arguments and the native facts, bound into the summary digest. */
export const firstSendFingerprint = (tool: string, args: Record<string, unknown>, classes: ClassAndFacts[], surface: string) =>
  digest({ tool, arguments: args, classes: [...classes].sort((a, b) => a.class.localeCompare(b.class)), surface })

/** The Business owner the hold asks. A manager acting for the owner names him; otherwise the owner role answers. */
export async function standingOwner(rt: Runtime, principal: Principal) {
  const member = await rt.options.people.businessMember?.(principal.person)
  return member?.role === 'owner' ? { ref: `person:${member.id}` as ApproverRef, owner: member.id } : { ref: 'role:owner' as ApproverRef, owner: '' }
}

/** His policy let the call run, at once or with a review; the tool holds the first of the kind for his yes. The hold waits for
 * an owner who is away: the ask outlives the caller's bearer, so his yes rechecks the person, agent, consent, policy and exact words. */
export function holdDecision(decision: Decision, approver: string): Decision {
  const ref = approver as ApproverRef
  const held = Math.max(0, decision.classes.findIndex(item => item.do === 'autonomous'))
  return { ...decision, result: 'approval', approvers: [ref], wait: 'P30D', deciding: { class: decision.classes[held]!.class, rule: STANDING_RULE },
    classes: decision.classes.map((item, index) => index === held ? { ...item, rule: STANDING_RULE, do: 'approval' } : item) }
}

const activeRow = `FROM agent_door_standing_approvals WHERE business=? AND installation=? AND surface=? AND revoked_at IS NULL`

/** The active row of the kind, up to the last day its owner chose and while the person who said yes is still the Business owner. A /2 send names the adopted
 * owner and his native person, and the row must be theirs. */
export async function activeStanding(rt: Runtime, surface: string, business: string, installation: string, bound?: { owner: string; nativeOwner: string }) {
  const row = await rt.options.db.prepare(`SELECT *,${untilColumn} ${activeRow}`).bind(business, installation, surface).first<StandingRow>()
  if (!row || hasEnded(row, rt.now())) return null
  if (bound) return row.owner === bound.owner && row.native_owner === bound.nativeOwner ? row : null
  const person = await rt.options.people.person(row.native_owner)
  const member = person?.active ? await rt.options.people.businessMember?.(person) : null
  return member?.role === 'owner' && member.id === row.owner ? row : null
}

/** Asserted inside the send's own write: a take-back that lands first refuses the whole write. */
export function standingGuard(row: StandingRow): EffectGuard & { standing: string } {
  return { sql: `EXISTS(SELECT 1 ${activeRow} AND id=? AND owner=? AND native_owner=?)`,
    values: [row.business, row.installation, row.surface, row.id, row.owner, row.native_owner], standing: row.id }
}

/** The one place that says what a yes to a waiting request does under a policy. The page shows it and posts it, the yes is
 * marked only while it is still so, and an act decided again under a later policy asks here once more.
 * `once`: these words alone. `standing`: these words, and the kind from then on. `none`: that policy no longer lets a yes
 * carry them out. Without a `person` the answer is the policy's alone, for somebody who only reads the request. */
export type YesEffect = 'once' | 'standing' | 'none'
export async function yesEffect(rt: Runtime, saved: SavedApproval, state: PolicyState, person?: Person): Promise<{ yes: YesEffect; over?: string }> {
  // A request that is no first ask of a kind can only ever cover itself; the act decides whether it still may.
  if (!saved.standing) return { yes: 'once' }
  const kept = rt.tools.find(tool => tool.name === saved.tool)?.standing?.once ? 'once' : 'standing'
  // A new policy ends a /2 request, and without a policy no yes is taken: neither can change what the request says.
  if (saved.evidence.effect || !state.document) return { yes: kept }
  const { standing, over } = await waitingYes(rt, saved, state, ref => sameApprover(rt, saved.approvers, saved.principal.person.id, ref))
  if (over) return { yes: 'none', over }
  return { yes: standing && (!person || await standingKind(rt, saved, person, state)) ? kept : 'once' }
}
const waitingYes = (rt: Runtime, saved: SavedApproval, state: PolicyState, asksThem: (ref: string) => Promise<boolean>) => {
  const { principal } = saved
  const decision = decidePolicy(rt, { document: state.document, revision: state.revision, call: {
    specialist: principal.agent.specialist ?? null, agent: principal.agent.id, classes: saved.classes }, usageToday: () => 0 })
  return yesUnder(rt, saved, rt.tools.find(tool => tool.name === saved.tool), state.document, decision, asksThem, saved.evidence.company_policy)
}

/** His yes writes the row only from the Business owner, only where the policy it is given under would let the next call run, and
 * never while his Business or this installation is stopped: that yes cannot send, so it cannot stand either. */
export async function standingYes(rt: Runtime, saved: SavedApproval, person: Person, state: PolicyState) {
  if (state.paused || state.localPaused || !await businessRunning(rt.options.people)) return null
  return standingKind(rt, saved, person, state)
}
async function standingKind(rt: Runtime, saved: SavedApproval, person: Person, state: PolicyState) {
  const kind = saved.standing, trust = rt.options.trust
  if (!kind || !trust || rt.tools.find(tool => tool.name === saved.tool)?.standing?.once) return null
  const bound = saved.evidence.effect
  if (bound) {
    const decision = saved.result.decision
    if (!decision || bound.nativeOwner !== person.id) return null
    const again = effectStanding(rt.tools.find(tool => tool.name === saved.tool), bound.surface, state.document,
      { result: 'approval', classes: decision.classes as Decision['classes'], approvers: saved.approvers as ApproverRef[] },
      state.effectAdoption?.owner, state.effectAdoption?.surfaces, saved.evidence.company_policy)
    if (!again || again.surface !== kind.surface || again.owner !== bound.owner || again.rule !== kind.rule) return null
    return { kind: { ...again, fingerprint: kind.fingerprint }, business: bound.grant.business, installation: bound.grant.installation }
  }
  if (!state.business) return null
  const member = await rt.options.people.businessMember?.(person)
  if (member?.role !== 'owner' || kind.owner && member.id !== kind.owner) return null
  if (!(await waitingYes(rt, saved, state, ref => matchesRef(rt, person, saved.principal.person.id, ref))).standing) return null
  return { kind: { ...kind, owner: member.id }, business: state.business, installation: trust.installationId }
}

/** Written by his yes, in the same batch as the approval mark it depends on. One approval grants at most once, so a late
 * duplicate of the same yes cannot stand the kind again after he took it back. Other requests of the kind keep waiting:
 * he read their words too, and each is carried out or declined by its own answer. */
export function grantStatements(rt: Runtime, approval: { id: string; version: number }, kind: StandingKind,
  business: string, installation: string, nativeOwner: string) {
  const db = rt.options.db, marked = `EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND version=? AND state='executing')`
  // A Stop that lands after the yes was read still refuses the grant in the same batch.
  const running = `EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND local_paused=0 AND json_extract(envelope,'$.paused')=0)`
  return [
    // One that has ended makes room for the new one.
    db.prepare(`UPDATE agent_door_standing_approvals SET revoked_at=?,revoked_by='system:ended' WHERE business=? AND installation=? AND surface=? AND revoked_at IS NULL
      AND (SELECT json_extract(yes.approvals,'$[#-1].until') FROM agent_door_approvals yes WHERE yes.id=granted_by_approval)<? AND ${marked}`)
      .bind(new Date(rt.now()).toISOString(), business, installation, kind.surface, dayOf(rt.now()), approval.id, approval.version),
    db.prepare(`INSERT INTO agent_door_standing_approvals(id,business,installation,owner,native_owner,surface,rule,classes,granted_at,granted_by_approval)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE ${marked} AND ${running} AND NOT EXISTS(SELECT 1 FROM agent_door_standing_approvals
        WHERE business=? AND installation=? AND surface=? AND revoked_at IS NULL)
        AND NOT EXISTS(SELECT 1 FROM agent_door_standing_approvals WHERE granted_by_approval=?)`)
      .bind(crypto.randomUUID(), business, installation, kind.owner, nativeOwner, kind.surface, kind.rule, JSON.stringify(kind.classes),
        new Date(rt.now()).toISOString(), approval.id, approval.id, approval.version, business, installation, kind.surface, approval.id),
  ]
}

/** Takes a marked yes back before anything was done with it: the request waits again and says so, and a row that yes wrote goes with
 * it. The caller still holds the decision lease, so no other call can have started under that row. */
export function unmarkStatements(rt: Runtime, approval: { id: string; version: number; approvals: string }) {
  const waits = returnedUnused(rt, 'approval_effect_changed')
  return [
    rt.options.db.prepare(`UPDATE agent_door_approvals SET state='pending',approvals=?,${waits.sql},version=version+1 WHERE id=? AND version=? AND state='executing' AND result IS NULL`)
      .bind(approval.approvals, waits.value, approval.id, approval.version),
    rt.options.db.prepare('DELETE FROM agent_door_standing_approvals WHERE changes()=1 AND granted_by_approval=?').bind(approval.id),
  ]
}

export async function takeBack(rt: Runtime, id: string, person: { id: string }) {
  const changed = await rt.options.db.prepare(`UPDATE agent_door_standing_approvals SET revoked_at=?,revoked_by=?
    WHERE id=? AND native_owner=? AND revoked_at IS NULL`).bind(new Date(rt.now()).toISOString(), person.id, id, person.id).run()
  return changed.meta.changes === 1
}
