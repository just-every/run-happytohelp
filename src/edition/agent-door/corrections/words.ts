import {quoted} from '../../../modules/outside-desk/words'

/** Whether these words stand in a text, whatever its case, marks and spaces. Nothing here decides that two texts mean the same: that is
 * for the agent to judge. */
export const stands=(text:string,part:string)=>quoted(text,part)!==null
const words=(text:string)=>text.match(/[\p{L}\p{N}]+/gu)??[]
/** Long enough to be known again as the same words. A language that sets no spaces is measured in characters. */
export const telling=(text:string)=>words(text).length>=5||words(text).join('').length>=22
export const sentences=(text:string)=>text.split(/(?<=[.!?…])\s+|(?<=[。！？])|\n+/u).map(part=>part.trim()).filter(Boolean)
/** What a refused text said and the words a person sent in its place do not. */
export const refusedWords=(wrote:string,sent:string|null)=>[...new Set(sentences(wrote).filter(part=>telling(part)&&(sent===null||!stands(sent,part))))]
/** The sentence of a text that holds these words, or the words themselves where they run over more than one. */
export const sentenceWith=(text:string,part:string)=>sentences(text).find(sentence=>stands(sentence,part))??part
/** The longest word, by which the database finds texts that may hold them. */
export const marker=(part:string)=>words(part).reduce((longest,word)=>word.length>longest.length?word:longest,'')
export const day=(at:number)=>new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(at))
