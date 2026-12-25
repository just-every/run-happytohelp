import { usage, usageToday } from '../agent-door/audit.ts'
import { verifyJws } from '../agent-door/credentials.ts'
import { error, json } from '../agent-door/errors.ts'
import { CATALOGUE } from '../agent-door/policy/catalogue.ts'
import { decide } from '../agent-door/policy/decide.ts'
import { type PolicyDocument, validateDocument } from '../agent-door/policy/document.ts'
import type { AgentDoorOptions, CompanyPolicyDecision, Principal, Runtime } from '../agent-door/types.ts'
import { PAUSED_BY_BUSINESS } from './begin.ts'
import type { Ask } from './setting.mjs'

/** `document`: what the Business signed last. `rules`: what the owner saved here since the setting began. */
export interface Limits { business: string | null; revision: number | null; document: PolicyDocument | null; rules: PolicyDocument | null }
export async function readLimits(db: D1Database): Promise<Limits> {
  const row = await db.prepare('SELECT asks.business,asks.revision,asks.document,door.local_document AS rules FROM agent_door_business_asks asks LEFT JOIN agent_door_state door ON door.id=1 WHERE asks.id=1')
    .first<{ business: string | null; revision: number | null; document: string | null; rules: string | null }>()
  const read = (text?: string | null) => text ? JSON.parse(text) as PolicyDocument : null
  return { business: row?.business ?? null, revision: row?.revision ?? null, document: read(row?.document), rules: read(row?.rules) }
}

const claims = ['v', 'iss', 'aud', 'sub', 'business', 'seq', 'revision', 'paused', 'catalogue', 'document', 'iat', 'exp']
const ids = (value: unknown): value is string[] => Array.isArray(value) && value.every(id => typeof id === 'string' && id.trim())

/** A signed policy of a Business that may only ask. It is kept apart from the owner's own rules, which stand whatever it says: its
 * document can only refuse or hold a call they let through. Its pause stops every agent. Its end takes back that pause alone. A pause
 * that comes without the rules in force leaves the last ones as limits. */
export async function takeLimits(rt: Runtime, ask: Ask, policy: unknown): Promise<Response> {
  const { trust } = ask, { db } = rt.options
  const value = trust && typeof policy === 'string' ? await verifyJws(policy, 'rer-agent-policy+jwt', trust.publicKeys) : null
  if (!value || claims.some(name => !Object.hasOwn(value, name)) || value.v !== 1 || value.iss !== trust!.issuer || value.aud !== trust!.appOrigin || value.sub !== trust!.installationId ||
    typeof value.business !== 'string' || !value.business || typeof value.paused !== 'boolean' || !Number.isSafeInteger(value.seq) || Number(value.seq) < 0 ||
    !Number.isSafeInteger(value.iat) || !Number.isSafeInteger(value.exp) || Number(value.exp) * 1000 <= rt.now() || value.revision !== null && !Number.isSafeInteger(value.revision)) return error('policy_invalid')
  const revoked = value.revoked as { agents?: unknown } | undefined
  if (revoked !== undefined && !ids(revoked?.agents)) return error('policy_invalid')
  let document: PolicyDocument | null = null
  // Rules over classes this tool does not use would limit nothing, so they are not taken for limits.
  if (value.document !== null && value.catalogue === CATALOGUE) try { document = validateDocument(value.document) } catch { return error('policy_document_invalid') }
  // Stop or Pause can come alone, to a tool that has not proved itself. It names the revision in force and brings no document, and says
  // nothing about the rules, so what is kept here stands. A Business without rules has no revision to name.
  const alone = value.document === null && value.revision !== null, text = document && JSON.stringify(document)
  const turn = crypto.randomUUID(), taken = 'EXISTS(SELECT 1 FROM agent_door_business_asks WHERE id=1 AND turn=?)'
  const next = await db.prepare('SELECT seq,iat,business FROM agent_door_business_asks WHERE id=1').first<{ seq: number; iat: number; business: string | null }>()
  if (!next || next.business !== null && next.business !== value.business) return error('policy_invalid')
  if (Number(value.seq) === next.seq && Number(value.iat) >= next.iat) {
    // The rules can follow under the same number, once the tool has proved itself. The pause stays as the owner left it since.
    if (text) await db.prepare('UPDATE agent_door_business_asks SET iat=?,revision=?,document=? WHERE id=1 AND business=? AND seq=? AND iat<=? AND document IS NOT ?')
      .bind(value.iat, value.revision, text, value.business, value.seq, value.iat, text).run()
    return adopted(rt, value)
  }
  if (Number(value.seq) <= next.seq) return error('policy_stale', 409)
  const [stored] = await db.batch([
    db.prepare(`UPDATE agent_door_business_asks SET turn=?,business=?,seq=?,iat=?${alone ? '' : ',revision=?,document=?'} WHERE id=1 AND seq<? AND (business IS NULL OR business=?)`)
      .bind(turn, value.business, value.seq, value.iat, ...alone ? [] : [value.revision, text], value.seq, value.business),
    db.prepare(value.paused
      ? `INSERT INTO agent_door_state(id,local_paused) SELECT 1,${PAUSED_BY_BUSINESS} WHERE ${taken} ON CONFLICT(id) DO UPDATE SET local_paused=excluded.local_paused WHERE agent_door_state.local_paused=0`
      : `UPDATE agent_door_state SET local_paused=0 WHERE id=1 AND local_paused=${PAUSED_BY_BUSINESS} AND ${taken}`).bind(turn),
    db.prepare(`UPDATE agent_door_agents SET revoked=1 WHERE id IN (SELECT value FROM json_each(?)) AND ${taken}`).bind(JSON.stringify(revoked?.agents ?? []), turn),
  ])
  return stored!.meta.changes ? adopted(rt, value) : error('policy_stale', 409)
}
const adopted = (rt: Runtime, { seq, revision }: Record<string, unknown>) => json({ adopted: { seq, revision }, door: { classes: [...new Set(rt.tools.flatMap(tool => tool.classes))].sort()
  .map(cls => ({ class: cls, tools: rt.tools.filter(tool => tool.classes.includes(cls)).map(tool => tool.name).sort().slice(0, 20) })) } })

const allows: CompanyPolicyDecision = { decision: 'allow', rule: 'owner-rules', revision: '1' }
const holds = (rule: string, wait: string): CompanyPolicyDecision => ({ decision: 'hold', rule, revision: '1', approvers: ['role:owner'], wait })
const strictness = { allow: 0, hold: 1, deny: 2 }
const stricter = (a: CompanyPolicyDecision, b: CompanyPolicyDecision) => strictness[b.decision] > strictness[a.decision] ? b : a

/** Whether the owner's own rules let this message go by itself: the rule that decides what leaves the company is one for that, and
 * lets it go. A rule for everything does not say it. */
const letsSend = (rules: PolicyDocument | null, classes: readonly { readonly class: string; readonly rule: string | null }[]) => {
  const deciding = classes.find(item => item.class === 'external')?.rule, rule = deciding ? rules?.rules.find(rule => rule.id === deciding) : undefined
  return rule?.class === 'external' && (rule.do === 'autonomous' || rule.do === 'review')
}

/** The app's own company rule, and beside it what waits for the owner, because no rule of theirs lets it go, and the last limits of
 * the Business. */
export function limitedPolicy(options: AgentDoorOptions, limits: Limits): NonNullable<AgentDoorOptions['companyPolicy']> {
  const own = options.companyPolicy as (NonNullable<AgentDoorOptions['companyPolicy']> & { applies?(tool: string, args: Record<string, unknown>): boolean }) | undefined
  const asks = new Set(options.tools.filter(tool => options.ownKeys?.ask?.includes(tool.scope) && tool.classes.some(cls => cls !== 'standard')).map(tool => tool.name))
  const applies = (tool: string, args: Record<string, unknown>) => own !== undefined && own.applies?.(tool, args) !== false
  return { ...{ applies: (tool: string, args: Record<string, unknown>) => applies(tool, args) || asks.has(tool) || limits.document !== null },
    async decide(input, ctx) {
      let said = applies(input.tool, input.args as Record<string, unknown>) ? await own!.decide(input, ctx) : allows
      if (asks.has(input.tool) && !letsSend(limits.rules, input.policy.classes)) said = stricter(said, holds('owner-answers', 'P30D'))
      if (!limits.document) return said
      const rt: Runtime = { options, tools: options.tools, now: options.now ?? Date.now }, principal = ctx as unknown as Principal
      const decision = decide({ document: limits.document, revision: limits.revision, usageToday: usageToday(await usage(rt, limits.document, principal)),
        call: { seed: options.seed, specialist: principal.agent.specialist ?? null, agent: principal.agent.id, classes: [...input.classes] } })
      const rule = `business:${decision.classes.find(item => item.do === decision.result)?.rule ?? 'policy'}`.slice(0, 200)
      return stricter(said, decision.result === 'blocked' ? { decision: 'deny', rule, revision: '1' } : decision.result === 'approval' ? holds(rule, decision.wait ?? 'P30D') : allows)
    } }
}
