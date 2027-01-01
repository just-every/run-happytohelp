import type {Actor,Env} from '../../platform/env'
import {agentOperation,authorityAssertions,nativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import {messageAuthority,messageAuthorship,messageCommit} from '../../modules/conversations/admission'
import {broadcastConversationMessage,sendConversationMessage} from '../../modules/conversations/send-message'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {apiRequestChannel,businessReplyChannel,messageNotificationRecipients,notificationRecipientDigest,type NotificationContact} from '../../modules/integrations/notification-recipients'
import {followupContactsSql,notificationContactsSql} from '../../modules/integrations/notification-contacts'
import {workflowNow} from '../../modules/workflows/clock'
import {applyMessageEffects} from '../../message-effects'
import {hashToken} from '../../platform/auth'
import {committedReplyMailStatus,requesterCopySchema} from './reply-mail-status'
import type {ExternalAction} from './external-tools'
import {requireReplyRule} from './reply-money'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {askOwnerInput,askOwnerItems,markToAsk,requireOwnerYes} from './ask-owner'
import {moneyInput,requireMoneySaid} from './money-hold'
import {addressItems,askForAddressInput,onlyAddress} from './address-yes'
import {askForKindInput,kindInput,kindItems} from './answer-kind-names'
import {markKind} from './answer-kinds'
import {moneySaid,twiceItems} from './money-look'
import {askedBefore,stillWaits,type TicketState} from './owner-answers'
import {markedNote} from './do-not-write'
import {requireRunsOut,runsOutInput,runsOutItems} from './runs-out'
import {tellStatements} from '../../modules/customers/facts/write'
import {tellsInput} from './facts-shape'
import {factsToTell,type ToldFact} from './facts-told'
import {conversationId,targetId} from './input'
import {unknownConversation} from './conversation-id'
import {invalidArgument} from './refusals'
import {repeatedReply,replyAlreadySent} from './repeated-reply'
import {channelRefusal,requireAsked,requireMailedRequester} from './reply-refusals'
import {replyAddressesSql,replyReadersGuard,replyReadersParams,replyReadersSql,type ReplyReader} from './reply-audience'
import {requireNoneWaiting,scheduledOutput,scheduleReply,sendAtInput,sendTime,sendTimeItems} from './scheduled-reply'
import {followUpAdmission,followUpInput,opensFollowUp} from './follow-up'
import {draftOf,shownMail,typedAddressSql} from './mail-shown'
import {replyRecord} from './run-record'
import {sendAgentFiles} from '../../modules/agent-files/store'
import {fileIdsInput,fileIdsOf,fileItems,filesFor,requireFiles} from './files-with-mail'
import {repeatCheck} from './repeated-files'

interface Conversation {
 id:string
 contact_id:string
 mailbox_id:string|null
 channel:string
 subject:string
 revision:number
 last_message_id:string|null
 status_category:string
}

interface ReplyPreparation {
 /** The ticket as the reply was written to it. It stays the plan while the owner is asked, also when the ticket moves on. */
 planned:TicketState
 conversation:Conversation
 marked:boolean
 recipientDigest:string
 recipientIds:string[]
 subjectDigest:string
 mailDigest:string
 readers:ReplyReader[]
 /** The addresses as they were read for the plan. */
 addresses:string
 followUp:boolean
 told:ToldFact[]
 sendAt:number|null
}

/** `shown` is set only while the owner's yes to a marked reply is carried out: the ticket as his page showed it. The reply is
 * then held against that state, and not against the one it was written to. */
export function replyAction(env:Env,shown?:TicketState):ExternalAction<ReplyPreparation>{
 async function target(actor:Actor,id:string){
  const conversation=await env.DB.prepare(`SELECT c.id,c.contact_id,c.mailbox_id,c.channel,c.subject,c.revision,c.last_message_id,c.status_category
   FROM conversations c WHERE c.id=? AND c.project_id=? AND ${ticketScopeSql('?')} AND ${contactAvailableSql()}`).bind(id,actor.projectId,actor.id).first<Conversation>()
  if(!conversation)throw await unknownConversation(env,{},actor,id)
  return conversation
 }
 const written=(args:Record<string,unknown>):TicketState=>({revision:Number(args.revision),last_message_id:args.last_message_id as string|null})
 const moved=(conversation:Conversation,at:TicketState)=>conversation.revision!==at.revision||conversation.last_message_id!==at.last_message_id

 return {
  name:'conversations.reply',title:'Send a customer reply',
  description:'Send a reply in the existing customer thread through native delivery. Use the current message revision and an idempotency key. When a reply waits for a yes, it is sent by itself once it is approved: nothing more needs to be done. Sending the same words again before the customer writes returns the reply already sent. With send_at the reply goes out by itself at a later time instead. happytohelp.integrations.read says under replies what one yes covers, and what became of each kind of answer you have named with kind. '+markToAsk+' For a closed ticket, follow_up opens its one linked follow-up ticket and replies there. If the ticket shows do_not_write, reply only to answer something the person wrote: where they have written nothing since asking and wait for no answer, the reply is refused. The result says that the mark is there, and so does the approval when the owner is asked.',
  kind:'conversation',permission:'conversations.reply',clauses:['CONVERSATION-001','MAIL-001','SURFACE-001','SURFACE-002'],
  input:{id:conversationId,content:{type:'string',maxLength:100000,description:'Your words alone. An email carries a name and a line about AI above them and the signature of the mailbox below them, so write neither yourself. The request a person approves shows the whole email.'},revision:{type:'integer',minimum:0,description:'ticket.revision from happytohelp.conversations.read, read just before.'},
   last_message_id:{type:['string','null'],maxLength:200,description:'ticket.last_message_id from the same read.'},media_ids:{type:'array',items:targetId,maxItems:20,uniqueItems:true},...fileIdsInput,...sendAtInput,...askOwnerInput,...runsOutInput,...moneyInput,...kindInput,...askForKindInput,...askForAddressInput,...followUpInput,...tellsInput},
  required:['id','content','revision','last_message_id'],
  output:{scheduled:scheduledOutput,message:{type:'object',properties:{id:targetId,conversation_id:targetId,revision:{type:'integer'},effects:{enum:['processed','pending']},do_not_write:{type:'string',description:'Present when a recipient asked not to be written to.'},already_sent:{type:'string',description:'Present when an earlier reply already has these words, so nothing was sent again. The message is that earlier reply.'},email_status:{type:'object',properties:{state:{type:'string'},updatedAt:{type:'integer'},reason:{type:'string'},detail:{type:'string'},
   requester_rule:{type:'string'},accepted_copies:{type:'integer'},primary:{
    type:'object',properties:{route:{type:'string'},current_requester:{type:'boolean'},matches_preference:{type:'boolean'}},
    required:['route','current_requester'],additionalProperties:false,
   },delivery:{
   type:'object',properties:{state:{enum:['delivered','bounced','partial']},updatedAt:{type:'integer'},delivered:{type:'integer'},bounced:{type:'integer'},unconfirmed:{type:'integer'}},
   required:['state','updatedAt','delivered','bounced','unconfirmed'],additionalProperties:false,
  },requester_copy:requesterCopySchema},required:['state'],additionalProperties:false}},required:['id','revision','effects'],additionalProperties:false}},
  oneOf:['scheduled','message'],
  recorded:replyRecord,
  target,
  words:async(_actor,args)=>String(args.content),
  async prepare(actor,args,ctx,waits=false){
   requireRunsOut(args)
   if(!shown&&!waits&&await askedBefore(env,args,ctx))return stillWaits(()=>this.prepare(actor,args,ctx,true))
   const at=shown??written(args),conversation=await target(actor,String(args.id)),content=String(args.content),media=(args.media_ids??[]) as string[]
   // Provider threads can have a shared audience which ticket contacts do not describe.
   if(!businessReplyChannel(conversation.channel))throw channelRefusal(conversation.channel)
   if(!content.trim()&&!media.length)throw invalidArgument('content','words for the customer. Blank text is accepted only with media_ids, the attachments you uploaded to this ticket')
   if(!content.trim()&&fileIdsOf(args).length)throw invalidArgument('content','words that go with the file, such as what it is and what it asks for')
   const requestedFollowUp=!!args.follow_up
   const [contacts,sender,attachments,readerRows,typed,mailed]=await env.DB.batch<NotificationContact&ReplyReader&{object_key:string;filename:string;size:number;name:string|null;addresses:string}>([
    env.DB.prepare(`${requestedFollowUp?followupContactsSql:notificationContactsSql} WHERE c.id=? AND c.project_id=? ORDER BY ct.id=c.contact_id DESC,ct.id`).bind(conversation.id,actor.projectId),
    env.DB.prepare('SELECT id,email FROM users WHERE id=?').bind(actor.id),
    env.DB.prepare(`SELECT id,filename,size,object_key FROM media WHERE id IN (SELECT value FROM json_each(?))
     AND conversation_id=? AND project_id=? AND uploaded_by=? AND message_id IS NULL
     AND NOT EXISTS(SELECT 1 FROM conversation_note_media WHERE media_id=media.id) ORDER BY id`).bind(JSON.stringify(media),conversation.id,actor.projectId,actor.id),
    env.DB.prepare(replyReadersSql(requestedFollowUp)).bind(...replyReadersParams(conversation.id,actor.projectId)),
    env.DB.prepare(typedAddressSql(requestedFollowUp)).bind(conversation.id,actor.projectId),
    env.DB.prepare(replyAddressesSql).bind(conversation.id,actor.projectId),
   ])
   const {recipients}=messageNotificationRecipients(contacts.results,sender.results[0],'business-agent')
   const recipientDigest=await notificationRecipientDigest(conversation.channel,recipients)
   // Only the same words to the same people are a repeat. A changed requester makes them a new reply.
   const handed=await filesFor(env,actor,ctx.origin,args,{id:conversation.contact_id,email:recipients[0]?.email},attachments.results.reduce((sum,file)=>sum+file.size,0))
   const check=await repeatCheck(env,actor,args,handed,attachments.results)
   const sent=await repeatedReply(env,actor,conversation.id,content,check,recipientDigest)
   if(!sent&&!waits&&moved(conversation,at))throw new ToolRefusal('revision_conflict')
   const sendAt=await sendTime(env,args,ctx,!!sent)
   const followUp=await opensFollowUp(env,actor,conversation,args.follow_up)
   if(sent)throw await replyAlreadySent(env,actor,sent,args.tells)
   if(sendAt!==null)await requireNoneWaiting(env,actor,conversation.id,content)
   if(attachments.results.length!==media.length)throw new ToolRefusal('not_found')
   const files=requireFiles(handed)
   // After the repeat check: a reply already sent is answered as that, whatever happened to its facts since.
   const told=await factsToTell(env,actor.projectId,args.tells,[conversation.contact_id])
   const fromTool=apiRequestChannel(conversation.channel)
   // Released mail with no proven sender keeps the ticket's own id as its requester. Nobody reads it but by email.
   if(fromTool||!recipients.length&&conversation.contact_id===conversation.id)await requireMailedRequester(env,actor.projectId,conversation,contacts.results,recipients)
   const readers=readerRows.results
   // Match the positional mail delivery keys before adding other readers.
   const recipientIds=[...new Set([...recipients,...readers].map(recipient=>recipient.id))]
   if(files.length&&recipientIds.some(id=>id!==conversation.contact_id))throw invalidArgument('file_ids','a file is for the requester alone. Somebody else also receives or reads this reply')
   if(!recipientIds.length)throw new ToolRefusal('recipient_unavailable')
   const readerIds=new Set(readers.map(reader=>reader.id))
   const names=new Map(contacts.results.map(contact=>[contact.id,contact.name?.trim()||'Customer']))
   const mailOnly=recipients.filter(recipient=>!readerIds.has(recipient.id))
   // Keep a native contact reference for every recipient before an approval sends anything.
   const audience=[
    ...readers.map(({channel,label,id})=>`${channel==='widget'?'Widget chat':'Customer portal'}: ${label} (${id})`),
    ...mailOnly.map(({id})=>`Email recipient: ${names.get(id)} (${id})`),
   ]
   const asked=contacts.results.filter(contact=>contact.do_not_write&&recipientIds.includes(contact.id)).map(contact=>contact.id),marked=asked.length>0
   if(marked)await requireAsked(env,actor.projectId,conversation.id,[...new Set(asked)])
   const {items:mail,digest:mailDigest}=await shownMail(env,draftOf(actor,conversation,args,recipients,typed.results,followUp),ctx.approvers,readers.length>0)
   const only=await onlyAddress(env,actor.projectId,recipients,readers)
   if((args.money_rule as {choice?:string}|undefined)?.choice&&(recipientIds.some(id=>id!==conversation.contact_id)||recipients.length&&!only))
    throw new ToolRefusal('approval_required',undefined,{reason:'This reply may reach someone besides the customer who wrote. Nothing was sent. Set ask_owner with a new idempotency_key.'})
   return {
    only,
    state:{conversation,planned:written(args),marked,recipientDigest,recipientIds,readers,addresses:mailed!.results[0]!.addresses,followUp,told,sendAt,mailDigest,subjectDigest:await hashToken(conversation.subject)},counterparty:'known',
    measure:recipientIds.length,content:[conversation.subject,content],hasAttachments:attachments.results.length+files.length>0,
    summary:{target:{id:conversation.id,name:conversation.subject||'Support ticket'},
     recipients:recipients.map(recipient=>recipient.email),
     items:[...askOwnerItems(REPLY_TOOL,args),...await runsOutItems(env,actor.projectId,args),...twiceItems(args),...kindItems(args),...addressItems(REPLY_TOOL,args,only),...await sendTimeItems(env,actor.projectId,sendAt),fromTool?`Request handed over by ${conversation.channel.slice(4)||'another tool'}`:conversation.channel==='email'?'Email ticket':'Widget ticket',
      ...followUp?['Opens a new follow-up ticket. The closed ticket stays closed.']:[],...audience,...(marked?[markedNote]:[]),
      ...(typed.results.length?['The requester’s address was typed into that tool and has not been confirmed. It may belong to somebody else.']:[]),
      ...told.map(fact=>fact.words),
      ...attachments.results.map(file=>`Attachment ${file.filename}`),...fileItems(ctx.origin,files),...mail].filter(item=>item.trim())},
   }
  },
  delivery(actor,{conversation,planned,recipientDigest,recipientIds,readers,subjectDigest}){
   // The arguments (text and attachments) are already in the plan; this binds who reads it.
   return {audience:'ticket-customers',recipients:recipientIds.length,evidence:{project:actor.projectId,ticket:conversation.id,
    channel:conversation.channel,contact:conversation.contact_id,mailbox:conversation.mailbox_id,revision:planned.revision,
    lastMessage:planned.last_message_id,recipientDigest,recipientIds,readers:readers.map(({id,channel})=>[id,channel]),subjectDigest}}
  },
  async execute(actor,args,authority,{conversation,marked,recipientDigest,recipientIds,readers,addresses,followUp,told,subjectDigest,mailDigest,sendAt}){
   const {sql,params,ctx,operationId}=authority[nativeAgentAuthority]
   await requireReplyRule(env,args,authority)
   requireOwnerYes(REPLY_TOOL,args,ctx)
   requireMoneySaid(args,ctx)
   const at=shown??written(args)
   // A yes that came after the time sends the words now.
   if(sendAt!==null&&sendAt>workflowNow(env))return {scheduled:{...await scheduleReply(env,actor,authority,{conversation,at,sendAt,content:String(args.content),readers,recipientDigest,recipientIds,subjectDigest,mailDigest,tells:(args.tells??[]) as string[],kind:typeof args.kind_id==='string'?{kind:args.kind,kind_id:args.kind_id,approved:ctx.approvers.length>0}:null,
    money:guard=>moneySaid(env,ctx,args,{projectId:actor.projectId,tool:REPLY_TOOL,target:{type:'conversation',id:conversation.id}},guard)}),...(marked?{do_not_write:markedNote}:{})}}
   const audience=replyReadersGuard(readers,followUp)
   const result=await sendConversationMessage(env,actor,conversation,{
    localId:`agent-door:${ctx.operationId}`,content:String(args.content),expectedRevision:at.revision,
    expectedLastMessageId:at.last_message_id,mediaIds:args.media_ids as string[]|undefined,
    requireAvailableRequester:true,...followUpAdmission(followUp),
    [messageAuthority]:{sql:`(EXISTS(${sql}) AND EXISTS(SELECT 1 FROM conversations WHERE id=? AND project_id=? AND contact_id=? AND coalesce(requester_id,contact_id)=contact_id AND mailbox_id IS ? AND channel=? AND subject IS ?)) AND (${audience.sql} AND (${replyAddressesSql})=?)`,
     args:[...params,conversation.id,actor.projectId,conversation.contact_id,conversation.mailbox_id,conversation.channel,conversation.subject,
      ...replyReadersParams(conversation.id,actor.projectId),audience.value,conversation.id,actor.projectId,addresses]},
    [messageAuthorship]:{kind:'ai',sourceKind:'business-agent',sourceId:operationId,sourcePart:null},
    [messageCommit]:(messageId,ticketId,now)=>[...authorityAssertions(env,authority),...sendAgentFiles(env,actor.projectId,fileIdsOf(args),messageId,ticketId,now),agentOperation(env,authority,'conversation',ticketId,
     {sql:'EXISTS(SELECT 1 FROM messages WHERE id=?)',params:[messageId]},
     {message_id:messageId,notification_recipient_digest:recipientDigest,notification_recipient_ids:recipientIds,notification_subject_digest:subjectDigest,...(mailDigest?{notification_mail_digest:mailDigest}:{})}),...tellStatements(env,actor.projectId,told,messageId),
     ...moneySaid(env,ctx,args,{projectId:actor.projectId,tool:REPLY_TOOL,target:{type:'conversation',id:ticketId}},{sql:'EXISTS(SELECT 1 FROM messages WHERE id=?)',params:[messageId]}),...markKind(env,actor.projectId,args,ctx,{message:messageId})],
   })
   if(!result.accepted)throw new ToolRefusal(result.reason==='conversation_changed'?'revision_conflict':result.reason??'admission_denied')
   const {id,revision,conversation_id}=result.message
   // Once admitted, the outbox owns recovery. A later effect failure cannot
   // turn a committed message into a refused command that invites a new send.
   let effects='processed'
   if(!result.duplicate){
    try{await applyMessageEffects(env,result.message,actor)}catch{effects='pending'}
   }
   try{await broadcastConversationMessage(env,actor.projectId,conversation_id)}catch{effects='pending'}
   const email_status=await committedReplyMailStatus(env,actor.projectId,id)
   return {message:{id,conversation_id,revision,effects,...(marked?{do_not_write:markedNote}:{}),email_status}}
  },
 }
}
