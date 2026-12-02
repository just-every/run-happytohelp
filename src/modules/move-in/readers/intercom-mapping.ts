import {object, sourceId} from './common'

/** These fields describe historical delivery and consent in Intercom. They
 * neither verify a HappyToHelp identity nor grant a permission to send. */
export function intercomContactMetadata(contact: Record<string, unknown>, omissions: string[]) {
 const fields = ['unsubscribed_from_emails', 'has_hard_bounced', 'marked_email_as_spam'] as const
 const delivery = Object.fromEntries(fields.flatMap(field => typeof contact[field] === 'boolean' ? [[field, contact[field]]] : []))
 const suppress = fields.some(field => contact[field] === true)
 if (!suppress && Object.hasOwn(delivery, 'unsubscribed_from_emails')) omissions.push('intercom_email_subscription_retained_as_source_preference')
 return {
  ...(suppress ? {portal_notification_emails:0} : {}),
  ...(Object.keys(delivery).length ? {intercom_email_preferences: delivery} : {}),
  ...(typeof contact.phone === 'string' && contact.phone.trim() && contact.phone.length <= 320 ? {phone: contact.phone} : {})
 }
}

export function intercomChannel(conversation: Record<string, any>, omissions: string[]) {
 const initial: unknown = conversation.channel?.initial
 if (initial == null && ['email','messenger'].includes(conversation.source?.type)) return conversation.source.type as string
 if (initial === 'email' || initial === 'messenger') return initial
 omissions.push(typeof initial === 'string' ? 'intercom_channel_has_no_native_equivalent' : 'intercom_initial_channel_unavailable')
 return typeof initial === 'string' && initial.trim() ? initial : 'unknown'
}

export function intercomPartReason(part: Record<string, unknown>, initial: boolean): string | undefined {
 if (Object.hasOwn(part,'redacted') && typeof part.redacted !== 'boolean') return 'intercom_redaction_flag_invalid'
 if (part.redacted === true) return 'intercom_content_redacted'
 if (!initial && part.part_type !== 'comment' && part.part_type !== 'note') return 'intercom_history_event_has_no_native_equivalent'
 if (part.body == null || typeof part.body === 'string' && !part.body.trim()) return 'intercom_message_has_no_exported_text'
}

export function intercomPartId(part: Record<string, unknown>, initial: boolean) {
 const id = initial && part.id == null ? 'unidentified' : sourceId(part.id, 'intercom')
 return initial ? `source:${id}` : id
}

export function intercomParts(conversation: Record<string, any>) {
 const result: {part: Record<string, unknown>; initial: boolean; pointer: string}[] = []
 if (object(conversation.source)) result.push({part: conversation.source, initial: true, pointer: '/source'})
 const parts: unknown = conversation.conversation_parts?.conversation_parts
 if (Array.isArray(parts)) parts.forEach((part, index) => {
  if (object(part)) result.push({part, initial: false, pointer: `/conversation_parts/conversation_parts/${index}`})
 })
 return result
}
