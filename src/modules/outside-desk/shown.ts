import type {DeskAnswer} from './contract'

/** The earlier answers an agent was shown for one ticket, as the store keeps them: the last twenty numbers, and beside the number of a
 * ticket that was not finished then a second entry that says so. A version that knows only numbers reads it the same way. */
const open=(number:string)=>number+' open'
export const wasOpen=(json:string,number:string)=>(JSON.parse(json) as string[]).includes(open(number))
export function withShown(json:string,found:readonly Pick<DeskAnswer,'number'|'status'>[]){
 const before=JSON.parse(json) as string[],now=new Map(found.map(({number,status})=>[number,status!=='finished']))
 const numbers=[...new Set([...before.filter(entry=>!entry.includes(' ')),...now.keys()])].slice(-20)
 return JSON.stringify([...numbers,...numbers.filter(number=>now.get(number)??before.includes(open(number))).map(open)])
}
