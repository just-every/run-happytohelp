import type { AuditRow } from './audit.ts'
import { decidePolicy, usage, usageToday } from './audit.ts'
import { companyDecision } from './company-policy.ts'
import { prepareEffects, usesEffects } from './effect-admission.ts'
import { context, runTool } from './execution.ts'
import { decisionDocument } from './legacy-policy.ts'
import type { CallResult, ClassAndFacts, PolicyState, Principal, Runtime, ToolContext, ToolDefinition } from './types.ts'

/** The whole answer to a look that found nothing (`empty` in types.ts), or null: then the call goes on as any other, with its lock, its
 * record and its use. It decides by the same policy first, and only a call that would run by itself is looked at here. */
export async function emptyLook(rt: Runtime, tool: ToolDefinition, args: Record<string, unknown>, principal: Principal, state: PolicyState,
  native: ClassAndFacts[], row: AuditRow, door: ToolContext['door']): Promise<CallResult | null> {
  const document = decisionDocument(state, principal)
  if (!document || state.revision === null) return null
  const ctx = context(rt, principal, door, [])
  const effect = usesEffects(state) ? await prepareEffects(rt, tool, args, ctx, state, principal, native) : null, classes = effect?.classes ?? native
  const decision = decidePolicy(rt, { document, revision: state.revision, call: { specialist: principal.agent.specialist ?? null, agent: principal.agent.id, classes },
    usageToday: usageToday(await usage(rt, document, principal)) })
  if (decision.result !== 'autonomous' || await companyDecision(rt, tool.name, args, classes, typeof row.resource === 'object' ? row.resource : null, decision, ctx)) return null
  const { result } = await runTool(rt, tool, args, principal, { outcome: 'refused', decision: { id: row.id, disposition: decision.result, revision: state.revision,
    classes: decision.classes.map(item => ({ ...item, facts: classes.find(value => value.class === item.class)!.facts })) } }, door, [], row.id, effect?.binding)
  return result.outcome === 'done' && tool.empty!(result.result) ? result : null
}
