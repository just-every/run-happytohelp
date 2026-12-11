import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {auditStatement,type AuditSource} from '../audit/record'
import {messageIds} from './email-threading'
import {beforeDispatch,mailJson,mailService,rerMail} from './rer-mail-contract'
import {rerAcceptanceStatements} from './rer-mail'

export interface ReceiptActor {
 projectId:string
 actorId:string
 source:AuditSource
 guard?:{sql:string;params:unknown[]}
}
interface Command {
 state:string;error:string|null;updated_at:number;intent_hash:string;conversation_id:string|null
 mailbox_id:string;generation:number;message_key:string;message_id:string|null;accepted_at:number|null
 current_mailbox:number
}
const commands=`FROM email_deliveries d JOIN rer_mail_commands c ON c.command_id=d.id AND c.project_id=d.project_id
 LEFT JOIN rer_mailboxes b ON b.project_id=c.project_id AND b.state='active' AND b.mailbox_id=c.mailbox_id AND b.generation=c.generation`
function validMessageId(value:unknown):value is string{
 return typeof value==='string'&&messageIds(value)[0]===value
}

// The authenticated, exact-key GET can return an acceptance or an explicit
// pre-dispatch refusal. A missing claim, generic rejection or lost read cannot.
async function readReceipt(env:Env,row:Command,signal:AbortSignal){
 if(row.accepted_at&&validMessageId(row.message_id))return {state:'sent' as const,id:row.message_id}
 if(row.accepted_at!==null||!row.current_mailbox||!rerMail(env)||!env.MAIL_API_KEY)return null
 try{
  const url=mailService(env.MAIL_RELAY_URL)
  url.pathname+='/'+row.message_key
  const response=await fetch(url,{method:'GET',redirect:'manual',headers:{Authorization:`Bearer ${env.MAIL_API_KEY}`},signal})
  if(!response.ok)return null
  const receipt=await mailJson(response)
  if(response.status===202&&receipt?.state==='accepted'&&receipt.accepted===true&&validMessageId(receipt.messageId))return {state:'sent' as const,id:receipt.messageId}
  if(response.status===200&&receipt?.state==='failed'&&receipt.accepted===false&&receipt.failure?.phase==='before_provider_dispatch')return {state:'failed' as const,id:null}
  return {state:'uncertain' as const,id:null}
 }catch{return null}
}

export async function reconcileManagedDelivery(env:Env,actor:ReceiptActor,id:string,conversationId:string|null,signal:AbortSignal){
 const scope=actor.guard??{sql:'1',params:[]}
 const where=`d.project_id=? AND d.id=? AND (? IS NULL OR c.conversation_id=?)`
 const params=[actor.projectId,id,conversationId,conversationId]
 const [allowed,found]=await env.DB.batch<Command>([
  env.DB.prepare(`SELECT 1 WHERE ${scope.sql}`).bind(...scope.params),
  env.DB.prepare(`SELECT d.state,d.error,d.updated_at,d.intent_hash,c.conversation_id,c.mailbox_id,c.generation,
  c.message_key,c.message_id,c.accepted_at,b.project_id IS NOT NULL current_mailbox ${commands} WHERE ${where}`).bind(...params),
 ])
 const row=found.results[0]
 if(!allowed.results.length)return
 if(!row||row.state==='sent'||row.error===beforeDispatch||row.message_key!==await hashToken(id))return
 const receipt=await readReceipt(env,row,signal)
 if(!receipt||receipt.state==='uncertain')return receipt?.state
 // Assert the same command, delivery snapshot, mailbox binding and caller rights
 // in the transaction that publishes the receipt, audit and threading metadata.
 const compare=`SELECT 1 ${commands} WHERE ${where}
  AND d.state=? AND d.updated_at=? AND d.error IS ? AND d.intent_hash=? AND c.mailbox_id=? AND c.generation=?
  AND c.message_key=? AND c.accepted_at IS ? AND c.message_id IS ? AND (c.accepted_at IS NOT NULL OR b.project_id IS NOT NULL)`
 const bound=[...params,row.state,row.updated_at,row.error,row.intent_hash,row.mailbox_id,row.generation,row.message_key,row.accepted_at,row.message_id]
 const accepted=receipt.state==='sent',now=Date.now()
 try{
  await env.DB.batch([
   env.DB.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT (${scope.sql})`).bind(...scope.params),
   env.DB.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT EXISTS(${compare})`).bind(...bound),
   ...(accepted&&!row.accepted_at?rerAcceptanceStatements(env,actor.projectId,id,row.conversation_id,receipt.id!):[]),
   auditStatement(env.DB,{projectId:actor.projectId,category:'integration',action:'managed_mail.reconciled',
    actor:{type:'user',id:actor.actorId},source:actor.source,target:{type:'email_delivery',id},
    detail:accepted?{state:'accepted'}:{state:'failed',phase:'before_provider_dispatch'}},now),
   env.DB.prepare('UPDATE email_deliveries SET state=?,provider_id=?,error=?,updated_at=? WHERE project_id=? AND id=?')
    .bind(receipt.state,receipt.id,accepted?null:beforeDispatch,now,actor.projectId,id),
   env.DB.prepare('DELETE FROM ik_d1_assertions'),
  ])
 }catch(error){
  // A competing request may already have settled this command. The caller
  // rereads the scoped durable state, including authority, after this returns.
  if(await env.DB.prepare(compare).bind(...bound).first()&&await env.DB.prepare(`SELECT 1 WHERE ${scope.sql}`).bind(...scope.params).first())throw error
 }
}
