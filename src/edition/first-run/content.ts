import {appearanceSettings} from '../../modules/management/appearance-settings'

type Offer = {name: string; description?: string; minutes?: number; price?: number}
export interface CompanyContent {
 name?: string; about?: string; email?: string; phone?: string; address?: string; website?: string
 hours?: Record<string, string[]>; timeZone?: string; offers?: Offer[]; currency?: string; locale?: string
}

const weekdays = {mon:'Monday', tue:'Tuesday', wed:'Wednesday', thu:'Thursday', fri:'Friday', sat:'Saturday', sun:'Sunday'}

export function publicFields(company: CompanyContent) {
 const hours = Object.entries(weekdays).flatMap(([day, label]) => {
  const ranges = company.hours?.[day]
  return ranges ? [label + ' ' + (ranges.join(', ') || 'closed')] : []
 })
 const fields = Object.entries({
  welcome_message: company.about,
  support_email: company.email,
  support_phone: company.phone,
  support_address: company.address,
  support_website: company.website,
  support_hours: hours.length ? [...hours, company.timeZone].filter(Boolean).join('\n') : undefined,
 }).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '')
 return Object.entries(appearanceSettings(Object.fromEntries(fields)))
}

// Answers are plain text. An offer description must not become a Markdown image or a heading.
function plain(value: string) {
 return value.trim().replace(/\s+/g, ' ').replace(/[\\`*_{}\[\]()<>#+.!|~&-]/g, '\\$&')
}

export function offerArticles(company: CompanyContent) {
 const offers = company.offers ?? []
 const describe = (offer: Offer) => {
  const details = [
   typeof offer.description === 'string' && plain(offer.description),
   offer.minutes !== undefined && `Duration: ${offer.minutes} minutes.`,
   offer.price !== undefined && `Price: ${new Intl.NumberFormat(company.locale, {style: 'currency', currency: company.currency, maximumFractionDigits: 20}).format(offer.price)}.`,
  ].filter(Boolean)
  return details.join('\n\n')
 }
 if (offers.length > 2) return [{
  title: company.name ? `What does ${company.name} offer?` : 'What do we offer?',
  body: offers.map(offer => [`## ${plain(offer.name)}`, describe(offer)].filter(Boolean).join('\n\n')).join('\n\n'),
 }]
 return offers.map(offer => ({
  title: offer.name,
  body: [`${company.name ? plain(company.name) + ' offers' : 'We offer'} ${plain(offer.name)}.`, describe(offer)].filter(Boolean).join('\n\n'),
 }))
}
