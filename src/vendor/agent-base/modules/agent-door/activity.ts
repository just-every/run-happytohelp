import type { AuditRow } from './audit.ts'
import { activityOutcome, approvalStatus } from './page-words.ts'
import type { Runtime } from './types.ts'

export interface Work { row: string; state: string | null; expires: string; code: string | null; did: string | null; item: string | null }

/** What became of a call. The admission audit stays as history; a request that waited shows its current state. */
export function workStatus(rt: Runtime, record: Work, row: AuditRow): string {
  if (record.state && (row.outcome === 'pending' || row.outcome === 'running')) {
    const late = record.state === 'pending' && Date.parse(record.expires) <= rt.now()
    return approvalStatus(late ? 'expired' : record.state, record.code, false, false)
  }
  return activityOutcome(row.decision, row.outcome, row.code)
}
