import type {Env} from '../../platform/env'
import type {Diagnostic, SourceRecord} from '../import-kit/src/types'
import {object, nativeId} from './readers/common'
import {intercomPartId, intercomPartReason, intercomParts} from './readers/intercom-mapping'
import {recordKey, type PreparedMapping, type Run} from './types'

type EntityCounts = {input: number; mapped: number; alreadyPresent: number; notCarried: number}
type Omission = {kind: string; sourceId?: string; location: SourceRecord['location']; reason: string}
type Disposition = 'mapped' | 'alreadyPresent' | 'notCarried'

/** The standard plan counts top-level mapping results, including derived tags.
 * This receipt counts physical input and its nested history, with no bodies,
 * names, addresses, attachment URLs or native session information. */
export async function intercomReceipt(env: Env, run: Run, records: SourceRecord[], duplicateRows: SourceRecord[], prepared: PreparedMapping, invalid: Diagnostic[]) {
 const entities: Record<string, EntityCounts> = Object.create(null)
 const omissions: Omission[] = []
 const adminEmail = (record: SourceRecord) => {
  const p: unknown = record.payload
  return record.kind === 'admin' && object(p) && typeof p.email === 'string' ? p.email.trim().toLowerCase() : undefined
 }
 const emails = records.map(adminEmail).filter((email): email is string => !!email)
 const members = emails.length ? (await env.DB.prepare(`
  SELECT lower(u.email) AS email FROM memberships m JOIN users u ON u.id=m.user_id
  WHERE m.project_id=?1 AND lower(u.email) IN (SELECT value FROM json_each(?2))
 `).bind(run.project_id, JSON.stringify(emails)).all<{email: string}>()).results : []
 const active = new Set(members.map(member => member.email))
 const observedMembers = new Set<string>()
 function add(kind: string, disposition: Disposition, location: SourceRecord['location'], sourceId?: string, reason?: string) {
  const count = entities[kind] ??= {input: 0, mapped: 0, alreadyPresent: 0, notCarried: 0}
  count.input++
  count[disposition]++
  if (disposition === 'notCarried') omissions.push({kind, sourceId, location, reason: reason ?? 'intercom_record_has_no_native_mapping'})
 }
 function countRecord(record: SourceRecord, duplicate = false) {
  const key = recordKey(record)
  const payload: unknown = record.payload
  const p = object(payload) ? payload : {}
  const reason = duplicate
   ? prepared.rejections.get(key) === 'conflicting_duplicate_id' ? 'conflicting_duplicate_id' : 'identical_duplicate_id'
   : prepared.rejections.get(key) ?? prepared.omissions.get(key)?.at(-1)
  const effects = duplicate || prepared.rejections.has(key) ? [] : prepared.effects.get(key) ?? []
  const email = adminEmail(record)
  const mapped: Disposition = prepared.alreadyPresent?.has(key) ? 'alreadyPresent' : 'mapped'
  let disposition: Disposition = effects.length ? mapped : 'notCarried'
  if (!duplicate && !prepared.rejections.has(key) && email && active.has(email)) {
   if (observedMembers.has(email)) {
    add(record.kind, 'notCarried', record.location, record.sourceId, 'multiple_intercom_admins_match_same_native_member')
    return
   }
   observedMembers.add(email)
   disposition = 'alreadyPresent'
  }
  add(record.kind, disposition, record.location, record.sourceId, reason)
  if (record.kind !== 'conversation') return
  const effect = effects.find(effect => effect.targetKind === 'conversation')
  const tables = (effect?.value as {tables?: Record<string, {id: string}[]>} | undefined)?.tables
  const visible = new Set(tables?.messages?.map(row => row.id))
  const privateNotes = new Set(tables?.move_in_notes?.map(row => row.id))
  const parts = p.conversation_parts?.conversation_parts
  if (Array.isArray(parts)) parts.forEach((part,index) => {
   if (!object(part)) add('invalid-part','notCarried',{...record.location,pointer:`${record.location.pointer ?? ''}/conversation_parts/conversation_parts/${index}`},undefined,'conversation_part_invalid')
  })
  for (const {part, initial, pointer} of intercomParts(p)) {
   const location = {...record.location, pointer: (record.location.pointer ?? '') + pointer}
   const rawId = typeof part.id === 'string' || typeof part.id === 'number' ? String(part.id) : undefined
   const kind = initial || part.part_type === 'comment' ? 'message' : part.part_type === 'note' ? 'note' : 'event'
   const skipped = intercomPartReason(part, initial)
   const id = tables && !skipped ? nativeId(run.project_id, 'intercom', 'message', `${record.sourceId}:${intercomPartId(part, initial)}`) : undefined
   const carried = !!id && (kind === 'message' ? visible.has(id) : kind === 'note' && privateNotes.has(id))
   add(kind, carried ? mapped : 'notCarried', location, rawId, tables ? skipped : reason)
   if (Array.isArray(part.attachments)) part.attachments.forEach((attachment, index) => {
    const attachmentId = object(attachment) && (typeof attachment.id === 'string' || typeof attachment.id === 'number') ? String(attachment.id) : undefined
    add('attachment', 'notCarried', {...location, pointer: location.pointer + `/attachments/${index}`}, attachmentId,
     tables ? 'intercom_attachment_bytes_absent_from_export' : reason)
   })
  }
 }
 for (const record of records) if (record.kind !== 'tag-name') countRecord(record)
 for (const record of duplicateRows) countRecord(record, true)
 for (const diagnostic of invalid) {
  if (!diagnostic.location) throw new Error('invalid_record_location_missing')
  add('invalid-record','notCarried',diagnostic.location,diagnostic.sourceId,diagnostic.code)
 }
 return {entities, omissions}
}
