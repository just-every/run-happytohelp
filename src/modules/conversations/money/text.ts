/** One spelling for every way of writing the same word: no accents, no markup inside a word, no invisible characters. */
export const plain=(text:string)=>text.normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g,'').replace(/(?<=\p{L})(?:\*\*|__|\*|_|`)(?=\p{L})/gu,'')
 .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC')
 .replace(/ß/g,'ss').replace(/ł/g,'l').replace(/ø/g,'o').replace(/æ/g,'ae').replace(/œ/g,'oe').replace(/ı/g,'i').replace(/[’‘`´]/g,"'").replace(/[^\S\n]+/g,' ')

/** Sentences, so that a word is read beside its own neighbours. A dot inside a number ends none. */
export const sentences=(text:string)=>text.split(/(?<=[!?。！？])|(?<=\.)(?=\s|$)|\n+/).map(part=>part.trim()).filter(Boolean)

const squeezed=(text:string)=>plain(text).replace(/[^\p{L}\p{N}]+/gu,' ').trim()
/** The reply without what it repeats from the customer. Only words the customer really wrote on this ticket are left out: marking
 * a line as a quote changes nothing by itself. */
export function withoutQuotes(reply:string,customer:readonly string[]){
 const wrote=customer.map(squeezed).join(' | ')
 const theirs=(text:string)=>{const words=squeezed(text);return !words||wrote.includes(words)}
 return reply.split('\n').map(line=>/^\s*>/.test(line)&&theirs(line.replace(/^[\s>]+/,''))?'':line).join('\n')
  .replace(/“([^”]{8,})”|„([^“”]{8,})[“”]|«([^»]{8,})»|"([^"\n]{8,})"/g,(whole,...parts)=>theirs(parts.slice(0,4).find(Boolean)??'')?' ':whole)
}
