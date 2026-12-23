import type {Env} from '../../platform/env'
import {mailJson} from './rer-mail-contract'
import {turnAuthority} from './turn-authority'

interface Claim {event_type:string;event_key:string;attempts:number;state:string;binding:string}

/** One report to the Business: its kind and its key. */
export async function deliverTurn(env:Env,url:URL,row:Pick<Claim,'event_type'|'event_key'>){
 try{
  const response=await fetch(url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(3000),
   headers:{Authorization:`Bearer ${env.MAIL_API_KEY}`,'Content-Type':'application/json'},
   body:JSON.stringify({type:row.event_type,idempotency_key:row.event_key})})
  if(response.status===201||response.status===200){
   const status=response.status===201?'recorded':'duplicate'
   return (await mailJson(response))?.status===status?status:'unknown'
  }
  if(response.status===401)return 'revoked'
  if(response.status===403||response.status===409){
   const reply=await mailJson(response).catch(()=>null)
   const code=reply?.code
   if(code==='business_paused')return 'paused'
   if(response.status===403)return 'revoked'
   if(code==='app_event_key_conflict')return 'conflict'
   return 'refused'
  }
  if(response.status===408||response.status===429||response.status>=500)return 'unknown'
  return 'refused'
 }catch{return 'unknown'}
}

// A lease survives process death. Only this attempt may settle it. The
// relay deduplicates an ambiguous attempt by the same immutable random key.
export async function relayCustomerTurns(env:Env,room:()=>boolean){
 const authority=turnAuthority(env)
 if(!authority.url){
  if(room())await env.DB.prepare("UPDATE customer_turns SET state='revoked',next_at=NULL,settled_at=? WHERE next_at IS NOT NULL").bind(Date.now()).run()
  return
 }
 for(let i=0;i<10&&room();i++){
  const now=Date.now()
  const row=await env.DB.prepare(`WITH candidate AS MATERIALIZED (
    SELECT t.message_id,t.authority=(${authority.sql}) authorized
    FROM customer_turns t JOIN messages m ON m.id=t.message_id AND m.project_id=t.project_id AND m.conversation_id=t.conversation_id
    WHERE t.next_at<=? ORDER BY t.next_at LIMIT 1
   )
   UPDATE customer_turns SET state=CASE WHEN (SELECT authorized FROM candidate) THEN 'sending' ELSE 'revoked' END,
    attempts=attempts+coalesce((SELECT authorized FROM candidate),0),
    attempted_at=CASE WHEN (SELECT authorized FROM candidate) THEN ? ELSE attempted_at END,
    next_at=CASE WHEN (SELECT authorized FROM candidate) THEN ? END,
    settled_at=CASE WHEN NOT coalesce((SELECT authorized FROM candidate),0) THEN ? END
   WHERE message_id=(SELECT message_id FROM candidate) RETURNING event_type,event_key,attempts,state,json_extract(authority,'$[2]') binding`)
   .bind(...authority.params,now,now,now+120000,now).first<Claim>()
  if(!row)break
  if(row.state!=='sending')continue
  const result=await deliverTurn(env,authority.url,row),at=Date.now()
  if(result==='paused'||result==='revoked'){
   await env.DB.prepare('INSERT OR IGNORE INTO customer_turn_blocks VALUES(?,?)').bind(row.binding,result).run()
   break
  }
  const retry=result==='unknown'&&row.attempts<8
  await env.DB.prepare(`UPDATE customer_turns SET state=?,next_at=?,settled_at=?
    WHERE event_key=? AND attempts=? AND state='sending'`)
   .bind(result,retry?at+60000*2**(row.attempts-1):null,retry?null:at,row.event_key,row.attempts).run()
  if(result==='unknown')break
 }
}
