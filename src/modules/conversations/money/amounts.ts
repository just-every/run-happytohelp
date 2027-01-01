export interface Amount {value:number;currency:string;written?:string}

/** Written on text that `plain` has already folded. The code is the one a company's policy uses. */
const currencies:Readonly<Record<string,string>>={
 EUR:'€|eur(?:os?|oa|on|a)?|ユーロ|유로|欧元',USD:'us\\$|\\$|usd|dollars?|dolares?|dollari|ドル|달러|美元|bucks',GBP:'£|gbp|pounds?|quid|sterling|pfund',
 CHF:'chf|franken|sfr',SEK:'sek|kronor',DKK:'dkk|kroner',NOK:'nok',PLN:'pln|zl|zlotych|zlote|zloty',CZK:'czk|kc|korun[ay]?',
 JPY:'¥|jpy|yen|円',TRY:'₺|tl|lira(?:si)?',INR:'₹|inr|rupees?',BRL:'r\\$|brl|reais',CAD:'c\\$|cad',AUD:'a\\$|aud',KRW:'₩|krw|원',CNY:'cny|rmb|元',
 // Read with a number only: the word alone means other things.
 cents:'cents?|pence|centimes?|centimos?|centesimi',crowns:'kr',
}
const code=Object.keys(currencies),any=code.map(key=>`(${currencies[key]})`).join('|')
const number='\\d{1,3}(?:[ .,\']\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?'
const edge='(?![\\p{L}])',start='(?<![\\p{L}\\p{N}])'
const before=new RegExp(`(?<![\\p{L}])(?:${any})\\s?(${number})(?![\\d%])`,'gu'),after=new RegExp(`(?<![\\d.,])(${number})(?:[,.]-|\\s?-)?\\s?(?:${any})(?:${edge}|(?<=[円元원]))`,'gu')
const named=new RegExp(`${start}(?:${code.filter(key=>key!=='crowns').map(key=>currencies[key]).join('|')})${edge}`,'u')

function value(text:string){
 const last=Math.max(text.lastIndexOf('.'),text.lastIndexOf(',')),decimals=last<0?0:text.length-last-1
 const whole=decimals===1||decimals===2?text.slice(0,last):text
 return Number(whole.replace(/\D/g,'')+(decimals===1||decimals===2?'.'+text.slice(last+1):''))
}
/** Every sum of money the text names in digits. */
export function amounts(text:string):Amount[]{
 const found:Amount[]=[]
 for(const match of text.matchAll(before))found.push({written:match[0],value:value(match[code.length+1]!),currency:code[match.slice(1,code.length+1).findIndex(Boolean)]!})
 for(const match of text.matchAll(after))found.push({written:match[0],value:value(match[1]!),currency:code[match.slice(2,code.length+2).findIndex(Boolean)]!})
 return found.filter((one,index)=>found.findIndex(other=>same(other,one))===index)
}
/** The text without the sums it names in digits. */
export const withoutAmounts=(text:string)=>text.replace(before,' ').replace(after,' ')
/** A currency without digits: "thirty euros". How much it is cannot be told. */
export const namesCurrency=(text:string)=>named.test(text)
export const same=(a:Amount,b:Amount)=>a.value===b.value&&a.currency===b.currency
/** The accounting code is for existing limit comparisons only. A bare dollar sign does not name a country. */
export function said(one:Amount,source:string){
 const token=one.written!
 const at=source.toLowerCase().indexOf(token)
 return at<0?token:source.slice(at,at+token.length)
}
