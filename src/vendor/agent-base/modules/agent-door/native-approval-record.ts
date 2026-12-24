import type { ApprovalMark, ApprovalRecord, SavedApproval } from './approvals.ts'
import { settled } from './interrupted.ts'
import type { Principal, Runtime } from './types.ts'
import { canonical } from './policy/document.ts'

export type NativeLookup =
  | {manager: string; principal: Principal; key: string}
  | {manager: string; business: string; owner: string; approval: string; decision: string; ownerAuthority?: boolean; policyChange?: boolean; describe?: boolean}

interface RecordRow extends ApprovalRecord { audit: string; digest: string; key: string }

/** Both lookups converge on the original idempotency claim and its creating audit. */
export async function nativeApprovalRecord(rt: Runtime, lookup: NativeLookup) {
  const scoped = 'principal' in lookup
  const read = () => rt.options.db.prepare(`SELECT p.id,p.version,p.state,p.saved,p.approvals,p.result,a.row AS audit,c.digest,c.key
    FROM agent_door_calls c
    JOIN agent_door_audit a ON a.id=c.decision_id AND a.agent=c.agent
    JOIN agent_door_approvals p ON p.id=json_extract(a.row,'$.approval.id')
    WHERE c.agent=? AND ${scoped ? 'c.key=?' : 'p.id=? AND a.id=?'}
    AND json_extract(p.saved,'$.decision_id')=a.id AND json_extract(a.row,'$.replay_of') IS NULL
    AND (json_type(a.evidence,'$.effect')='object' OR json_type(p.saved,'$.standing')='object' OR json_type(p.saved,'$.evidence.company_policy')='object')
    AND json_extract(a.evidence,'$.effect') IS json_extract(p.saved,'$.evidence.effect')
    AND json_extract(a.row,'$.outcome')='pending' AND json_extract(a.row,'$.decision')='approval'
    AND json_extract(a.row,'$.tombstone') IS NULL AND json_extract(p.saved,'$.tombstone') IS NULL`)
    .bind(lookup.manager,...scoped ? [lookup.key] : [lookup.approval,lookup.decision]).first<RecordRow>()
  let row = await read()
  if (row && await settled(rt,row) !== row) row = await read()
  if (!row) return null
  const saved: SavedApproval = JSON.parse(row.saved), audit = JSON.parse(row.audit)
  const original = saved.principal, grant = original.grant, approval = saved.result.approval
  if (saved.door !== 'mcp' || !rt.options.nativeApprovalRead?.includes(saved.tool) || original.source !== 'business' || !grant ||
      !original.consent || !original.clientId || original.agent.id !== lookup.manager || saved.digest !== row.digest ||
      row.key !== saved.key || row.key !== saved.claimKey || audit.idempotency_key !== saved.key ||
      audit.id !== saved.decision_id || audit.agent.id !== lookup.manager || audit.sponsor.id !== original.person.id ||
      audit.tool !== saved.tool || audit.client_id !== original.clientId || audit.consent !== original.consent ||
      audit.revision !== saved.revision || approval?.id !== row.id || saved.result.decision?.id !== saved.decision_id ||
      approval.url !== rt.options.origin+'/agents/approvals/'+row.id || approval.expires_at !== saved.expires_at) return null
  if (scoped) {
    const caller = lookup.principal
    if (caller.source !== 'business' || caller.agent.id !== original.agent.id || caller.person.id !== original.person.id ||
        caller.consent !== original.consent || caller.clientId !== original.clientId || canonical(caller.grant ?? null) !== canonical(grant) ||
        canonical([...caller.scopes].sort()) !== canonical([...original.scopes].sort())) return null
  } else if (lookup.business !== grant.business || lookup.owner !== grant.subject) return null
  const named = 'person:'+grant.subject
  const answered = (JSON.parse(row.approvals) as ApprovalMark[]).map(mark => Date.parse(mark.at))
  // A company rule asks beside the policy, whatever that says. Whether the owner alone answers is judged with the people of now.
  const held = saved.evidence.effect || saved.standing ? undefined : saved.evidence.company_policy
  if (held) return {id:row.id, version:row.version, state:row.state, answered, saved, grant, rule:held.rule, named, held:true}
  const rules = saved.result.decision.classes.filter(entry => entry.do === 'approval')
  if (saved.approvers.length !== 1 || saved.approvers[0] !== named || rules.length !== 1 || !rules[0]?.rule) return null
  return {id:row.id, version:row.version, state:row.state, answered, saved, grant, rule:rules[0].rule, named, held:false}
}

export type NativeRecord = NonNullable<Awaited<ReturnType<typeof nativeApprovalRecord>>>

/** Recheck the read against the same approval, audit and current policy lease at its last DB boundary. */
export async function currentNativeRecord(rt: Runtime, record: NonNullable<Awaited<ReturnType<typeof nativeApprovalRecord>>>,
  lease: number, guard: {sql: string; values: Array<string | number | null>}, seq = record.grant.seq) {
  const {id,version,state,saved} = record
  return !!await rt.options.db.prepare(`SELECT 1 FROM agent_door_approvals p JOIN agent_door_audit a ON a.id=?
    JOIN agent_door_state ds ON ds.id=1 JOIN agent_door_agents agent ON agent.id=?
    WHERE p.id=? AND p.version=? AND p.state=? AND json_extract(p.saved,'$.summary_sha256')=?
    AND json_extract(p.saved,'$.decision_id')=a.id AND json_extract(a.row,'$.approval.id')=p.id
    AND json_extract(a.row,'$.tombstone') IS NULL AND json_extract(p.saved,'$.tombstone') IS NULL
    AND json_extract(a.evidence,'$.effect') IS json_extract(p.saved,'$.evidence.effect')
    AND ds.local_paused=0 AND json_extract(ds.envelope,'$.paused')=0
    AND json_extract(ds.envelope,'$.exp')*1000=? AND json_extract(ds.envelope,'$.seq')=?
    AND agent.revoked=0 AND agent.sponsor=?
    AND NOT EXISTS (SELECT 1 FROM json_each(ds.envelope,'$.revoked.agents') WHERE value=agent.id)
    AND NOT EXISTS (SELECT 1 FROM json_each(ds.envelope,'$.revoked.consents') WHERE value=?)
    AND (${guard.sql})`).bind(saved.decision_id,saved.principal.agent.id,id,version,state,saved.summary_sha256,
      lease,seq,saved.principal.person.id,saved.principal.consent!,...guard.values).first()
}

export function nativeProjection(record: NonNullable<Awaited<ReturnType<typeof nativeApprovalRecord>>>, observation: {
  nativeOwner: string; effect: string; now: number; lease: number; actBy: number; ownerResponse: boolean; manager: boolean; ended?: boolean; standing?: boolean
  decidedUnder?: {catalogue: string; revision: number; sequence: number; digest: string}
}) {
  const {id, saved, grant, named, rule, state} = record
  const {nativeOwner, effect, now, lease, actBy, ownerResponse} = observation
  const iso = (instant: number) => new Date(instant).toISOString()
  return {
    v:1, business:grant.business, installation:grant.installation, owner:grant.subject,
    native_owner:nativeOwner, sponsor:saved.principal.person.id, actor:saved.principal.agent.id,
    approval:id, decision:saved.decision_id, tool:saved.tool, rule, summary_sha256:saved.summary_sha256,
    effect, named_approver:named, path:'/agents/approvals/'+id,
    policy:{catalogue:grant.catalogue, revision:grant.revision, sequence:grant.seq, digest:grant.policyDigest},
    state:observation.ended ? 'ended' : state, local_stopped:false, business_stopped:false, observed_at:iso(now),
    grant_expires_at:iso(grant.expires*1000), lease_expires_at:iso(lease),
    approval_expires_at:saved.expires_at, act_by:iso(actBy),
    ...(ownerResponse ? {owner_authority:'native_owner'} : {}),
    // A first ask of a kind: the signed read attests it; the manager's own read carries the words Platform quotes.
    ...(saved.standing ? observation.manager ? {summary:saved.summary} : {standing:observation.standing ?? true} : {}),
    ...(observation.decidedUnder ? {decided_under:observation.decidedUnder} : {}),
  }
}
