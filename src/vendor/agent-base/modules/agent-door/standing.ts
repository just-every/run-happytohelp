import type { Decision, PolicyCall } from './policy/decide.ts'
import { scopeFields, type ApproverRef, type PolicyDocument, type Rule } from './policy/document.ts'
import type { ClassId } from './policy/catalogue.ts'
import type { EffectGuard } from './effect-types.ts'
import type { ClassAndFacts, CompanyPolicyDecision, Person, Principal, Runtime, ToolContext, ToolDefinition } from './types.ts'
import type { SavedApproval } from './approvals.ts'
import { digest } from './execution.ts'
import { policyState } from './policy-store.ts'
import { businessRunning } from './business-state.ts'

/**
 * The tool's own hold on a customer-reaching kind. When the owner's policy would let his manager's call run, the
 * first call of a kind the tool declares in `standing` waits for his yes on the exact words. His yes sends it and
 * writes one standing row in the same batch as his approval mark; later calls of the kind send while the row is
 * active; his take-back revokes it. A cap, review, approval rule, block or company hold in his policy is stricter,
 * so it keeps deciding and the hold stays out of its way. The row lives in the tool's database, so a tool update
 * leaves it standing.
 */
export interface StandingKind { surface: string; owner: string; rule: string; classes: ClassId[]; fingerprint: string }
export interface StandingRow {
  id: string; business: string; installation: string; owner: string; native_owner: string; surface: string
  rule: string; classes: string; granted_at: string; granted_by_approval: string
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

/** The one eligibility predicate, used at the call, the first send and the signed read: his policy lets the call run,
 * no cap, counterparty or direction sits on a `*` or customer-send rule that reaches this call, and no company hold.
 * Business's Today asks under the same rule (firstSendStands) but weighs every such rule, so the tool asks whenever
 * Today would, and also where only another seed's cap stands. */
export function standingApplies(tool: ToolDefinition | undefined, surface: string | null, document: PolicyDocument | null,
  decision: Pick<Decision, 'result' | 'classes'>, call: StandingCall, company?: CompanyPolicyDecision | null): boolean {
  if (!surface || !tool?.standing || !Object.hasOwn(tool.standing.words, surface) || !document || company && company.decision !== 'allow') return false
  if (decision.result !== 'autonomous') return false
  return !document.rules.some(rule => (rule.class === '*' || rule.class === SENDS) && reaches(rule, call) && limits.some(field => rule[field] !== undefined))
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

/** His policy let the call run; the tool holds the first of the kind for his yes. The hold waits for an owner who is
 * away: the ask outlives the caller's bearer, so his yes rechecks the person, agent, consent, policy and exact words. */
export function holdDecision(decision: Decision, approver: string): Decision {
  const ref = approver as ApproverRef
  const held = decision.classes.findIndex(item => item.do === 'autonomous')
  return { ...decision, result: 'approval', approvers: [ref], wait: 'P30D', deciding: { class: decision.classes[held]!.class, rule: STANDING_RULE },
    classes: decision.classes.map((item, index) => index === held ? { ...item, rule: STANDING_RULE, do: 'approval' } : item) }
}

const activeRow = `FROM agent_door_standing_approvals WHERE business=? AND installation=? AND surface=? AND revoked_at IS NULL`

/** The active row of the kind, while the person who said yes is still the Business owner. A /2 send names the adopted
 * owner and his native person, and the row must be theirs. */
export async function activeStanding(rt: Runtime, surface: string, business: string, installation: string, bound?: { owner: string; nativeOwner: string }) {
  const row = await rt.options.db.prepare(`SELECT * ${activeRow}`).bind(business, installation, surface).first<StandingRow>()
  if (!row) return null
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

/** His yes writes the row only from the Business owner, under the policy the first ask was decided under, and never
 * while his Business or this installation is stopped: that yes cannot send, so it cannot stand either. */
export async function standingYes(rt: Runtime, saved: SavedApproval, person: Person) {
  const kind = saved.standing, trust = rt.options.trust
  if (!kind || !trust) return null
  const state = await policyState(rt)
  if (state.paused || state.localPaused || !await businessRunning(rt.options.people)) return null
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
  if (!state.business || saved.revision !== state.revision) return null
  const member = await rt.options.people.businessMember?.(person)
  if (member?.role !== 'owner' || kind.owner && member.id !== kind.owner) return null
  return { kind: { ...kind, owner: member.id }, business: state.business, installation: trust.installationId }
}

/** Written by his yes, in the same batch as the approval mark it depends on. One approval grants at most once, so a late
 * duplicate of the same yes cannot stand the kind again after he took it back. */
export function grantStatements(rt: Runtime, approval: { id: string; version: number }, kind: StandingKind,
  business: string, installation: string, nativeOwner: string) {
  const db = rt.options.db, marked = `EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND version=? AND state='executing')`
  // A Stop that lands after the yes was read still refuses the grant in the same batch.
  const running = `EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND local_paused=0 AND json_extract(envelope,'$.paused')=0)`
  return [
    db.prepare(`INSERT INTO agent_door_standing_approvals(id,business,installation,owner,native_owner,surface,rule,classes,granted_at,granted_by_approval)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE ${marked} AND ${running} AND NOT EXISTS(SELECT 1 FROM agent_door_standing_approvals
        WHERE business=? AND installation=? AND surface=? AND revoked_at IS NULL)
        AND NOT EXISTS(SELECT 1 FROM agent_door_standing_approvals WHERE granted_by_approval=?)`)
      .bind(crypto.randomUUID(), business, installation, kind.owner, nativeOwner, kind.surface, kind.rule, JSON.stringify(kind.classes),
        new Date(rt.now()).toISOString(), approval.id, approval.id, approval.version, business, installation, kind.surface, approval.id),
    // Other first asks of the same kind are now answered by the standing approval: the manager calls again and they send.
    // Its result keeps the original decision, so a replay of that call reports why instead of asking again.
    db.prepare(`UPDATE agent_door_approvals SET state='expired',version=version+1,
      result=json_remove(json_set(json_extract(saved,'$.result'),'$.outcome','refused','$.code','approval_superseded_by_standing'),'$.approval','$.requestState')
      WHERE state='pending' AND id<>? AND json_extract(saved,'$.standing.surface')=? AND ${marked}`)
      .bind(approval.id, kind.surface, approval.id, approval.version),
  ]
}

export async function takeBack(rt: Runtime, id: string, person: { id: string }) {
  const changed = await rt.options.db.prepare(`UPDATE agent_door_standing_approvals SET revoked_at=?,revoked_by=?
    WHERE id=? AND native_owner=? AND revoked_at IS NULL`).bind(new Date(rt.now()).toISOString(), person.id, id, person.id).run()
  return changed.meta.changes === 1
}
