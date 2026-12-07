import type { SavedApproval } from './approvals.ts'
import { usage, usageToday } from './audit.ts'
import { companyDecision, restrictDecision } from './company-policy.ts'
import { prepareEffects } from './effect-admission.ts'
import type { EffectGuard } from './effect-types.ts'
import { ToolRefusal } from './errors.ts'
import { classify, context, digest, livePrincipal, sameFacts, selfEscalation, summary } from './execution.ts'
import { decidePolicy } from './audit.ts'
import { canonical } from './policy/document.ts'
import { policyRefusal, policyState } from './policy-store.ts'
import { nativeTarget } from './target.ts'
import type { Person, PolicyState, Runtime, ToolContext, ToolDefinition } from './types.ts'

const changed = (): never => { throw new ToolRefusal('approval_evidence_changed') }
const verified = Symbol()
/** Valid only for this saved plan and the required state of its durable native decision. */
export interface OwnerResponseFence {
  [verified]: true
  fingerprint: string
  nativeOwner: string
  actBy: number
  guard: EffectGuard
}
interface OwnerReview { id: string; saved: SavedApproval; person: Person }
export interface NativeOwnerResponse extends OwnerReview { actBy: number }

function ownerSponsored(saved:SavedApproval) {
  const bound = saved.evidence.effect, grant = saved.principal.grant
  return !!bound && grant?.catalogue === 'rer-agent-classes/2' && grant.subject === bound.owner && saved.principal.person.id === bound.nativeOwner
}

/** Enroll only this direct owner-sponsored plan while the initiating grant is current.
 * An unsupported native plan keeps its original grant-bound approval. */
export async function enrollOwnerResponse(rt:Runtime, saved:SavedApproval): Promise<EffectGuard | null> {
  const bound = saved.evidence.effect, principal = saved.principal
  if (!ownerSponsored(saved) || !bound || bound.continuations.length || saved.door !== 'mcp' ||
      !saved.key || saved.claimKey !== saved.key || principal.operationId !== saved.decision_id || !principal.clientId ||
      saved.approvers.length !== 1 || saved.approvers[0] !== 'person:'+bound.owner) return null
  const tool = rt.tools.find(tool=>tool.name===saved.tool)
  if (!tool?.effectPolicy?.ownerResponse || tool.continuationItem || tool.proof || tool.exposure === 'invoke') return null
  const native = await tool.effectPolicy.ownerResponse(saved.args,context(rt,principal,saved.door,[]),principal.person)
  if (!native) return null
  if (!native.sql?.trim() || !Array.isArray(native.values)) return changed()
  return await rt.options.db.prepare('SELECT 1 WHERE '+native.sql).bind(...native.values).first() ? native : null
}

/** The initiating grant remains part of the plan's identity. A separate native owner
 * response is available only on a direct effect whose adapter enrolled at admission. */
async function ownerFence(rt:Runtime, response:OwnerReview, tool:ToolDefinition,
  ctx:ToolContext, state:PolicyState, phase:'pending'|'executing', decisionDeadline = Infinity): Promise<OwnerResponseFence> {
  const {id,saved,person} = response, bound = saved.evidence.effect
  const grant = saved.principal.grant, owner = bound?.owner, ref = 'person:'+owner
  if (!grant || !bound || !owner || bound.ownerResponse !== 'named-native-owner' || !bound.leaseExpiresAt ||
      !state.expires || !tool.effectPolicy?.ownerResponse || !person.active || bound.nativeOwner !== person.id ||
      bound.continuations.length || tool.continuationItem || tool.proof || tool.exposure === 'invoke' || saved.door !== 'mcp' ||
      !saved.key || saved.claimKey !== saved.key || saved.principal.operationId !== saved.decision_id ||
      !saved.principal.clientId || saved.principal.source !== 'business' || canonical(grant) !== canonical(bound.grant) ||
      saved.approvers.length !== 1 || saved.approvers[0] !== ref || state.revision !== saved.revision ||
      state.seq !== bound.seq || state.effectAdoption?.owner !== owner || !state.effectAdoption.surfaces.includes(bound.surface) ||
      policyRefusal(rt,state,tool.classes)) return changed()
  const actBy = Math.min(Date.parse(saved.expires_at),state.expires,decisionDeadline)
  if (!Number.isSafeInteger(actBy) || actBy <= rt.now()) throw new ToolRefusal('approval_expired')
  const member = await rt.options.people.businessMember?.(person)
  if (member?.role !== 'owner' || member.id !== owner) return changed()
  const native = await tool.effectPolicy.ownerResponse(saved.args,ctx,person)
  if (!native?.sql.trim() || !Array.isArray(native.values)) return changed()

  // At the writer an authenticated owner mark must already have won the pending CAS.
  // Bind the exact submission and its original audit, independent of the agent's bearer.
  const marks = phase === 'pending' ? "a.approvals='[]'" :
    "json_array_length(a.approvals)=1 AND json_extract(a.approvals,'$[0].ref')=? AND json_extract(a.approvals,'$[0].person')=? AND json_extract(a.approvals,'$[0].owner_response_until')=?"
  const guard = { sql:`(${native.sql}) AND EXISTS (
    SELECT 1 FROM agent_door_approvals a JOIN agent_door_calls c ON c.decision_id=?
    JOIN agent_door_audit d ON d.id=c.decision_id
    WHERE a.id=? AND a.state=? AND a.result IS NULL AND ${marks}
    AND a.saved=? AND c.agent=? AND c.key=? AND c.digest=? AND c.state='pending'
    AND json_extract(d.row,'$.approval.id')=a.id AND json_extract(d.row,'$.outcome')='pending'
    AND json_extract(d.row,'$.tombstone') IS NULL
    AND json_extract(d.evidence,'$.effect')=json_extract(a.saved,'$.evidence.effect')
    AND ?<=c.created_at+86400000)`,
    values:[...native.values,saved.decision_id,id,phase,...phase === 'pending' ? [] : [ref,person.id,decisionDeadline],
      JSON.stringify(saved),saved.principal.agent.id,saved.key,saved.digest,Date.parse(saved.expires_at)] }
  return {[verified]:true, fingerprint:bound.fingerprint, nativeOwner:person.id, actBy, guard}
}

export async function executingOwnerFence(rt:Runtime, response:NativeOwnerResponse, tool:ToolDefinition, ctx:ToolContext, state:PolicyState) {
  return ownerFence(rt,response,tool,ctx,state,'executing',response.actBy)
}

/** Read-only eligibility. The returned predicate can only match a pending, unanswered row. */
export async function inspectOwnerResponse(rt:Runtime, id:string, saved:SavedApproval, owner:Person): Promise<{actBy:number; guard:EffectGuard} | null> {
  const bound = saved.evidence.effect
  if (bound?.ownerResponse !== 'named-native-owner' || !ownerSponsored(saved)) return null
  const tool = rt.tools.find(tool=>tool.name===saved.tool)
  const [principal,state] = await Promise.all([livePrincipal(rt,saved.principal),policyState(rt)])
  if (!tool || !principal || saved.principal.scopes.some(scope=>!principal.scopes.includes(scope)) ||
      tool.scope && !principal.scopes.includes(tool.scope)) return changed()
  const ctx = context(rt,principal,saved.door,[],[{id:owner.id,name:owner.name}])
  const response = await ownerFence(rt,{id,saved,person:owner},tool,ctx,state,'pending')
  const target = await nativeTarget(tool,saved.args,ctx)
  const authority = typeof tool.authority === 'function' ? await tool.authority(saved.args,ctx) : null
  if (tool.widens === false && authority?.widens || selfEscalation(authority,principal) ||
      tool.revision && saved.expected_revision !== undefined && await tool.revision(saved.args,ctx) !== saved.expected_revision) return changed()
  const prepared = await prepareEffects(rt,tool,saved.args,ctx,state,principal,await classify(tool,saved.args,ctx),response)
  if (!sameFacts(saved.classes,prepared.classes)) return changed()
  const sums = await usage(rt,state.document!,principal)
  let policy = decidePolicy(rt,{document:state.document,revision:state.revision,call:{specialist:principal.agent.specialist ?? null,
    agent:principal.agent.id,classes:prepared.classes},usageToday:usageToday(sums)})
  if (policy.result !== 'approval' || policy.wait !== 'P1D') return changed()
  const company = await companyDecision(rt,tool.name,saved.args,prepared.classes,target,policy,ctx)
  policy = restrictDecision(policy,company)
  const display = {...await summary(tool,saved.args,ctx,target),...(company ? {company_policy:company} : {})}
  if (policy.result !== 'approval' || canonical(policy.approvers) !== canonical(saved.approvers) ||
      canonical(policy.classes) !== canonical(saved.evidence.rules) || canonical(company ?? null) !== canonical(saved.evidence.company_policy ?? null) ||
      await digest({summary:display,effect:bound.fingerprint}) !== saved.summary_sha256) return changed()
  const guard = {sql:prepared.fence.sql,values:prepared.fence.values}
  if (!await rt.options.db.prepare('SELECT 1 WHERE '+guard.sql).bind(...guard.values).first()) return changed()
  return {actBy:response.actBy,guard}
}
