import { CATALOGUE, CATALOGUE_V2 } from './policy/catalogue.ts'
import { document_sha256 } from './policy/document.ts'
import type { PolicyState, Principal, Trust } from './types.ts'

type Predecessor = NonNullable<PolicyState['effectAdoption']>['predecessor']

/** Only the receiver's last verified, running policy can supply former authority. */
export async function priorPolicy(prior: Record<string, any> | null, trust: Trust, business: string, revision: number, now: number): Promise<Predecessor> {
  if (!prior || prior.iss !== trust.issuer || prior.aud !== trust.appOrigin ||
      prior.sub !== trust.installationId || prior.business !== business) return
  if (prior.catalogue === CATALOGUE_V2) {
    return prior.revision === revision ? prior.effect_adoption?.predecessor : undefined
  }
  if (prior.catalogue !== CATALOGUE || prior.document?.catalogue !== CATALOGUE || prior.paused !== false ||
      !Number.isSafeInteger(prior.seq) || !Number.isSafeInteger(prior.revision) || prior.revision >= revision ||
      !Number.isSafeInteger(prior.exp) || prior.exp * 1000 <= now) return
  return { seq: prior.seq, revision: prior.revision, document: prior.document,
    document_sha256: await document_sha256(prior.document), ...(prior.revoked ? {revoked: prior.revoked} : {}) }
}

export function grantMatchesPolicy(state: PolicyState, principal: Principal) {
  const grant = principal.grant, adoption = state.effectAdoption
  if (!grant || !adoption) return false
  if (grant.catalogue === CATALOGUE_V2) {
    return grant.seq === state.seq && grant.revision === state.revision && grant.policyDigest === adoption.document_sha256
  }
  const previous = adoption.predecessor
  return grant.catalogue === CATALOGUE && !!previous && previous.seq === grant.seq && previous.revision === grant.revision &&
    previous.document_sha256 === grant.policyDigest && !previous.revoked?.agents.includes(principal.agent.id) &&
    !(principal.consent && previous.revoked?.consents.includes(principal.consent))
}

export function decisionDocument(state: PolicyState, principal: Principal) {
  return state.effectAdoption && principal.grant?.catalogue === CATALOGUE
    ? state.effectAdoption.predecessor?.document ?? null : state.document
}
