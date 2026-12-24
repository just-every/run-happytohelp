import { usage, usageToday } from './audit.ts'
import { companyDecision, restrictDecision } from './company-policy.ts'
import { grantDecisionFence, prepareEffects } from './effect-admission.ts'
import { classify, context, digest, livePrincipal, sameFacts, selfEscalation, summary } from './execution.ts'
import { nativeApprovalRecord, currentNativeRecord, nativeProjection, type NativeLookup } from './native-approval-record.ts'
import { inspectOwnerResponse } from './owner-response.ts'
import { decidePolicy } from './audit.ts'
import { canonical, document_sha256 } from './policy/document.ts'
import { policyState } from './policy-store.ts'
import { nativeTarget } from './target.ts'
import { readFirstAsk } from './native-approval-first.ts'
import type { EffectGuard } from './effect-types.ts'
import type { Runtime } from './types.ts'

/** A projection never resumes the call. Recompute pending effects using the original arguments and operation. */
export async function readNativeApproval(rt: Runtime, lookup: NativeLookup) {
  const record = await nativeApprovalRecord(rt,lookup)
  // Nothing is known yet of a yes that is being carried out. A Business told so takes the request off its owner's Today for good, also
  // where it then waits for him again.
  if (!record || record.state === 'executing') return null
  const {saved,grant,id} = record, bound = saved.evidence.effect
  if (!bound) return readFirstAsk(rt,record,lookup)
  const tool = rt.tools.find(item => item.name === saved.tool && item.exposure !== 'invoke')
  const state = await policyState(rt), current = await livePrincipal(rt,saved.principal)
  if (!tool?.effectPolicy || !current || !bound || !state.document || !state.expires || state.paused || state.localPaused ||
      canonical(bound.grant) !== canonical(grant) || bound.seq !== grant.seq || bound.owner !== grant.subject ||
      state.revision !== saved.revision || state.seq !== grant.seq || state.business !== grant.business ||
      state.effectAdoption?.owner !== bound.owner || !state.effectAdoption.surfaces.includes(bound.surface) ||
      await document_sha256(state.document) !== bound.policyDigest || bound.policyDigest !== grant.policyDigest ||
      (tool.scope && !current.scopes.includes(tool.scope)) || saved.principal.scopes.some(scope => !current.scopes.includes(scope)) ||
      await digest({summary:saved.summary,effect:bound.fingerprint}) !== saved.summary_sha256) return null
  const owner = await rt.options.people.sponsor({sub:bound.owner})
  if (!owner?.active || owner.id !== current.person.id || owner.email.trim().toLowerCase() !== grant.email) return null
  const member = await rt.options.people.businessMember?.(owner)
  if (member?.role !== 'owner' || member.id !== grant.subject) return null

  let actBy = Math.min(Date.parse(saved.expires_at), state.expires, grant.expires*1000)
  let guard: EffectGuard
  const continuation = record.state === 'pending' && await inspectOwnerResponse(rt,id,saved,owner)
  if (continuation) {
    guard = continuation.guard
    actBy = continuation.actBy
  } else {
    guard = await grantDecisionFence(rt,state,current,bound,owner.id,actBy)
    if (record.state === 'pending') {
      const ctx = context(rt,current,saved.door,[])
      const authority = typeof tool.authority === 'function' ? await tool.authority(saved.args,ctx) : null
      if (tool.widens === false && authority?.widens || selfEscalation(authority,current) ||
          tool.revision && saved.expected_revision !== undefined && await tool.revision(saved.args,ctx) !== saved.expected_revision) return null
      const prepared = await prepareEffects(rt,tool,saved.args,ctx,state,current,await classify(tool,saved.args,ctx))
      if (prepared.binding.fingerprint !== bound.fingerprint || !sameFacts(saved.classes,prepared.classes)) return null
      const target = await nativeTarget(tool,saved.args,ctx)
      const counts = await usage(rt,state.document,current)
      const policy = decidePolicy(rt,{document:state.document,revision:state.revision,call:{
        specialist:current.agent.specialist ?? null,agent:current.agent.id,classes:prepared.classes},usageToday:usageToday(counts)})
      const company = await companyDecision(rt,saved.tool,saved.args,prepared.classes,target,policy,ctx)
      const fresh = restrictDecision(policy,company)
      const display = {...await summary(tool,saved.args,ctx,target), ...(company ? {company_policy:company} : {})}
      if (fresh.result !== 'approval' || canonical(fresh.approvers) !== canonical(saved.approvers) ||
          canonical(fresh.classes) !== canonical(saved.evidence.rules) || canonical(display) !== canonical(saved.summary)) return null
      guard = prepared.fence
    }
  }
  if (!await currentNativeRecord(rt,record,state.expires,guard)) return null
  const now = rt.now()
  if (!Number.isFinite(actBy) || now >= actBy || 'principal' in lookup && now >= grant.expires*1000) return null
  return nativeProjection(record,{nativeOwner:owner.id,effect:bound.fingerprint,now,lease:state.expires,actBy,ownerResponse:!!continuation,manager:'principal' in lookup})
}
