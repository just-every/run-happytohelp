/** Comparing what the agent wrote with what a person sent. Case, spaces and marks do not make it another text. */
export const plainText=(text:string)=>text.replace(/\r\n?/g,'\n').trim()
const wordsOf=(text:string)=>text.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
export const sameWords=(a:string,b:string)=>wordsOf(a).join(' ')===wordsOf(b).join(' ')
/** How much two texts share, from 0 to 1: twice the words they have in common over all their words. */
export function likeness(a:string,b:string){
 const left=wordsOf(a),right=wordsOf(b),count=new Map<string,number>()
 for(const word of left)count.set(word,(count.get(word)??0)+1)
 let shared=0
 for(const word of right){const rest=count.get(word)??0;if(rest){shared++;count.set(word,rest-1)}}
 return left.length+right.length?2*shared/(left.length+right.length):1
}
/** Letters and digits alone, so that a quotation is found again whatever its case, marks and spaces. */
const bare=(text:string)=>text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'')
/** The quoted words of a text as one line, with dots where the text goes on, or null when they do not stand in it. */
export function quoted(text:string,part:string){
 const whole=bare(text),words=bare(part),at=words?whole.indexOf(words):-1
 if(at<0)return null
 const line=lineOf(part,part.length).replace(/^(?:…|\.{3})\s*|\s*(?:…|\.{3})$/g,'')
 return (at?'…':'')+line+(at+words.length<whole.length?'…':'')
}
/** A single line of at most 200 characters. */
export function lineOf(text:string,length=200){
 const line=text.replace(/\s+/g,' ').trim(),characters=[...line]
 return characters.length>length?characters.slice(0,length-1).join('').trimEnd()+'…':line
}
