import {escapeHtml as e} from './html'

export type SupportContact = {
 support_email?: string; support_phone?: string; support_address?: string
 support_website?: string; support_hours?: string
}

export function supportContact(settings: SupportContact) {
 const {support_email: email, support_phone: phone, support_address: address,
  support_website: website, support_hours: hours} = settings
 const lines = [
  email && `<p>Email: <a href="mailto:${e(encodeURIComponent(email).replace('%40','@'))}">${e(email)}</a></p>`,
  phone && `<p>Phone: ${e(phone)}</p>`,
  address && `<p>Address: ${e(address)}</p>`,
  website && /^https?:\/\//i.test(website) && `<p>Website: <a href="${e(website)}">${e(website)}</a></p>`,
  hours && `<p><strong>Opening hours</strong><br>${e(hours).replaceAll('\n','<br>')}</p>`,
 ].filter(Boolean)
 return lines.length ? `<section aria-label="Support contact details">${lines.join('')}</section>` : ''
}
