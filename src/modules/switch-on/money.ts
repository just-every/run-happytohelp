import {readDetails} from '../draft-sources/details'

/** Words that give something away or take it back, in the languages the detail reader knows. */
const gives=/refund|reimburs|credit(?!\s*(?:card|note))|discount|voucher|goodwill|waive|free of charge|(?:for|week|weeks|month|months|days?|extra)\s+free\b|\bfree\s+(?:\w+\s+)?(?:week|month|day|year)|erstatt|gutschr|rabatt|kostenlos|gratis|rembours|remise|avoir\b|gratuit|offert|reembols|descuento|gratuit|rimbors|sconto|terugbeta|korting|estorn|desconto/i

/** What an answer says about money that the real one does not: an amount it names, or something given that the other never mentions. */
export function moneyOnlyIn(own:string,real:string){
 const amounts=(text:string)=>readDetails(text,null).details.flatMap(({value})=>value.kind==='amount'?[Math.round(value.amount*100)]:[])
 const there=new Set(amounts(real))
 return amounts(own).some(amount=>!there.has(amount))||gives.test(own)&&!gives.test(real)
}
