import type {Context} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {mailboxAddress} from '../../platform/mailbox'
import {selectedEmailProvider} from './email-config'

const bytes=(base64:string)=>Uint8Array.from(atob(base64),c=>c.charCodeAt(0))

// Svix signs the exact bytes, including the event identity and the time of
// this attempt. A delayed delivery's occurrence time is a separate field.
async function verified(c:Context<AppEnv>,id:string,body:ArrayBuffer){
 const secret=c.env.RESEND_WEBHOOK_SECRET,stamp=c.req.header('svix-timestamp')??'',signatures=c.req.header('svix-signature')??''
 if(selectedEmailProvider(c.env)!=='resend'||!secret?.startsWith('whsec_')||!/^msg_[\w-]{1,200}$/.test(id)||
    !/^\d{1,12}$/.test(stamp)||Math.abs(Date.now()/1000-Number(stamp))>300||signatures.length>2048)return false
 const prefix=new TextEncoder().encode(id+'.'+stamp+'.'),signed=new Uint8Array(prefix.length+body.byteLength)
 signed.set(prefix);signed.set(new Uint8Array(body),prefix.length)
 try{
  const key=await crypto.subtle.importKey('raw',bytes(secret.slice(6)),{name:'HMAC',hash:'SHA-256'},false,['verify'])
  for(const entry of signatures.split(' ')){
   if(/^v1,[A-Za-z0-9+/]{43}=$/.test(entry)&&await crypto.subtle.verify('HMAC',key,bytes(entry.slice(3)),signed))return true
  }
 }catch{return false}
 return false
}

export async function receiveResendEvent(c:Context<AppEnv>){
 const id=c.req.header('svix-id')??'',raw=await c.req.arrayBuffer()
 if(!await verified(c,id,raw))throw new HTTPException(403)
 let payload
 try{payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{throw new HTTPException(400)}
 const state=payload?.type==='email.delivered'?'delivered':payload?.type==='email.bounced'?'bounced':null
 if(!state)return c.body(null,200)
 const {email_id:provider,to}=payload.data??{},at=Date.parse(payload.created_at)
 const recipient=Array.isArray(to)&&to.length===1?mailboxAddress(to[0]):null
 if(!recipient||typeof provider!=='string'||!provider||provider.length>256||typeof payload.created_at!=='string'||!Number.isFinite(at))throw new HTTPException(400)
 // No workspace or ticket from the payload is trusted. A reused provider ID
 // is ambiguous even if one recipient happens to match. Never echo a match.
 await c.env.DB.prepare(`INSERT INTO resend_reply_events(event_hash,delivery_id,state,occurred_at)
  SELECT ?,r.delivery_id,?,? FROM resend_reply_receipts r
  JOIN email_deliveries d ON d.id=r.delivery_id AND d.provider_id=r.provider_id
  WHERE r.provider_id=? AND lower(d.recipient)=? AND d.state='sent'
   AND NOT EXISTS(SELECT 1 FROM resend_reply_receipts other WHERE other.provider_id=r.provider_id AND other.delivery_id<>r.delivery_id)
  ON CONFLICT(event_hash) DO NOTHING`).bind(await hashToken(id),state,at,provider,recipient).run()
 return c.body(null,200)
}
