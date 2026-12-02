/** Zendesk's active flag distinguishes deleted people. Neither it nor verified
 * is evidence for a native session, staff membership or permission to mail. */
export function zendeskContactProfile(person: Record<string, any>, omissions: string[]) {
 const profile: Record<string, unknown> = {}
 for (const key of ['active', 'suspended']) {
  if (key in person && typeof person[key] !== 'boolean') throw new Error('invalid_user_lifecycle:' + key)
 }
 if (person.active === false || person.suspended === true) {
  profile.is_blocked = 1
  profile.zendesk_state = person.active === false ? 'deleted' : 'suspended'
 }
 const zone = person.iana_time_zone ?? person.time_zone
 if (zone != null) {
  try {
   if (typeof zone !== 'string' || !zone) throw new Error()
   new Intl.DateTimeFormat('en', {timeZone: zone})
   profile.timezone = zone
  } catch { omissions.push('user_timezone_unavailable') }
 }
 if (typeof person.locale === 'string') profile.locale = person.locale
 if (typeof person.phone === 'string' && person.phone.trim() && person.phone.length <= 320) profile.phone = person.phone
 return profile
}
