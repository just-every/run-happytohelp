import { receiverFence } from './receiver-qualification.ts'
import { grantMatchesPolicy } from './legacy-policy.ts'
import { installerContinuity } from './installer-continuity.ts'
import { canonical } from './policy/document.ts'
import { ToolRefusal } from './errors.ts'
import { businessRunning } from './business-state.ts'
import { document_sha256 } from './policy/document.ts'
import { planDigest, policyClasses } from './effects.mjs'
import type { ClassAndFacts, PolicyState, Principal, Runtime, ToolContext, ToolDefinition } from './types.ts'
import type { OwnerResponseFence } from './owner-response.ts'
import type { EffectBinding, EffectFence } from './effect-types.ts'

export const effectCatalogue = 'rer-agent-classes/2'
export const usesEffects = (state: PolicyState) => !!state.effectAdoption || state.document?.catalogue === effectCatalogue
const held = (code = 'effect_evidence_unavailable'): never => { throw new ToolRefusal(code) }

async function boundIdentity(rt: Runtime, state: PolicyState, principal: Principal) {
  const trust = rt.options.trust, grant = principal.grant, adoption = state.effectAdoption
  if (!trust || !adoption || !state.business || !state.document || !state.seq || state.document.catalogue !== effectCatalogue ||
    !(principal.source === 'business' && principal.consent || principal.source === 'local' && principal.installerGrantId) ||
    !grant || grant.business !== state.business || !grantMatchesPolicy(state,principal) ||
    grant.issuer !== trust.issuer || grant.audience !== rt.options.origin+'/mcp' || grant.installation !== trust.installationId || rt.options.origin !== trust.appOrigin || !Number.isFinite(grant.expires)) return held('effect_principal_unavailable')
  if (state.paused || state.localPaused || !state.expires || state.expires <= rt.now() || !await businessRunning(rt.options.people)) return held('agents_paused')
  const mapped = await rt.options.people.sponsor({sub:grant.subject})
  const member = mapped?.active && mapped.id === principal.person.id && mapped.email.trim().toLowerCase() === grant.email ? await rt.options.people.businessMember?.(mapped) : null
  const authority = await rt.options.effectAuthority?.(state.business,trust.installationId)
  const owner = authority && await rt.options.people.sponsor({sub:authority.owner})
  const ownerMember = owner?.active ? await rt.options.people.businessMember?.(owner) : null
  if (!owner || !ownerMember || ownerMember.role !== 'owner' || ownerMember.id !== adoption.owner) return held('effect_authority_unavailable')
  if (!member || member.id !== grant.subject || !authority || !authority.owner || adoption.owner !== authority.owner ||
    !authority.guard?.sql?.trim() || !Array.isArray(authority.guard.values)) return held('effect_authority_unavailable')
  if (grant.catalogue === 'rer-agent-classes/1' && await document_sha256(adoption.predecessor!.document) !== grant.policyDigest) return held('effect_principal_unavailable')
  const installer = principal.source === 'local' ? await installerContinuity(rt,state,principal) : null
  if (principal.source === 'local' && (!installer || canonical(installer.grant) !== canonical(grant))) return held('effect_principal_unavailable')
  const receiverAuthority = adoption.binding_epoch && adoption.bindings
    ? {epoch:adoption.binding_epoch,bindings:adoption.bindings} : null
  let enrollmentGuard
  if (grant.catalogue === effectCatalogue && (grant.receiver || receiverAuthority || rt.options.receiverQualification)) {
    if (!receiverAuthority || !grant.receiver) return held('receiver_unqualified')
    enrollmentGuard = await receiverFence(rt.options,state.business,trust.installationId,grant.receiver,principal.scopes,receiverAuthority,authority.receiverOwnerId ?? owner.id)
    if (!enrollmentGuard) return held('receiver_unqualified')
  }
  return {business:state.business, installation:trust.installationId, grant, adoption, authority, nativeOwner:owner.id,
    enrollmentGuard, installerGuard:installer?.guard, seq:state.seq, document:state.document}
}

export async function effectIdentity(rt: Runtime, state: PolicyState, principal: Principal) {
  if (!principal.grant || principal.grant.expires * 1000 <= rt.now()) return held('effect_principal_unavailable')
  return boundIdentity(rt,state,principal)
}

export async function prepareEffects(rt: Runtime, tool: ToolDefinition, args: Record<string,unknown>, ctx: ToolContext,
  state: PolicyState, principal: Principal, nativeClasses: ClassAndFacts[], response?: OwnerResponseFence) {
  const identity = response
    ? await boundIdentity(rt,state,principal) : await effectIdentity(rt,state,principal)
  const {business, installation, grant, adoption, authority, nativeOwner, seq, document} = identity
  const adapter = tool.effectPolicy
  if (!adapter || typeof adapter.prepare !== 'function' || typeof adapter.execute !== 'function') return held('effect_surface_unsupported')
  const prepared = await adapter.prepare(args,ctx)
  if (!prepared || !adapter.surfaces.includes(prepared.surfaceId) || !adoption.surfaces.includes(prepared.surfaceId) ||
    !prepared.evidence || typeof prepared.evidence !== 'object' || Array.isArray(prepared.evidence) || !Object.keys(prepared.evidence).length) return held()
  const policyDigest = await document_sha256(document), actor = principal.agent.id
  if (adoption.document_sha256 !== policyDigest) return held()
  const previousGrant = grant.catalogue === 'rer-agent-classes/1'
  const plan = {...prepared, ...(grant.receiver ? {receiver:grant.receiver} : {}), ...(previousGrant ? {predecessor:grant.policyDigest, credential:principal.source} : {}), policyDigest, seq, business, installation, actor, owner:authority.owner,
    tool:tool.name, args, nativeClasses, sponsor:principal.person.id, subject:grant.subject,
    consent:principal.consent, client:principal.clientId ?? null, scopes:[...principal.scopes].sort(),
    key:ctx.idempotencyKey, ...(ctx.continuationItemId ? {item:ctx.continuationItemId} : {})}
  const continuations = prepared.continuations ?? []
  if (!Array.isArray(continuations) || continuations.some(step => !step || typeof step.item !== 'string' ||
    !step.item.trim() || !rt.tools.some(tool => tool.name === step.tool && tool.continuationItem && tool.effectPolicy))) return held()
  // An owner may authorize exactly one delivery of this entire plan through a named worker.
  // A worker with different arguments, evidence, native classes or further work cannot match.
  const deferred = continuations.find(step => step.approvedSurface !== undefined)
  let dispatchFingerprint: string | undefined
  if (deferred) {
    if (continuations.length !== 1 || !rt.tools.find(candidate => candidate.name === deferred.tool)?.effectPolicy?.surfaces.includes(deferred.approvedSurface!)) return held()
    const {continuations: steps, ...work} = plan
    dispatchFingerprint = await planDigest({...work, tool:deferred.tool, item:deferred.item, surfaceId:deferred.approvedSurface})
  }
  const fingerprint = await planDigest(plan)
  let classes
  try {
    classes = await policyClasses({business, installation, actor, fingerprint, policyDigest, seq, catalogue:effectCatalogue, stopped:false},plan)
  } catch { return held() }
  if (grant.receiver) {
    const allowed = grant.receiver.effects.find(effect => effect.surface === prepared.surfaceId)
    if (!allowed || classes.some(item => !allowed.classes.includes(item.class))) return held('receiver_surface_unqualified')
  }
  // Multiple effects in a class must retain their individual evidence in the fingerprint.
  const byClass = new Map<string,ClassAndFacts>()
  for (const item of classes) {
    const prior = byClass.get(item.class)
    if (!prior) byClass.set(item.class,item)
    else {
      if (prior.facts.currency !== item.facts.currency || !Number.isSafeInteger(prior.facts.measure + item.facts.measure)) return held()
      prior.facts.measure += item.facts.measure
    }
  }
  if (response && (response.fingerprint !== fingerprint || response.nativeOwner !== nativeOwner || response.actBy <= rt.now())) return held('approval_evidence_changed')
  // A prior credential keeps its original decision rules. It cannot authorize any new
  // owner effect, even where its former classifier called a customer delivery standard.
  if (previousGrant && classes.some(item => item.class !== 'own-tool-work' && item.class !== 'incumbent-read')) return held('approval_required')
  const binding: EffectBinding = {...(principal.installerGrantId ? {installerGrantId:principal.installerGrantId} : {}),nativeOwner, leaseExpiresAt:state.expires!, fingerprint, surface:prepared.surfaceId, policyDigest, seq, owner:authority.owner, nativeClasses, grant, continuations, ...(dispatchFingerprint ? {dispatchFingerprint} : {})}
  const fence: EffectFence = {plan,fingerprint,...bindingFence(identity,principal,prepared.surfaceId,state.expires!,
    response ? response.actBy : grant.expires * 1000)}
  if (response) {
    fence.sql = '(' + fence.sql + ') AND (' + response.guard.sql + ')'
    fence.values.push(...response.guard.values)
  }
  return {binding,classes:previousGrant ? nativeClasses : [...byClass.values()],fence}
}

function bindingFence(identity:Awaited<ReturnType<typeof boundIdentity>>, principal:Principal, surface:string, leaseExpiresAt:number, deadlineMs:number) {
  const {authority,business,installation,seq,adoption,installerGuard,enrollmentGuard,grant} = identity
  // Evaluated by the native writer in the same transaction as its own version, audience, and retention predicates.
  return {sql:`(${authority.guard.sql}) ${installerGuard ? 'AND ('+installerGuard.sql+')' : ''} ${enrollmentGuard ? 'AND ('+enrollmentGuard.sql+')' : ''} AND EXISTS (
    SELECT 1 FROM agent_door_state AS ds JOIN agent_door_agents AS da ON da.id=? AND da.sponsor=? AND da.revoked=0
    JOIN agent_door_effect_head AS head ON head.id=ds.id AND head.seq=json_extract(ds.envelope,'$.seq')
      AND head.revision=json_extract(ds.envelope,'$.revision') AND head.iat=json_extract(ds.envelope,'$.iat')
      AND head.business=json_extract(ds.envelope,'$.business') AND head.installation=json_extract(ds.envelope,'$.sub')
    WHERE ds.id=1 AND ds.local_paused=0 AND json_extract(ds.envelope,'$.paused')=0
    AND json_extract(ds.envelope,'$.business')=? AND json_extract(ds.envelope,'$.sub')=?
    AND json_extract(ds.envelope,'$.seq')=? AND json_extract(ds.envelope,'$.catalogue')=?
    AND json_extract(ds.envelope,'$.effect_adoption.document_sha256')=?
    AND json_extract(ds.envelope,'$.effect_adoption.owner')=?
    AND (? IS NULL OR json_extract(ds.envelope,'$.effect_adoption.predecessor.document_sha256')=?)
    AND EXISTS (SELECT 1 FROM json_each(ds.envelope,'$.effect_adoption.surfaces') WHERE value=?)
    AND json_extract(ds.envelope,'$.exp')=? AND json_extract(ds.envelope,'$.exp')>unixepoch()
    AND ?>CAST(strftime('%s','now') AS INTEGER)*1000+CAST(substr(strftime('%f','now'),4,3) AS INTEGER)
    AND NOT EXISTS (SELECT 1 FROM json_each(ds.envelope,'$.revoked.agents') WHERE value=da.id)
    AND NOT EXISTS (SELECT 1 FROM json_each(ds.envelope,'$.revoked.consents') WHERE value=?))`,
    values:[...authority.guard.values,...installerGuard?.values ?? [],...enrollmentGuard?.values ?? [],principal.agent.id,principal.person.id,business,installation,seq,effectCatalogue,adoption.document_sha256,authority.owner,
      grant.catalogue === effectCatalogue ? null : grant.policyDigest,grant.policyDigest,surface,leaseExpiresAt / 1000,deadlineMs,principal.consent ?? null]}
}

export async function grantDecisionFence(rt:Runtime,state:PolicyState,principal:Principal,bound:EffectBinding,personId:string,deadline:number) {
  const identity = await effectIdentity(rt,state,principal)
  if (identity.nativeOwner !== personId || bound.nativeOwner && bound.nativeOwner !== personId ||
      bound.owner !== identity.authority.owner || bound.seq !== identity.seq ||
      bound.policyDigest !== identity.adoption.document_sha256 || !identity.adoption.surfaces.includes(bound.surface) ||
      !Number.isFinite(deadline) || deadline <= rt.now()) return held('approval_evidence_changed')
  return bindingFence(identity,principal,bound.surface,state.expires!,Math.min(principal.grant!.expires * 1000,deadline))
}
