import {DeskError} from './contract'

/** `left`: how much of the account's allowance for this minute nobody has used yet, from 0 to 1. Null when the desk did not say. */
export interface DeskResponse {status:number;data:any;left:number|null}
/** What both desks write beside each answer: the allowance of the whole account, which its other apps use too, and in Freshdesk that
 * of this kind of request. The scarcer one counts. */
const limits=[['x-rate-limit','x-rate-limit-remaining'],['x-ratelimit-total','x-ratelimit-remaining'],['x-ratelimit-account-total','x-ratelimit-account-remaining'],['x-ratelimit-sublimit-total','x-ratelimit-sublimit-remaining']] as const
function allowanceLeft(headers:Headers){
 const parts=limits.flatMap(([all,rest])=>{const total=Number(headers.get(all)??NaN),remaining=Number(headers.get(rest)??NaN);return total>0&&remaining>=0?[Math.min(1,remaining/total)]:[]})
 return parts.length?Math.min(...parts):null
}
/** Every request goes to the connected account's own address over HTTPS and never follows a redirect. */
export async function deskFetch(origin:string,path:string,authorization:string|null,init:{method?:'GET'|'POST'|'PUT'|'DELETE';body?:unknown}={}):Promise<DeskResponse>{
 const url=new URL(path,origin)
 if(url.origin!==origin||url.protocol!=='https:'||url.username||url.password)throw new Error('outside_desk_origin_changed')
 let response:Response,text:string
 try{
  response=await fetch(url,{method:init.method??'GET',redirect:'manual',signal:AbortSignal.timeout(20000),
   headers:{Accept:'application/json',...(authorization?{Authorization:authorization}:{}),...(init.body===undefined?{}:{'Content-Type':'application/json'})},
   ...(init.body===undefined?{}:{body:JSON.stringify(init.body)})})
  text=await response.text()
 }catch{throw new DeskError('desk_unreachable')}
 let data:any=null
 try{data=text?JSON.parse(text):null}catch{data=null}
 if(response.status===401)throw new DeskError('desk_reconnect',401)
 if(response.status===429)throw new DeskError('desk_busy',429,Math.min(3600,Math.max(1,Number(response.headers.get('Retry-After'))||60)))
 return {status:response.status,data,left:allowanceLeft(response.headers)}
}
/** One connected account, how many requests were made to it, and what it said last of its allowance. */
export function deskApi(origin:string,authorization:string){
 let spent=0,left=1
 const ask=async(path:string,init?:Parameters<typeof deskFetch>[3])=>{spent++;const reply=await deskFetch(origin,path,authorization,init);left=reply.left??left;return reply}
 return {ask,spent:()=>spent,left:()=>left,
  /** A read that must succeed. */
  async read(path:string){
   const {status,data}=await ask(path)
   if(status>=500)throw new DeskError('desk_unreachable',status)
   if(status===404)return null
   if(status<200||status>299||!data)throw new DeskError('desk_refused',status)
   return data
  }}
}
/** Seconds for a person, from times as desks write them. */
export const time=(value:unknown)=>{const at=Date.parse(String(value));return Number.isFinite(at)?at:0}
