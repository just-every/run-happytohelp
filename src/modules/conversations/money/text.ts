// An address is not something the company says. One that hands out a discount by itself is.
const address=/(?:https?:\/\/|www\.)[!-~]*[\w/=]|(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,5}|(?<![\w.-])[\w-]{1,63}(?:\.[\w-]{1,63}){0,4}\.[a-z]{2,24}\/(?:[!-~]*[\w/=])?/gi
const withoutAddresses=(text:string)=>text.replace(address,found=>/\/discount\/\w|[?&](?:discount|coupon|promo|voucher)\w{0,12}=\w/i.test(found)?' discount ':' ')
/** One spelling for every way of writing the same word: no accents, no markup inside a word, no invisible characters, no links. */
export const plain=(text:string)=>withoutAddresses(text.normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g,'')).replace(/(?<=\p{L})(?:\*\*|__|\*|_|`)(?=\p{L})/gu,'')
 .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC')
 .replace(/ß/g,'ss').replace(/ł/g,'l').replace(/ø/g,'o').replace(/æ/g,'ae').replace(/œ/g,'oe').replace(/ı/g,'i').replace(/[’‘`´]/g,"'").replace(/[^\S\n]+/g,' ')

/** Sentences, so that a word is read beside its own neighbours. A dot inside a number ends none. */
export const sentences=(text:string)=>text.split(/(?<=[!?。！？])|(?<=\.)(?=\s|$)|\n+/).map(part=>part.trim()).filter(Boolean)

/** Only its words, for comparing. */
export const squeezed=(text:string)=>plain(text).replace(/[^\p{L}\p{N}]+/gu,' ').trim()
/** The reply without what it repeats from the customer. Only words the customer really wrote on this ticket are left out: marking
 * a line as a quote changes nothing by itself. */
export function withoutQuotes(reply:string,customer:readonly string[]){
 const wrote=customer.map(squeezed).join(' | ')
 const theirs=(text:string)=>{const words=squeezed(text);return !words||wrote.includes(words)}
 return reply.split('\n').map(line=>/^\s*>/.test(line)&&theirs(line.replace(/^[\s>]+/,''))?'':line).join('\n')
  .replace(/“([^”]{8,})”|„([^“”]{8,})[“”]|«([^»]{8,})»|"([^"\n]{8,})"/g,(whole,...parts)=>theirs(parts.slice(0,4).find(Boolean)??'')?' ':whole)
}
