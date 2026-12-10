/** A reply subaddress is <mailbox local>+r.<token>@<domain>. The token is an HMAC of what the
 * address was issued for. Its original form is 32 hex characters; a mailbox whose local part
 * leaves no room for that within SMTP's 64-character local part gets the first 80 bits of the
 * same HMAC as 16 base32 characters instead ('+r.'+16 = 19), so every mailbox with a local part
 * of 45 or less can send and receive. Both forms are lowercase, so a mail system that changes
 * case still threads, and both stay valid for replies to mail already sent. */
export const replyTokenPattern='(?:[a-f0-9]{32}|[a-z2-7]{16})'
const maxLocalPart=64
const base32='abcdefghijklmnopqrstuvwxyz234567'

function encodeBase32(bytes:Uint8Array,length:number){
 let out='',bits=0,value=0
 for(const byte of bytes){value=(value<<8)|byte;bits+=8;while(bits>=5&&out.length<length){out+=base32[(value>>>(bits-5))&31];bits-=5}value&=(1<<bits)-1}
 return out
}

/** The token for a reply to `mailbox`, signed over `parts` with `secret`. */
export async function replyToken(secret:string,parts:readonly unknown[],mailbox:string){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const signature=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(JSON.stringify(parts))))
 const local=mailbox.slice(0,mailbox.indexOf('@'))
 if(local.length+3+32<=maxLocalPart)return Array.from(signature,byte=>byte.toString(16).padStart(2,'0')).join('').slice(0,32)
 return encodeBase32(signature,16)
}

export function replySubaddress(mailbox:string,token:string){
 const at=mailbox.indexOf('@')
 return `${mailbox.slice(0,at)}+r.${token}@${mailbox.slice(at+1)}`
}

/** Whether `reply` is `mailbox` itself or one of its reply subaddresses. */
export function isReplySubaddress(mailbox:string,reply:string){
 const at=mailbox.indexOf('@'),escape=(text:string)=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
 return reply===mailbox||new RegExp(`^${escape(mailbox.slice(0,at))}\\+r\\.${replyTokenPattern}@${escape(mailbox.slice(at+1))}$`).test(reply)
}
