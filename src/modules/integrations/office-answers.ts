import PostalMime from 'postal-mime'
import type {Actor,Env} from '../../platform/env'
import {id} from '../../platform/db'
import {hashToken} from '../../platform/auth'
import {mayReplySql} from '../access/reply-sql'
import {admitMessage,messageAuthorship,messageCommitStatements,officeAnswer,preserveAssignment} from '../conversations/admission'
import {NO_WORDS} from '../conversations/no-words'
import {writableConversationSql} from '../conversation-actions/merge-read'
import {emailEvidence,evidenceJson} from './email-classification'
import {inboundAttachmentsOverLimit} from './email-limits'
import {plainEmail,visibleEmailReply} from './email-reply'
import {emailThreadingStatements,messageIds,resolveEmailThreadCandidates} from './email-threading'
import {inboundAuthority} from './inbound-authority'
import {inboundLocalId} from './inbound-identity'
import type {MailboxIncoming} from './mailboxes'
import {publishActivity} from '../conversations/activity'
import {readMail} from './mailboxes/follow/mail'
import {answerPlace,placeAnswer} from './office-answer-place'
import {onAssistantAssignment} from '../ai-support/customer-message'

/** An answer that somebody wrote in the mail program itself, found among the sent mail of a connected mailbox. It
 * stands in its ticket as the team's, and nobody is mailed: the customer has it. Sent mail that answers no ticket,
 * mail a program wrote and what HappyToHelp sent itself are left alone, and nothing of them is kept.
 * True when the answer is in its ticket. */
export async function recordOfficeAnswer(env:Env,message:MailboxIncoming):Promise<boolean>{
 const parsed=await PostalMime.parse(message.raw,{attachmentEncoding:'arraybuffer'}).catch(()=>null)
 if(!parsed||parsed.headers.some(header=>header.key.toLowerCase()==='x-happytohelp-sent')||/^<h2h\./i.test(parsed.messageId??''))return false
 const {projectId,mailboxId}=message,own=new Set([message.address,...(await env.DB.prepare('SELECT address FROM mailbox_addresses WHERE mailbox_id=?').bind(mailboxId).all<{address:string}>()).results.map(row=>row.address)].map(address=>address.toLowerCase()))
 const mail=readMail({ref:message.providerMessageId,received:Date.now(),entries:parsed.headers.map(({key,value})=>({key,value})),sent:true,inbox:false,answered:false},own,Date.now())
 const [messageId]=messageIds(mail.id)
 if(!mail.ours||mail.machine||!messageId)return false
 const thread=await resolveEmailThreadCandidates(env,{projectId,messageId,references:mail.related.slice(-50).join(' '),subject:parsed.subject})
 if(thread.conflict||thread.conversationIds.length!==1)return false
 const ticket=await env.DB.prepare(`SELECT c.id,c.revision,c.last_message_id,c.status_category,
   (SELECT json_group_array(lower(address.value)) FROM contacts ct,json_each(json_array(ct.email,json_extract(ct.metadata_json,'$.provided_email'))) address
    WHERE address.value IS NOT NULL AND ct.id IN (SELECT c.contact_id UNION ALL SELECT cp.contact_id FROM conversation_participants cp WHERE cp.conversation_id=c.id)) people
  FROM conversations c WHERE c.id=?1 AND c.project_id=?2 AND ${writableConversationSql('c')}`)
  .bind(thread.conversationIds[0],projectId).first<{id:string;revision:number;last_message_id:string|null;status_category:string;people:string}>()
 // Only what went to somebody on the ticket is an answer there. What the office passes on or says among itself is not.
 // A Closed ticket is final.
 if(!ticket||ticket.status_category==='closed'||!mail.to.some(address=>(JSON.parse(ticket.people) as string[]).includes(address)))return false
 // Somebody may have written in the ticket since. What was asked later must not look answered by what was written before it.
 const place=await answerPlace(env,projectId,ticket.id,mail.at,mail.related)
 const localId=await inboundLocalId(projectId,'answer '+messageId),claimToken=id(),now=Date.now(),from=mail.from?.email??message.address
 const evidence=evidenceJson({...emailEvidence({envelopeFrom:from,headerFrom:from,subject:parsed.subject,headers:parsed.headers}),sent:true,written:mail.at},{automatic:false,reasons:[]})
 const claimed=await env.DB.prepare(`INSERT INTO inbound_emails(id,project_id,conversation_id,intent_hash,state,error,created_at,claim_token,automatic,evidence_json,local_id) VALUES(?1,?2,?3,?4,'processing',NULL,?5,?6,0,?7,?1)
  ON CONFLICT(id) DO UPDATE SET state='processing',conversation_id=excluded.conversation_id,claim_token=excluded.claim_token WHERE state<>'delivered' AND NOT EXISTS(SELECT 1 FROM messages WHERE project_id=?2 AND local_id=?1)`)
  .bind(localId,projectId,ticket.id,await hashToken('answer '+messageId),now,claimToken,evidence).run()
 if(!claimed.meta.changes)return true
 const member=await env.DB.prepare(`SELECT u.id,m.role FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.project_id=? AND lower(u.email)=? AND ${mayReplySql('m')} LIMIT 1`).bind(projectId,from).first<{id:string;role:Actor['role']}>()
 // Several people write from an office address, and the mail does not say which of them it was.
 const actor:Actor=member?{...member,projectId}:{id:'mailbox:'+mailboxId,role:'operator',projectId}
 const files=parsed.attachments.map(file=>({filename:file.filename||'attachment',type:file.mimeType,content:file.content as ArrayBuffer})),tooLarge=inboundAttachmentsOverLimit(files.map(file=>file.content.byteLength))
 const words=plainEmail(parsed.text||'',parsed.html||'').trim(),content=[visibleEmailReply(words).trim()||(files.length?'':NO_WORDS),
  ...(tooLarge?[`(Files in the mailbox, not copied here: ${files.map(file=>file.filename).join(', ')})`]:[])].filter(Boolean).join('\n\n').slice(0,100000)
 const mediaIds:string[]=[]
 for(const [index,file] of (tooLarge?[]:files).entries()){
  // Stable identities make an interrupted copy repeatable.
  const key=await hashToken(`${projectId}:${localId}:${index}`),objectKey=`${projectId}/${ticket.id}/${key}`
  await env.FILES.put(objectKey,file.content,{httpMetadata:{contentType:file.type}})
  await env.DB.prepare('INSERT INTO media(id,project_id,conversation_id,uploaded_by,object_key,filename,content_type,size,created_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(key,projectId,ticket.id,actor.id,objectKey,file.filename,file.type,file.content.byteLength,now).run()
  mediaIds.push(key)
 }
 const result=await admitMessage(env,{projectId,conversationId:ticket.id,actor,localId,content,expectedRevision:ticket.revision,expectedLastMessageId:ticket.last_message_id,mediaIds,[officeAnswer]:place?'late':'last',...(member&&!place?{}:{[preserveAssignment]:true as const}),...(place?{[messageCommitStatements]:(answer:string)=>placeAnswer(env,answer,{...ticket,projectId},place)}:{}),
  [messageAuthorship]:{kind:'human',sourceKind:'mailbox',sourceId:mailboxId,sourcePart:null},[inboundAuthority]:{sender:from,receiptId:localId,claimToken,raw:words.slice(0,100000),cc:[],authenticated:true,mailboxId,mailboxAddress:message.address}})
 if(!result.accepted){
  await env.DB.prepare("UPDATE inbound_emails SET state='failed',error=? WHERE id=? AND claim_token=?").bind(String(result.reason),localId,claimToken).run()
  // Somebody wrote in the ticket this moment: look again. Any other refusal stays one.
  if(result.reason==='conversation_changed')throw new Error(result.reason)
  return false
 }
 await env.DB.batch([env.DB.prepare("UPDATE inbound_emails SET state='delivered',message_id=? WHERE id=?").bind(String(result.message!.id),localId),
  ...emailThreadingStatements(env,{projectId,conversationId:ticket.id,keys:[{kind:'message_id',value:messageId,source:'native',sourceRef:String(result.message!.id)}],createdAt:now})])
 if(place){
  await env.DB.prepare("UPDATE notification_publications SET disposition='sent_directly' WHERE kind='message' AND work_id=? AND project_id=? AND disposition IS NULL").bind(String(result.message!.id),projectId).run()
  // The assistant was at work on the later question without knowing this answer. It starts over, once.
  await onAssistantAssignment(env,projectId,ticket.id,{sql:"EXISTS(SELECT 1 FROM ai_generations ended WHERE ended.conversation_id=c.id AND ended.source_revision=c.revision AND ended.kind='reply' AND ended.state='cancelled' AND ended.updated_at>=?)",params:[new Date(now).toISOString()]},true)
  await publishActivity(env,projectId,ticket.id,'message')
 }
 return true
}
/** The Inbox can hold a copy of an answer the office sent to itself as well. */
export async function officeAnswerKept(env:Env,projectId:string,messageId:string|undefined){
 const [value]=messageIds(messageId)
 return Boolean(value&&await env.DB.prepare("SELECT 1 FROM inbound_emails WHERE project_id=? AND id=? AND state='delivered'").bind(projectId,await inboundLocalId(projectId,'answer '+value)).first())
}
