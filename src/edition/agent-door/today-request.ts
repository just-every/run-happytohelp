import type { SavedApproval } from '../../vendor/agent-base/modules/agent-door/approvals'
import { matchesRef } from '../../vendor/agent-base/modules/agent-door/people'
import { CATALOGUE } from '../../vendor/agent-base/modules/agent-door/policy/catalogue'
import type { ClassAndFacts, Person, Runtime } from '../../vendor/agent-base/modules/agent-door/types'

/** What the owner's Business needs to put a waiting request on their Today: whom it belongs to and what it was opened under. It
 * holds no words of the request. The Business reads those here, with its own signed read. */
export interface BusinessRequest {
  business: string; owner: string; installation: string; native_owner: string; actor: string
  tool: string; rule: string; id: string; decision: string; summary_sha256: string; effect: string; url: string; expires_at: string
  policy: { catalogue: string; revision: number; sequence: number; digest: string }
  classes: ClassAndFacts[]
}
/** The Business tool that takes it. */
export const BUSINESS_REQUEST_TOOL = 'native_approval.reference'

/** The owner of the Business, when the request's agent works for them and their yes alone answers it. */
export async function soleOwner(rt: Runtime, saved: SavedApproval): Promise<Person | null> {
  const { grant, person } = saved.principal, { people } = rt.options
  const owner = grant && await people.sponsor({ sub: grant.subject })
  if (!owner?.active || owner.id !== person.id) return null
  const member = await people.businessMember?.(owner)
  if (member?.role !== 'owner' || member.id !== grant!.subject) return null
  for (const ref of saved.approvers) if (!await matchesRef(rt, owner, person.id, ref)) return null
  return owner
}

/** The rule that asked, as the signed read names it: the company's policy for the first of a kind, or else the tool's own hold or
 * the owner's rule for small sums where the call met one, and the company's policy everywhere else. */
export const askingRule = (saved: SavedApproval) => !saved.standing && saved.evidence.company_policy?.rule ||
  saved.result.decision?.classes.find(item => item.do === 'approval' && item.rule)?.rule

/** The arguments the agent passes on, for any request that waits for the owner. They come from what was saved as it opened, so the
 * same call always gives the same ones. Null: no Business asked under the policy in force, or somebody beside its owner has to answer. */
export async function businessRequest(rt: Runtime, id: string, saved: SavedApproval): Promise<BusinessRequest | null> {
  if ('tombstone' in saved || saved.door !== 'mcp') return null
  const { principal } = saved, { grant } = principal, rule = askingRule(saved)
  if (principal.source !== 'business' || !rule || saved.evidence.effect || grant?.catalogue !== CATALOGUE || grant.revision !== saved.revision || !await soleOwner(rt, saved)) return null
  return { business: grant.business, owner: grant.subject, installation: grant.installation, native_owner: principal.person.id, actor: principal.agent.id,
    tool: saved.tool, rule, id, decision: saved.decision_id, summary_sha256: saved.summary_sha256, effect: saved.standing?.fingerprint ?? saved.digest,
    url: `${rt.options.origin}/agents/approvals/${id}`, expires_at: saved.expires_at,
    policy: { catalogue: grant.catalogue, revision: grant.revision, sequence: grant.seq, digest: grant.policyDigest }, classes: saved.classes }
}

/** A request in the tool's own words: whom it is for, exactly what goes out, and what else its page says. */
export interface AskWords { subject?: string; to?: string[]; text?: string; lines?: string[] }
const size = (text: string) => new TextEncoder().encode(JSON.stringify(text)).byteLength
/** The Business drops what cannot be seen, and refuses a whole answer over a line that is then empty. */
const seen = (text: string) => /[^\s\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(text)
/** As much of the text as fits, whole characters only. */
function cut(text: string, chars: number, bytes: number): string {
  let kept = text.slice(0, chars)
  while (size(kept) > bytes) kept = kept.slice(0, Math.floor(kept.length * Math.min(0.95, bytes / size(kept))))
  return /[\ud800-\udbff]$/.test(kept) ? kept.slice(0, -1) : kept
}
/** The words within what the Business takes. It refuses a whole answer over one that is longer, so `more` says that something was cut. */
export function askOf(title: string, words: AskWords) {
  let more = false
  const fit = (list: string[], chars: number, room: number) => {
    const kept: string[] = []
    for (const item of list.filter(seen)) {
      const line = cut(item, chars, room)
      if (line !== item) more = true
      if (kept.length === 50 || !seen(line)) { more = true; break }
      kept.push(line); room -= size(line)
    }
    return kept
  }
  const text = fit(words.text === undefined ? [] : [words.text], 30_000, 32_000)[0], lines = fit(words.lines ?? [], 1000, 12_000)
  const to = fit(words.to ?? [], 320, 8_000), subject = fit([words.subject ?? ''], 300, 1_800)[0]
  return { title: cut(title, 120, 720), ...(subject ? { subject } : {}), ...(to.length ? { to } : {}), ...(text ? { text } : {}),
    ...(lines.length ? { lines } : {}), ...(more ? { more: true } : {}) }
}
