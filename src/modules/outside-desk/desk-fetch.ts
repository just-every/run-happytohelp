import {DeskError} from './contract'

export interface DeskResponse {status:number;data:any}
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
 return {status:response.status,data}
}
/** One connected account, and how many requests were made to it. */
export function deskApi(origin:string,authorization:string){
 let spent=0
 const ask=(path:string,init?:Parameters<typeof deskFetch>[3])=>{spent++;return deskFetch(origin,path,authorization,init)}
 return {ask,spent:()=>spent,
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
