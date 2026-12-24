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
/** A single line of at most 200 characters. */
export function lineOf(text:string,length=200){
 const line=text.replace(/\s+/g,' ').trim(),characters=[...line]
 return characters.length>length?characters.slice(0,length-1).join('').trimEnd()+'…':line
}
/** Its first words, enough to know a rule again by. A language that writes without spaces is cut by its characters. */
export function fewWords(text:string){
 const words=text.trim().split(/\s+/),few=lineOf(words.slice(0,8).join(' '),60)
 return words.length>8&&!few.endsWith('…')?few.replace(/[\s\p{P}]+$/u,'')+'…':few
}
