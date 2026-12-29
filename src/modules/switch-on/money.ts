import {readDetails} from '../draft-sources/details'

/** Words that give something away or take it back, in the languages the detail reader knows. */
const gives=/refund|reimburs|credit(?!\s*(?:card|note))|discount|voucher|goodwill|waive|free of charge|(?:for|week|weeks|month|months|days?|extra)\s+free\b|\bfree\s+(?:\w+\s+)?(?:week|month|day|year)|erstatt|gutschr|rabatt|kostenlos|gratis|rembours|remise|avoir\b|gratuit|offert|reembols|descuento|gratuit|rimbors|sconto|terugbeta|korting|estorn|desconto/i

// A completed refund is a claim of its own. The same sum can still be pending.
const claims=(text:string)=>readDetails(text,null).details.flatMap(({value})=>
 value.kind==='amount'?[String(Math.round(value.amount*100))]:value.kind==='refund'&&!value.not?['refunded']:[])

/** Check ungraded proposals too. Matching figures alone cannot establish agreement. */
export function checkMoney(own:string,real:string,graded:boolean){
 const gift=gives.test(own)
 if(!gift&&!/\d/.test(own))return null
 if(gift&&!gives.test(real))return real?'different':'unverified'
 const proposed=claims(own)
 if(!gift&&!proposed.length)return null
 if(!real)return 'unverified'
 if(proposed.length){
  const there=new Set(claims(real))
  if(proposed.some(value=>!there.has(value)))return 'different'
 }
 return graded?null:'ungraded'
}
