import {loginDestination} from '../../platform/dashboard-path.js'

// An owner who has to open HappyToHelp from the Business leaves this address, and the Business may not know which request
// he came from. His own browser keeps the address for the time of a sign-in link, and his next Open takes him back there.
const name='__Host-h2h-open-return'
const cookie=(value:string,maxAge:number)=>`${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`
export const clearedOpenReturn=cookie('',0)

/** The page, and in this browser the address under /agents at which it was read. */
export function rememberOpenReturn(request:Request,page:Response){
 const url=new URL(request.url)
 if(request.method!=='GET'||url.protocol!=='https:'||!url.pathname.startsWith('/agents')||loginDestination(url.pathname,url.origin)!==url.pathname)return page
 const response=new Response(page.body,page)
 response.headers.append('Set-Cookie',cookie(encodeURIComponent(url.pathname),900))
 return response
}
/** The address he left, or undefined. It is only a place to go and gives no right to anything. */
export function openReturn(request:Request):string|undefined{
 const kept=request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-h2h-open-return=([^;]+)/)?.[1]
 if(!kept)return undefined
 let path:string
 try{path=decodeURIComponent(kept)}catch{return undefined}
 return path.startsWith('/agents')&&loginDestination(path,new URL(request.url).origin)===path?path:undefined
}
