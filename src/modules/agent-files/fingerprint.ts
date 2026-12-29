import type {Env} from '../../platform/env'

const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('')
/** The SHA-256 of a stored file, or null when its bytes are not there as recorded. R2 keeps the one supplied on upload, also after the
 * agent_files row has become media. An ordinary ticket upload can lack it, so its bytes are hashed. */
export async function storedSha256(env:Env,file:{object_key:string;size:number}){
 const object=await env.FILES.head(file.object_key)
 if(!object||object.size!==file.size)return null
 if(object.checksums.sha256)return hex(object.checksums.sha256)
 const stored=await env.FILES.get(file.object_key)
 return stored?.size===file.size?hex(await crypto.subtle.digest('SHA-256',await stored.arrayBuffer())):null
}
