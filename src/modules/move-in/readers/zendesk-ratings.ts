import type {SourceRecord} from '../../import-kit/src/types'
import {object, sourceId, time} from './common'

/** A rating list is optional. Join only a unique, concordant source row to its
 * own ticket and requester. Feedback remains historical, including offer states. */
export function ticketRatings(records: SourceRecord[], conflicts?: ReadonlySet<string>) {
 const byTicket = new Map<string, Map<string, SourceRecord>>()
 for (const record of records) {
  if (record.kind !== 'satisfaction_rating') continue
  const ticketId = String((record.payload as any).ticket_id)
  const rows = byTicket.get(ticketId) ?? new Map<string, SourceRecord>()
  rows.set(record.sourceId, record)
  byTicket.set(ticketId, rows)
 }
 return (ticket: Record<string, any>, omissions: string[]) => {
  const embedded = ticket.satisfaction_rating
  const rows = byTicket.get(String(ticket.id))
  if (!rows) return embedded
  const row = rows.values().next().value!
  const rating = row.payload as Record<string, any>
  if (rows.size !== 1 || conflicts?.has('satisfaction_rating/' + row.sourceId) ||
      String(rating.requester_id) !== String(ticket.requester_id) || rating.requester_id == null ||
      (embedded != null && (!object(embedded) || (embedded.id != null && String(embedded.id) !== row.sourceId) ||
       embedded.score !== rating.score || (embedded.comment != null && rating.comment != null && embedded.comment !== rating.comment)))) {
   omissions.push('satisfaction_supplement_conflict')
   return embedded
  }
  try {
   sourceId(rating.id, 'zendesk')
   time(rating.created_at, 'iso')
   time(rating.updated_at, 'iso')
  } catch {
   omissions.push('satisfaction_supplement_invalid')
   return embedded
  }
  return {...rating, ...embedded, id: rating.id, comment: embedded?.comment ?? rating.comment, created_at: rating.created_at, updated_at: rating.updated_at}
 }
}
