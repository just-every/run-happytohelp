import {manualReplyMailboxSql} from '../integrations/mailboxes/follow/manual-reply'
import {transcriptFilesSql} from './public-files'
import {authorEvidence,originalRequesterSql} from './author-read'
import {operatorTurnSql,withTurn} from './turn-read'
import {customerTurn,declineMeasurement,startCustomerTicket} from './customer-turn'
import {widgetAddressAllowed} from '../widget/allowed-addresses'
import {customerMailboxHistorySql} from '../move-in/mailbox-privacy'
import {noRequesterId,realContactSql,requesterReadFields} from '../customers/no-requester'
import {requireDestinationScope} from '../access/destination-scope'
import {ticketAuthority} from '../tickets/model'
import {ticketScopeSql} from '../access/ticket-scope'
import {hasSuppliedAttachmentSchema} from '../move-in/attachment-schema'
import {Buffer} from 'node:buffer'
import {workflowNow,workflowEnvironment} from '../workflows/clock'
import {widgetConversationState} from '../widget/conversation-state'
import {trackingStatement,resolutionState} from '../outcomes/state'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { AppEnv,Env,Actor } from '../../platform/env'
import { requireActor,requireProject } from '../../platform/auth'
import { requiredString,id } from '../../platform/db'
import { messageOutbox,reservedLocalId } from './admission'
import { attachInboundOrigins } from '../integrations/inbound-origin'
import { clientAddress,enforceRateLimits } from '../../platform/rate-limits'
import { mediaResponseHeaders } from './media-response'
import {messageData} from '../management/dashboard-data'
import {customerTicket} from '../tickets/customer'
import type {DeferEmailDelivery} from '../integrations/email'
import {emailConfigured} from '../integrations/email-config'
import {customerMergeTarget,assertWritableConversation} from '../conversation-actions/merge-read'
import {macroAttachmentAvailableSql} from '../macros/attachments'
import {broadcastConversationMessage,sendConversationMessage} from './send-message'
import {upgradeSocket} from './socket-door'
/** `responderReady` says whether an assistant's model can reach its provider. Without it every default assistant is assigned. */
export function createConversationRoutes(onCommittedMessage?:(env:Env,message:Record<string,unknown>,actor:Actor,defer?:DeferEmailDelivery)=>Promise<unknown>,responderReady?:(env:Env,model:string)=>boolean){
const routes=new Hono<AppEnv>()
// The project's default assistant for this contact: the signed-in default for a verified contact, else the visitor default.
const defaultResponderSql="SELECT a.id,a.model FROM ai_profiles a JOIN project_settings s ON s.project_id=a.project_id WHERE s.project_id=? AND a.is_enabled=1 AND a.id=COALESCE((SELECT CASE WHEN ct.is_verified=1 THEN json_extract(s.settings_json,'$.default_verified_user_ai_id') ELSE json_extract(s.settings_json,'$.default_visitor_ai_id') END FROM contacts ct WHERE ct.id=? AND ct.project_id=s.project_id),json_extract(s.settings_json,'$.default_responder'))"
/** A default assistant answers a new conversation only when its provider is ready. Without a key the conversation
 * stays with the humans: no automatic reply is requested, so none fails. An explicit request for AI still fails explicitly. */
async function readyResponder(env:Env,projectId:string,contactId:string){const responder=await env.DB.prepare(defaultResponderSql).bind(projectId,contactId).first<{id:string;model:string}>();return responder&&(!responderReady||responderReady(env,responder.model))?responder.id:null}
async function access(c:any,messageWrite=false){
 const id=c.req.param('id'),actor=await requireActor(c,messageWrite?id:undefined)
 if(messageWrite&&actor.role==='contact'){
  const conversation=c.get('visitorReply')
  if(!conversation)throw new HTTPException(404)
  return {actor,conversation}
 }
 const replyMailbox=messageWrite?`${manualReplyMailboxSql(c.env,'c.project_id','c.id')} reply_mailbox,`:''
 const conversation=await c.env.DB.prepare(`SELECT c.*,${replyMailbox}${actor.role==='contact'?'1':ticketScopeSql('?')} native_scope_allowed FROM conversations c WHERE c.id=? AND c.project_id=? ${actor.role==='contact'?`AND ${customerMailboxHistorySql()}`:''}`).bind(...(actor.role==='contact'?[]:[actor.id]),id,actor.projectId).first()
 if(!conversation||(actor.role==='contact'&&conversation.contact_id!==actor.contactId))throw new HTTPException(404)
 if(actor.role!=='contact'&&!conversation.native_scope_allowed)throw new HTTPException(404)
 delete conversation.native_scope_allowed
 return {actor,conversation}
}
routes.get('/',async c=>{const actor=await requireActor(c);const rows=await c.env.DB.prepare(`SELECT c.* FROM conversations c WHERE c.project_id=? ${actor.role==='contact'?`AND c.contact_id=? AND ${customerMailboxHistorySql()}`:`AND ${ticketScopeSql('?')}`} ORDER BY updated_at DESC LIMIT 200`).bind(actor.projectId,...(actor.role==='contact'?[actor.contactId!]:[actor.id])).all();const system=noRequesterId(actor.projectId),missing=actor.role!=='contact'&&rows.results.some((row:any)=>row.requester_id===system)?await requesterReadFields(c.env,{project_id:actor.projectId,requester_id:system}):{};return c.json({conversations:actor.role==='contact'?rows.results.map(customerTicket):rows.results.map((row:any)=>row.requester_id===system?{...row,...missing}:row)})})
routes.post('/',async c=>{const b=await c.req.json();const actor=await requireProject(c,requiredString(b.projectId,'projectId'));if(actor.role!=='contact')await requireDestinationScope(c.env,actor,null);const contactId=actor.role==='contact'?actor.contactId:requiredString(b.contactId,'contactId');if(actor.role==='contact')await enforceRateLimits(c.env,[['conversationsPerContactHour',contactId!],['conversationsPerIpHour',`${actor.projectId}|${clientAddress(c.req)}`],['conversationsPerProjectHour',actor.projectId]]);const now=workflowNow(await workflowEnvironment(c.env)),conversationId=id(),responder=await readyResponder(c.env,actor.projectId,contactId!);const result=await c.env.DB.batch([c.env.DB.prepare(`INSERT INTO conversations(id,project_id,contact_id,created_at,updated_at,submitter_id,submitter_type,ticket_actor_id,ticket_actor_type,ticket_source) SELECT ?,project_id,id,?,?,?,?,?,?,? FROM contacts WHERE id=? AND project_id=? AND ${realContactSql()} ${actor.role==='contact'?'':`AND ${ticketScopeSql('?','contacts','NULL')}`}`).bind(conversationId,now,now,actor.id,actor.role==='contact'?'contact':'agent',actor.id,actor.role==='contact'?'contact':'user',actor.role==='contact'?'widget':'dashboard',contactId!,actor.projectId,...(actor.role==='contact'?[]:[actor.id])),...(actor.role==='contact'?[startCustomerTicket(c.env,conversationId)]:[]),...(responder?[c.env.DB.prepare(`INSERT INTO conversation_ai(conversation_id,ai_id) SELECT ?,responder.id FROM (${defaultResponderSql}) responder WHERE responder.id=? AND EXISTS(SELECT 1 FROM conversations WHERE id=?)`).bind(conversationId,actor.projectId,contactId!,responder,conversationId)]:[]),trackingStatement(c.env,conversationId,true)]);if(!result[0].meta.changes)throw new HTTPException(404);const created=await c.env.DB.prepare('SELECT * FROM conversations WHERE id=?').bind(conversationId).first();return c.json(actor.role==='contact'?customerTicket(created):created,201)})
routes.get('/:id',async c=>{const {actor,conversation}=await access(c);return c.json(actor.role==='contact'?customerTicket(conversation):{...conversation,...await requesterReadFields(c.env,conversation)})})
// The original email body (content_raw) is operator-only transcript data; customer sessions never receive it.
// Private imported event custody follows current ticket authority. It is never
// returned to a customer, including the requester of this ticket.
routes.get('/:id/imported-history',async c=>{
 const {actor,conversation}=await access(c);if(actor.role==='contact')throw new HTTPException(404)
 const row=await c.env.DB.prepare("SELECT source_json FROM move_in_origins WHERE project_id=? AND target_kind='conversation' AND target_id=? AND vendor='zendesk'").bind(actor.projectId,conversation.id).first<{source_json:string}>()
 if(!row)throw new HTTPException(404)
 const source=JSON.parse(row.source_json)
 return c.json({sourceId:source.id,history:source.history??{metrics:'missing',audits:'missing',events:[]}})
})
routes.get('/:id/messages',async c=>{const {actor,conversation}=await access(c);const [messages,media,origin]=await c.env.DB.batch<any>([
 c.env.DB.prepare(`SELECT m.*${actor.role==='contact'?'':','+operatorTurnSql} FROM messages m WHERE m.conversation_id=? AND m.project_id=? ORDER BY revision`).bind(conversation.id,actor.projectId),
 c.env.DB.prepare(`${transcriptFilesSql} AND f.project_id=? AND f.conversation_id=?`).bind(actor.projectId,conversation.id),
 ...(actor.role==='contact'?[]:[c.env.DB.prepare(`SELECT ${originalRequesterSql} requester_json FROM conversations c
  WHERE c.project_id=? AND c.id=?`).bind(actor.projectId,conversation.id)])
 ]);const byMessage=new Map<string,any[]>();for(const {message_id,...item} of media.results){const key=String(message_id);if(!byMessage.has(key))byMessage.set(key,[]);byMessage.get(key)!.push(item)}for(const message of messages.results){if(actor.role==='contact')delete message.content_raw;message.media=byMessage.get(String(message.id))||[]}
 // Inbound email carries its origin, so an automatic notice that earned no reply is visible as such.
 await attachInboundOrigins(c.env,String(conversation.project_id),messages.results as any[])
 const mergedInto=actor.role==='contact'?await customerMergeTarget(c.env,actor.projectId,conversation.id,actor.contactId||actor.id):null
 return c.json({...(actor.role==='contact'?{widget:await widgetConversationState(c.env,actor.projectId,String(conversation.id),actor.contactId!)}:{}),...(mergedInto?{mergedInto}:{}),...(origin?{original_requester:authorEvidence(origin.results[0]?.requester_json)}:{}),messages:messages.results.map(withTurn),revision:conversation.revision,lastMessageId:conversation.last_message_id,resolution:await resolutionState(c.env,String(conversation.project_id),String(conversation.id))})})
routes.post('/:id/messages',async c=>{
 const receivedAt=Date.now(),started=performance.now(),{actor,conversation}=await access(c,true),accessed=performance.now(),b=await c.req.json()
 // Dashboard sends identify the rendered ticket separately from the route.
 // Existing API and widget clients can still address their ticket by URL alone.
 if(b?.expectedConversationId!==undefined&&b.expectedConversationId!==conversation.id)return c.json({accepted:false,reason:'composer_target_mismatch'},409)
 // An older dashboard can still submit the draft. Refuse before staging
 // recipients, admitting a public turn or clearing the owner's private draft.
 if(actor.role!=='contact'&&conversation.reply_mailbox)return c.json({accepted:false,reason:'reply_in_mailbox',message:'Sending is off here. Copy your draft and reply in the original mailbox.'},409)
 // Caller-chosen ids cannot pre-empt native commands or borrow their attribution.
 if(reservedLocalId(b?.localId))throw new HTTPException(400,{message:'Reserved local id prefix'})
 // A caller other than our own pages learns which field is missing, instead of a server error.
 const unusable=typeof b?.localId!=='string'||!b.localId||b.localId.length>200?'localId, a new id of up to 200 characters for this message':typeof b.content!=='string'?'content, the text of the message':!Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<0?'expectedRevision, the revision from GET /messages (0 for the first message)':''
 if(unusable)throw new HTTPException(400,{message:`This message needs ${unusable}.`})
 if(actor.role==='contact')await enforceRateLimits(c.env,[['messagesPerConversationMinute',conversation.id],['messagesPerContactHour',actor.contactId!]])
 const admitting=performance.now(),result=await sendConversationMessage(c.env,actor,conversation,{...b,sessionHash:c.get('sessionHash'),[customerTurn]:{origin:'widget',receivedAt,declined:declineMeasurement(c.req.raw)}}),admitted=performance.now()
 // Ordinary chat uses its outbox row. Configured mail and workspace actions
 // whose recipients or timing depend on the current ticket still run inline.
 if(actor.role==='contact'&&onCommittedMessage&&!conversation.inline_effects&&!emailConfigured(c.env)){
  const outboxId=result[messageOutbox]
  if(outboxId!==undefined){
   // The response contains the just-admitted row from the guarded write.
   // The HTTP door still renders references for the current reader.
   c.set('knowledgeCommitted',true)
   try{await c.env.JOBS.send({type:'outbox.recover',id:String(result.message.id),projectId:actor.projectId,conversationId:String(result.message.conversation_id),outboxId,visitorChat:true})}
   catch{console.error('Chat delivery remains on the durable outbox for scheduled recovery')}
  }
  c.header('Server-Timing',`access;dur=${(accessed-started).toFixed(1)},admission;dur=${(admitted-admitting).toFixed(1)}`)
  return c.json(result,result.accepted?200:409)
 }
 let generationError:string|undefined
 // Operator replies acknowledge only after notification preparation and the
 // durable sending claim. Retain the actual provider attempt through settlement;
 // its persisted outcome drives the existing transcript mail status.
 const defer:DeferEmailDelivery|undefined=actor.role==='contact'?undefined:delivery=>{
  c.executionCtx.waitUntil((async()=>{
   try{await delivery}catch{console.error('Conversation notification delivery failed; durable status retained')}
   await Promise.all([conversation.id,`project:${actor.projectId}`].map(key=>c.env.CONVERSATIONS.get(c.env.CONVERSATIONS.idFromName(key)).fetch('https://conversation.internal/broadcast',{method:'POST'})))
  })().catch(()=>{console.error('Conversation notification status broadcast failed')}))
 }
 if(result.accepted&&!result.duplicate&&onCommittedMessage){try{await onCommittedMessage(c.env,result.message!,actor,defer)}catch(error){generationError=error instanceof Error?error.message:String(error)}}
 const effected=performance.now()
 const committedId=String(result.message?.conversation_id??conversation.id)
 if(result.accepted)c.executionCtx.waitUntil(broadcastConversationMessage(c.env,actor.projectId,committedId))
 const dashboardMessage=result.accepted&&actor.role!=='contact'?await messageData(c.env,result.message!,conversation.channel):undefined,hydrated=performance.now()
 c.header('Server-Timing',`access;dur=${(accessed-started).toFixed(1)},admission;dur=${(admitted-admitting).toFixed(1)},effects;dur=${(effected-admitted).toFixed(1)},hydrate;dur=${(hydrated-effected).toFixed(1)}`)
 return c.json({...result,...(dashboardMessage?{dashboardMessage}:{}),...(generationError?{generationError}: {})},result.accepted?200:409)
})
// Visitor quotas are checked after the bounded body is read, so a 429 is delivered intact rather than as an unread-upload 413.
routes.post('/:id/media',async c=>{
 const {actor,conversation}=await access(c);await assertWritableConversation(c.env,actor.projectId,conversation.id)
 const guard=actor.role==='contact'?null:await ticketAuthority(c.env,actor,{sessionHash:c.get('sessionHash')},'conversations.reply',conversation.id)
 const declared=Number(c.req.header('Content-Length'));if(declared>20000000)throw new HTTPException(413)
 const data=await c.req.arrayBuffer();if(!data.byteLength||data.byteLength>20000000)throw new HTTPException(413)
 if(actor.role==='contact')await enforceRateLimits(c.env,[['uploadsPerContactDay',actor.contactId!],['uploadBytesPerContactDay',actor.contactId!,data.byteLength],['uploadsPerProjectDay',actor.projectId],['uploadBytesPerProjectDay',actor.projectId,data.byteLength]])
 const mediaId=id(),key=`${actor.projectId}/${conversation.id}/${mediaId}`,filename=c.req.header('X-Filename')||'attachment',contentType=c.req.header('Content-Type')||'application/octet-stream'
 await c.env.FILES.put(key,data,{httpMetadata:{contentType}})
 try{
  const saved=await c.env.DB.prepare(`INSERT INTO media SELECT ?,?,?,?,?,?,?,?,NULL,? ${guard?`WHERE EXISTS(${guard.sql})`:''}`).bind(mediaId,actor.projectId,conversation.id,actor.id,key,filename,contentType,data.byteLength,Date.now(),...(guard?.params??[])).run()
  if(!saved.meta.changes)throw new HTTPException(409,{message:'Ticket or authority changed. Reload before uploading.'})
 }catch(error){await c.env.FILES.delete(key);throw error}
 return c.json({id:mediaId,filename,contentType,size:data.byteLength},201)
})
routes.get('/:id/media/:mediaId',async c=>{const {actor,conversation}=await access(c);const importedBytes=await hasSuppliedAttachmentSchema(c.env);const row=await c.env.DB.prepare(`SELECT * FROM media WHERE id=? AND conversation_id=? AND ${macroAttachmentAvailableSql()} AND (?<>'contact' OR (message_id IS NOT NULL OR uploaded_by=?) AND NOT EXISTS(SELECT 1 FROM conversation_note_media nm WHERE nm.media_id=media.id) ${importedBytes?'AND NOT EXISTS(SELECT 1 FROM move_in_attachment_bytes a WHERE a.media_id=media.id AND a.note_id IS NOT NULL)':''})`).bind(c.req.param('mediaId'),conversation.id,actor.role,actor.id).first<{object_key:string;filename:string;content_type:string}>();if(!row)throw new HTTPException(404);const supplied=importedBytes?await c.env.DB.prepare('SELECT base64 FROM move_in_attachment_bytes WHERE media_id=? AND project_id=? AND conversation_id=?').bind(c.req.param('mediaId'),actor.projectId,conversation.id).first<{base64:string}>():null;if(supplied)return new Response(Buffer.from(supplied.base64,'base64'),{headers:mediaResponseHeaders(row.content_type,row.filename)});if(!importedBytes&&row.object_key.startsWith('import-bytes/'))throw new HTTPException(404);const object=await c.env.FILES.get(row.object_key);if(!object)throw new HTTPException(404);return new Response(object.body,{headers:mediaResponseHeaders(row.content_type,row.filename)})})
routes.get('/:id/socket',async c=>{
 const {actor,conversation}=await access(c),origin=c.req.header('Origin')
 if(origin&&origin!==new URL(c.req.url).origin&&!await widgetAddressAllowed(c.env,actor.projectId,origin))throw new HTTPException(403)
 return upgradeSocket(c,{conversationId:conversation.id})
})

return routes
}
export const routes=createConversationRoutes()

export const projectSocketRoutes=new Hono<AppEnv>()
projectSocketRoutes.get('/:projectId/socket',async c=>{
 const actor=await requireActor(c),projectId=c.req.param('projectId')
 if(actor.role==='contact'||!await c.env.DB.prepare('SELECT 1 FROM memberships WHERE project_id=? AND user_id=?').bind(projectId,actor.id).first())throw new HTTPException(403)
 return upgradeSocket(c,{projectId})
})
