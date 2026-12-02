import {requiredString} from '../../platform/db'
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

function offerPrice(price: number, {currency, locale}: CompanyContent) {
 if (!Number.isFinite(price) || price < 0) throw new Error('Offer price must be a finite, nonnegative amount.')
 const options = {style:'currency', currency} as const
 const money = new Intl.NumberFormat(locale, options)
 const digits = money.resolvedOptions().maximumFractionDigits
 // Use the currency's normal precision unless that would change the quoted rate.
 if (Number(price.toFixed(digits)) === price) return money.format(price)
 return new Intl.NumberFormat(locale, {...options, maximumSignificantDigits:21}).format(price)
}

export function offerArticles(company: CompanyContent) {
 const offers = company.offers ?? []
 const describe = (offer: Offer) => {
  const details = [
   typeof offer.description === 'string' && plain(offer.description),
   offer.minutes !== undefined && `Duration: ${offer.minutes} minutes.`,
   offer.price !== undefined && `Price: ${offerPrice(offer.price, company)}.`,
  ].filter(Boolean)
  return details.join('\n\n')
 }
 const articles = offers.length > 2 ? [{
  title: company.name ? `What does ${company.name} offer?` : 'What do we offer?',
  body: offers.map(offer => [`## ${plain(offer.name)}`, describe(offer)].filter(Boolean).join('\n\n')).join('\n\n'),
 }] : offers.map(offer => ({
  title: offer.name,
  body: [`${company.name ? plain(company.name) + ' offers' : 'We offer'} ${plain(offer.name)}.`, describe(offer)].filter(Boolean).join('\n\n'),
 }))
 for (const article of articles) requiredString(article.body, 'offer guide content (up to 100000 characters)', 100000)
 return articles
}
