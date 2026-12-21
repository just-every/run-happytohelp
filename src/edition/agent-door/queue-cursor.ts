import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {equalSignature,hmac} from '../../vendor/base/modules/integrations/core/crypto'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'

export type Frontier={id:string;revision:number;ticket_version:number;needs_reply_message_id:string|null;stops?:string|null}
export const restart=():never=>{throw new ToolRefusal('queue_restart_required','Discard prior pages and start again without a cursor.')}

// Authenticate the offset before it can control database work. This protects
// scan cost only. Every call still needs its own live grant and visibility.
export async function cursorSignature(env:Env,parts:unknown[]){
 const secret=env.INTEGRATION_ENCRYPTION_KEY
 if(typeof secret!=='string'||secret.length<32)throw new ToolRefusal('queue_unavailable','Check the installation integration key.')
 return hmac(new TextEncoder().encode(secret),JSON.stringify(parts))
}
const signature=(env:Env,scope:unknown,offset:number,digest:string)=>cursorSignature(env,['support-queue/v1',scope,offset,digest])
export async function position(env:Env,scope:unknown,limit:number,cursor?:string){
 if(cursor===undefined)return {offset:0}
 const match=/^v1\.([1-9]\d{0,14})\.([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(cursor)
 if(!match)return restart()
 const [,count,digest,mac]=match,offset=Number(count)
 if(offset%limit!==0||!equalSignature(mac,await signature(env,scope,offset,digest)))return restart()
 return {offset,digest}
}

// A mutable sort key can jump over a keyset boundary without moving the
// boundary row. Compare the entire consumed prefix in its current order.
export async function fingerprint(rows:Frontier[]){
 const keys=rows.map(r=>[r.id,r.revision,r.ticket_version,r.needs_reply_message_id,...('stops' in r?[r.stops]:[])])
 return (await hashToken(JSON.stringify(keys))).slice(0,32)
}
export async function continuation(env:Env,scope:unknown,rows:Frontier[]){
 const digest=await fingerprint(rows)
 return 'v1.'+rows.length+'.'+digest+'.'+await signature(env,scope,rows.length,digest)
}
