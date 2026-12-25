import type {DeskAnswer,DeskNote} from './contract'

/** The earlier answers an agent was shown for one ticket, as the store keeps them: the last sixty numbers, and beside the number of a
 * ticket that was not finished then a second entry that says so. Another entry marks a ticket on which only a private note was shown. A
 * version that knows only numbers reads it the same way. */
const open=(number:string)=>number+' open',note=(number:string)=>number+' note'
export const wasOpen=(json:string,number:string)=>(JSON.parse(json) as string[]).includes(open(number))
export const wasNote=(json:string,number:string)=>(JSON.parse(json) as string[]).includes(note(number))
export const anyAnswer=(json:string)=>(JSON.parse(json) as string[]).some((entry,_,all)=>!entry.includes(' ')&&!all.includes(note(entry)))
export function withShown(json:string,found:readonly Pick<DeskAnswer,'number'|'status'>[],notes:readonly Pick<DeskNote,'number'|'status'>[]){
 const before=JSON.parse(json) as string[],now=new Map([...notes,...found].map(({number,status})=>[number,status!=='finished']))
 // A public answer that was ever shown stays what a number stands for.
 const answered=new Set([...before.filter(entry=>!entry.includes(' ')&&!before.includes(note(entry))),...found.map(({number})=>number)])
 const numbers=[...new Set([...before.filter(entry=>!entry.includes(' ')),...now.keys()])].slice(-60)
 return JSON.stringify([...numbers,...numbers.filter(number=>now.get(number)??before.includes(open(number))).map(open),...numbers.filter(number=>!answered.has(number)).map(note)])
}
