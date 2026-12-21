import type {Provider} from '../support-channels/model'
import type {Env} from '../../platform/env'
import {turnAuthority} from '../integrations/turn-authority'

// Intake adapters own this signal. Neither JSON, authoring hints nor a
// customer-shaped message can confer a human source.
export const customerTurn=Symbol('customer intake')
// Client privacy preferences can veto a count, never grant it.
export function declineMeasurement(request:Request){
 const h=request.headers
 return h.get('DNT')==='1'||h.get('Sec-GPC')==='1'||[h.get('Purpose'),h.get('Sec-Purpose')].some(v=>v?.includes('prefetch'))
}
export type Intake = {
 origin:'email'
 receiptId:string
 claimToken:string
 sender:string
 releasedAt?:number
} | {
 origin:'widget'|'portal'|'form'|'portal_form'|Provider|'channel_control'|'api_create'|'api_append'|'unknown'
 declined?:boolean
 receivedAt:number
 releasedAt?:number
}

// Immediately follows the conditional ticket INSERT in the same batch.
export function startCustomerTicket(env:Env,id:string){
 return env.DB.prepare('INSERT INTO customer_ticket_starts(conversation_id) SELECT ? WHERE changes()=1').bind(id)
}

// Join to the public message at the actual destination. The request path
// can be a different ticket, and api_appends also receipts private notes.
export const apiAppendSql=`EXISTS(SELECT 1 FROM api_appends a WHERE a.project_id=m.project_id
 AND json_valid(a.response_json) AND json_extract(a.response_json,'$.data.id')=m.id
 AND json_extract(a.response_json,'$.data.conversation_id')=m.conversation_id
 AND NOT EXISTS(SELECT 1 FROM api_notes n WHERE n.id=m.id AND n.conversation_id=m.conversation_id))`

function eventKey(){
 // Separators also bound decimal runs. No source, contact or time component.
 return crypto.randomUUID()
}

export function recordCustomerTurn(env:Env,id:string,input:Intake,followup=false){
 const email=input.origin==='email'
 const source=email?`CASE WHEN json_extract(r.evidence_json,'$.mailbox_baseline')=1 THEN 'mailbox_history'
  WHEN r.automatic=1 THEN 'automatic_email'
  WHEN EXISTS(SELECT 1 FROM users u JOIN memberships member ON member.user_id=u.id
   WHERE member.project_id=m.project_id AND lower(u.email)=?) THEN 'staff_email'
  WHEN r.automatic=0 AND json_extract(r.evidence_json,'$.sender_verified')=1 AND json_extract(r.evidence_json,'$.header_from') IS NOT NULL
  THEN CASE WHEN ? IS NULL THEN 'email' ELSE 'recovered_email' END ELSE 'unknown' END`:'?'
 const authority=!email&&input.declined?{sql:'NULL',params:[]}:turnAuthority(env)
 // Select only the freshly minted ID. A losing guard yields no row. Before
 // advancing revision, the opening reservation still belongs to this winner.
 return env.DB.prepare(`WITH admitted AS MATERIALIZED (
  SELECT m.id,m.project_id,m.conversation_id,${source} origin,
   CASE WHEN ? THEN 'followup'
    WHEN ? OR EXISTS(SELECT 1 FROM customer_ticket_starts s WHERE s.conversation_id=m.conversation_id) THEN 'opened'
    ELSE 'appended' END action,
   ${email?'r.created_at':'?'} received_at,? released_at,
   CAST(unixepoch('subsec')*1000 AS INTEGER) committed_at,
   (${authority.sql}) authority
  FROM messages m
  ${email?"JOIN inbound_emails r ON r.project_id=m.project_id AND r.id=? AND r.claim_token=? AND r.state='processing' AND r.local_id=m.local_id":''}
  WHERE m.id=? AND m.actor_role='contact' AND m.erased_at IS NULL
  ${input.origin==='api_append'?'AND '+apiAppendSql:''}
 ), classified AS (
  SELECT *,authority IS NOT NULL AND origin IN ('widget','portal','form','portal_form','email','recovered_email',
   'sms','whatsapp','instagram','messenger','slack','teams') eligible FROM admitted
 )
 INSERT INTO customer_turns(message_id,project_id,conversation_id,origin,action,received_at,released_at,committed_at,
  event_type,event_key,authority,state,next_at)
 SELECT id,project_id,conversation_id,origin,action,received_at,released_at,committed_at,
  CASE WHEN eligible THEN CASE WHEN action='appended' THEN 'product.customer_reply' ELSE 'product.ticket_opened' END END,
  CASE WHEN eligible THEN ? END,CASE WHEN eligible THEN authority END,
  CASE WHEN eligible THEN 'pending' ELSE 'excluded' END,CASE WHEN eligible THEN committed_at END FROM classified`)
  .bind(...(email?[input.sender,input.releasedAt??null]:[input.origin]),Number(followup),Number(['form','portal_form','api_create'].includes(input.origin)),
   ...(email?[]:[input.receivedAt]),input.releasedAt??null,...authority.params,
   ...(email?[input.receiptId,input.claimToken]:[]),id,eventKey())
}
