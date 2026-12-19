import type { Decision } from './policy/decide.ts'
import type { ApproverRef, PolicyDocument } from './policy/document.ts'
import type { ClassId } from './policy/catalogue.ts'
import type { EffectGuard } from './effect-types.ts'
import type { ClassAndFacts, CompanyPolicyDecision, Person, Principal, Runtime, ToolContext, ToolDefinition } from './types.ts'
import { digest } from './execution.ts'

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

/** The one eligibility predicate, used at the call, the first send and the signed read: his policy lets the call run
 * with no cap, counterparty or direction on any rule that could decide it, and no company hold. */
export function standingApplies(tool: ToolDefinition | undefined, surface: string | null, document: PolicyDocument | null,
  decision: Pick<Decision, 'result' | 'classes'>, company?: CompanyPolicyDecision | null): boolean {
  if (!surface || !tool?.standing || !Object.hasOwn(tool.standing.words, surface) || !document || company && company.decision !== 'allow') return false
  if (decision.result !== 'autonomous') return false
  const classes = decision.classes.map(item => item.class as string)
  return !document.rules.some(rule => (rule.class === '*' || classes.includes(rule.class)) && limits.some(field => rule[field] !== undefined))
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

/** His policy let the call run; the tool holds the first of the kind for his yes. */
export function holdDecision(decision: Decision, approver: string): Decision {
  const ref = approver as ApproverRef
  const held = decision.classes.findIndex(item => item.do === 'autonomous')
  return { ...decision, result: 'approval', approvers: [ref], wait: 'P1D', deciding: { class: decision.classes[held]!.class, rule: STANDING_RULE },
    classes: decision.classes.map((item, index) => index === held ? { ...item, rule: STANDING_RULE, do: 'approval' } : item) }
}

const activeRow = `FROM agent_door_standing_approvals WHERE business=? AND installation=? AND surface=? AND revoked_at IS NULL`

/** The active row of the kind, while the person who said yes is still the Business owner. */
export async function activeStanding(rt: Runtime, surface: string, business: string, installation: string) {
  const row = await rt.options.db.prepare(`SELECT * ${activeRow}`).bind(business, installation, surface).first<StandingRow>()
  if (!row) return null
  const person = await rt.options.people.person(row.native_owner)
  const member = person?.active ? await rt.options.people.businessMember?.(person) : null
  return member?.role === 'owner' && member.id === row.owner ? row : null
}

/** Asserted inside the send's own write: a take-back that lands first refuses the whole write. */
export function standingGuard(row: StandingRow): EffectGuard & { standing: string } {
  return { sql: `EXISTS(SELECT 1 ${activeRow} AND id=? AND owner=? AND native_owner=?)`,
    values: [row.business, row.installation, row.surface, row.id, row.owner, row.native_owner], standing: row.id }
}

/** His yes writes the row only from the Business owner, under the policy the first ask was decided under. */
export async function standingYes(rt: Runtime, kind: StandingKind | undefined, person: Person, revision: number | null, current: number | null) {
  if (!kind || !rt.options.trust || revision !== current) return null
  const member = await rt.options.people.businessMember?.(person)
  if (member?.role !== 'owner' || kind.owner && member.id !== kind.owner) return null
  return { ...kind, owner: member.id }
}

/** Written by his yes, in the same batch as the approval mark it depends on. One approval grants at most once, so a late
 * duplicate of the same yes cannot stand the kind again after he took it back. */
export function grantStatements(rt: Runtime, approval: { id: string; version: number }, kind: StandingKind,
  business: string, installation: string, nativeOwner: string) {
  const db = rt.options.db, marked = `EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND version=? AND state='executing')`
  return [
    db.prepare(`INSERT INTO agent_door_standing_approvals(id,business,installation,owner,native_owner,surface,rule,classes,granted_at,granted_by_approval)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE ${marked} AND NOT EXISTS(SELECT 1 FROM agent_door_standing_approvals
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
