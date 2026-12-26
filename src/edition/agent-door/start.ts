import {HTTPException} from 'hono/http-exception'
import type {Actor,Env,Job} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {errorReason} from '../../platform/error-reason'
import {agentOperation,authorityAssertions,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {rateLimits} from '../../platform/limit-config'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import {requireDestinationScope} from '../../modules/access/destination-scope'
import {admitMessage,messageAuthority,messageAuthorship,messageCommit,preserveAssignment} from '../../modules/conversations/admission'
import {emailConfigured} from '../../modules/integrations/email-config'
import {notificationRecipientDigest} from '../../modules/integrations/notification-recipients'
import {assertPublicReplyPlaceholders} from '../../modules/macros'
import {reserveOutboundTicket} from '../../modules/management/outbound-ticket-store'
import {START_TOOL} from '../../platform/agent-message-tools'
import {askOwnerItems,requireOwnerYes,requireYesToPerson} from './ask-owner'
import {START_ONCE} from './customer-kinds'
import {moneyInput,requireMoneySaid} from './money-hold'
import {moneySaid,twiceItems} from './money-look'
import type {ExternalAction} from './external-tools'
import {tellStatements} from '../../modules/customers/facts/write'
import {tellsInput} from './facts-shape'
import {factsToTell,type ToldFact} from './facts-told'
import {targetId} from './input'
import {invalidArgument} from './refusals'
import {startRecord} from './run-record'
import {sendAgentFiles} from '../../modules/agent-files/store'
import {fileIdsInput,fileIdsOf,fileItems,filesFor,requireFiles} from './files-with-mail'
import {repeatCheck} from './repeated-files'
import {shownMail} from './mail-shown'
import {addressItems,askForAddressInput,onlyAddress} from './address-yes'
import {withoutRepeats} from './repeated-start'
import {audienceOf,newPersonAdmission,skip,skippedSchema,type NewPerson,type Recipient,type Skipped} from './start-people'

/** One approved call fits one Worker request, with room to spare (docs/AGENT-DOOR.md). */
export const maxPeople=20
interface Preparation {
 recipients:Recipient[]
 skipped:Skipped[]
 subject:string
 mailbox:{id:string;address:string}|null
 digest:string
 told:ToldFact[]
 mailDigest:string
}
interface Started {person:string;id:string;conversation_id:string;message_id:string}

/** Nothing was written for this person. Any other error leaves that unknown. */
const refused=(error:unknown)=>error instanceof ToolRefusal||error instanceof HTTPException||String(error).includes('IMPORT_ATOMIC_GUARD')

/** The first connected mailbox. None leaves the workspace's own sender. */
export const sendingMailbox=(env:Env,actor:Pick<Actor,'projectId'>)=>env.DB.prepare(`SELECT id,address FROM mailbox_connections WHERE project_id=? AND status='connected'
 AND coalesce(json_extract(cursor_json,'$.mode'),'live')='live' AND (provider='forwarding' OR credential_cipher IS NOT NULL) ORDER BY created_at,id LIMIT 1`)
 .bind(actor.projectId).first<{id:string;address:string}>()
/** Everyone gets the same mail, so the first person's stands for all. */
export const startDraft=(actor:Pick<Actor,'id'|'projectId'>,args:Record<string,unknown>,mailbox:{id:string}|null,recipients:readonly {email:string}[])=>({projectId:actor.projectId,actorId:actor.id,conversationId:null,
 mailboxId:mailbox?.id??null,subject:String(args.subject).trim(),content:String(args.content),fileIds:fileIdsOf(args),recipients:recipients.slice(0,1)})

export function startAction(env:Env):ExternalAction<Preparation>{
 return {
  name:'conversations.start',title:'Start a conversation with people the company already deals with',
  description:`Write first, by email, to one person or to a named list of up to ${maxPeople}. Each person gets a conversation of their own, and nobody sees another person's address. This is service mail to people the company already deals with, about something that concerns them: a changed appointment, a class moved, an order. It is not a newsletter and never for promotion. To answer a ticket, open or closed, use happytohelp.conversations.reply instead. For somebody the company knows from elsewhere who is not here yet, give new_person instead of people: one person, whom the owner is always asked about. Never use it for a list of strangers. People who asked not to be written to, turned email off, or whose address bounced are left out, and the result says who and why. For people already here, a rule that allows outside messages or a lasting yes to the one address (ask_for_address) can let this mail go. A yes to replies alone cannot. Each approval otherwise covers just the people and words shown. A decision about money or a message marked ask_owner always waits. Repeating the call with the same idempotency key never sends twice.`,
  kind:'conversation',permission:'conversations.reply',clauses:['CONVERSATION-001','MAIL-001','NOTIFY-001'],once:START_ONCE,
  input:{people:{type:'array',items:{type:'string',minLength:1,maxLength:320},minItems:1,maxItems:maxPeople,uniqueItems:true,description:'Contact ids from happytohelp.people.read, or the email addresses of people already here. Give either this or new_person.'},
   new_person:{type:'object',description:'One person the company knows who has never written here. The owner reads all three and decides. Only that yes adds the person and sends the message.',
    properties:{email:{type:'string',minLength:3,maxLength:320},name:{type:'string',minLength:1,maxLength:200},
     known_from:{type:'string',minLength:1,maxLength:300,description:'How the company knows this person, in one short sentence, such as: Booked the May course by phone on 3 April. Say only what you have read or were told.'}},
    required:['email','name','known_from'],additionalProperties:false},
   subject:{type:'string',minLength:1,maxLength:500},content:{type:'string',minLength:1,maxLength:100000,description:'The same text for everyone. Do not name one recipient to another. The email carries a name and a line about AI above your words and the signature of the mailbox below them, so write neither yourself.'},...fileIdsInput,...moneyInput,
   ask_owner:{type:'string',minLength:1,maxLength:300,description:'Set this to a short reason when the owner must approve this message, even if the rules let it go. The customer does not see the reason.'},...askForAddressInput,...tellsInput},
  required:['subject','content'],
  output:{started:{type:'array',items:{type:'object',properties:{person:{type:'string'},id:targetId,conversation_id:targetId,message_id:targetId},required:['person','id','conversation_id','message_id'],additionalProperties:false}},
   skipped:skippedSchema,delivery:{type:'string'}},
  // Every call opens new conversations, so it names no existing record.
  subject:()=>null,
  recorded:startRecord,
  changed:result=>(result.started as Started[]).map(person=>person.conversation_id),
  target:async()=>null,
  words:async(_actor,args)=>`${args.subject}\n${args.content}`,
  async prepare(actor,args,ctx){
   const content=String(args.content),subject=String(args.subject).trim(),person=args.new_person as NewPerson|undefined
   if(!person===!args.people)throw invalidArgument('people','either people who are here already or one new_person, not both')
   // The owner decides on these words, so nothing in them may hide or turn round what is shown.
   for(const field of ['name','known_from'] as const)if(person&&(!/[\p{L}\p{N}]/u.test(person[field])||/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(person[field])))throw invalidArgument('new_person.'+field,'one plain line of text, not blank, without characters that change the direction of writing')
   if(fileIdsOf(args).length&&!person&&(args.people as string[]).length!==1)throw invalidArgument('people','one person in a call with file_ids, because a file goes to nobody but the person it is for. Call once for each person')
   if(!content.trim())throw invalidArgument('content','words for the people you write to, not blank')
   if(!subject||/[\r\n]/.test(subject))throw invalidArgument('subject','one line of text, not blank','Your order ships on Monday')
   try{assertPublicReplyPlaceholders(content)}catch{throw new ToolRefusal('invalid_arguments',undefined,{reason:'Resolve the placeholders in the text first'})}
   try{await requireDestinationScope(env,actor,null)}catch(error){if(error instanceof HTTPException)throw new ToolRefusal('permission_denied');throw error}
   const settings=await env.DB.prepare('SELECT is_enabled FROM email_settings WHERE project_id=?').bind(actor.projectId).first<{is_enabled:number}>()
   if(!emailConfigured(env)||settings?.is_enabled===0)throw new ToolRefusal('email_off',undefined,{reason:'Outgoing email is off for this workspace'})
   const audience=await audienceOf(env,actor,args)
   const handed=audience.recipients.length?await filesFor(env,actor,ctx.origin,args,audience.recipients[0]!):[]
   const check=await repeatCheck(env,actor,args,handed)
   const {recipients,skipped}=await withoutRepeats(env,actor,ctx,{subject,content,check},audience)
   if(!recipients.length)throw new ToolRefusal('recipient_unavailable',undefined,{...(skipped.some(person=>person.reason==='may_have_it')?{uncertain:true}:{}),skipped})
   const files=requireFiles(handed)
   const told=await factsToTell(env,actor.projectId,args.tells,[...recipients,...skipped].flatMap(person=>person.id??[]))
   const mailbox=await sendingMailbox(env,actor)
   const names=new Map<string,string>()
   if(skipped.some(person=>person.id)){
    const {results}=await env.DB.prepare('SELECT id,name FROM contacts WHERE project_id=? AND id IN (SELECT value FROM json_each(?))').bind(actor.projectId,JSON.stringify(skipped.flatMap(person=>person.id??[]))).all<{id:string;name:string|null}>()
    for(const row of results)names.set(row.id,row.name?.trim()||'Customer')
   }
   const [first]=recipients
   const {items:mail,digest:mailDigest}=await shownMail(env,startDraft(actor,args,mailbox,recipients),ctx.approvers,false)
   const address=person||skipped.length?null:await onlyAddress(env,actor.projectId,recipients)
   return {
    only:address,
    state:{recipients,skipped,subject,mailbox,told,mailDigest,digest:await hashToken(JSON.stringify([recipients.map(({id,email})=>[id,email]),skipped.map(({person,reason})=>[person,reason])]))},
    // New for the company's policy whether or not they turn out to be here, so the answer does not tell the agent which.
    counterparty:person?'new':'known',measure:recipients.length,hasAttachments:files.length>0,content:[subject,content,...(person?[person.name,person.known_from]:[])],
    summary:{...(recipients.length===1?{target:{id:first.id,name:first.name}}:{}),
     recipients:recipients.map(person=>person.email),
     items:[...askOwnerItems(START_TOOL,args),...twiceItems(args),...addressItems(START_TOOL,args,address),recipients.length===1?'New conversation with one person':`The same message to ${recipients.length} people, one separate conversation each. Nobody sees another person’s address`,
      ...(person?[first.added?`${first.name} <${first.email}> has never written here. Your yes adds this person and sends this one message. It allows no other`
       :`Your manager asked for ${person.name.trim()} as a new person. Somebody with this address is already here, so nobody is added`,
       `How the company knows this person, in your manager’s words: ${person.known_from.trim()}`]:[]),
      ...recipients.map(({id,name})=>`Email recipient: ${name} (${id})`),
      ...skipped.map(({person,id,detail})=>`Left out. ${detail} ${id?`${names.get(id)} (${id})`:person}`),
      ...told.filter(fact=>recipients.some(({id})=>id===fact.customer)).map(fact=>fact.words),...fileItems(ctx.origin,files),...mail]},
   }
  },
  delivery(actor,{recipients,mailbox,digest}){
   return {audience:'named-people',recipients:recipients.length,evidence:{project:actor.projectId,recipientIds:recipients.map(({id})=>id),
    audienceDigest:digest,mailbox:mailbox?.id??null}}
  },
  async execute(actor,args,authority,state){
   requireOwnerYes(START_TOOL,args,authority[nativeAgentAuthority].ctx)
   requireMoneySaid(args,authority[nativeAgentAuthority].ctx)
   requireYesToPerson(args,authority[nativeAgentAuthority].ctx)
   const started:Started[]=[],skipped=[...state.skipped],jobs:{body:Job}[]=[]
   // Each person commits alone. What may already be sent must be reported, never turned into a refusal that invites a second send.
   let refusal:unknown,unconfirmed=false
   for(const person of state.recipients){
    // The call's own receipt may already be used, so nobody after an unknown first message is tried.
    if(unconfirmed&&!started.length){skipped.push(skip(person.person,'not_sent',person.id));continue}
    const first=!started.length,start=()=>startOne(actor,person,args,authority,state,first)
    try{
     // A lost answer is asked for once more. The same identities find what was committed. A refusal
     // of the second try says nothing about the first, so the outcome stays unknown.
     const one=await start().catch(error=>{if(refused(error))throw error;return start().catch(()=>{throw error})})
     started.push(one.started)
     if(one.job)jobs.push({body:one.job})
    }catch(error){
     if(refused(error))refusal=error
     else{unconfirmed=true;console.error('Started conversation unconfirmed',errorReason(error))}
     skipped.push(skip(person.person,refused(error)?'not_sent':'unconfirmed',person.id))
    }
   }
   if(!started.length&&!unconfirmed)throw refusal
   try{if(jobs.length)await env.JOBS.sendBatch(jobs)}catch{console.error('Started conversations remain on the durable outbox for scheduled recovery')}
   return {started,skipped,delivery:`Queued for email. At most ${rateLimits(env).outboundNoticesPerProjectMinute} first messages leave this workspace each minute. Read this operation with happytohelp.operations.read to see who got it.`}
  },
 }

 /** The path a teammate's New ticket takes: reserve the ticket, then admit its first message. Both
  * identities come from this call, so repeating it finds the same ticket and message. */
 async function startOne(actor:Actor,person:Recipient,args:Record<string,unknown>,shared:NativeAgentAuthority,{subject,mailbox,told,mailDigest}:Preparation,first:boolean):Promise<{started:Started;job:Job|null}>{
  const capability=shared[nativeAgentAuthority],{ctx}=capability,content=String(args.content)
  // The first receipt carries the call's own operation. operations.read finds the others from it.
  const operationId=first?capability.operationId:crypto.randomUUID()
  const authority:NativeAgentAuthority={[nativeAgentAuthority]:{...capability,operationId}}
  const localId=`agent-door:${ctx.operationId}:${(await hashToken(person.id)).slice(0,32)}`
  // A person who is not here yet is added in the ticket's own commit, which checks again that they were not erased or blocked.
  const admission=person.added&&newPersonAdmission(actor.projectId,person.email).guard()
  const adding=admission?{[nativeAgentAuthority]:{...authority[nativeAgentAuthority],sql:`${capability.sql} AND ${admission.sql}`,params:[...capability.params,...admission.params]}}:authority
  const {conversationId}=await reserveOutboundTicket(env,actor,{...adding,source:'api'},{kind:'email',localId,
   ...(person.added?{requesterId:null,requesterEmail:person.email,requesterName:person.name}:{requesterId:person.id,requesterEmail:null,requesterName:''}),subject,content,
   mailboxId:mailbox?.id??null,fromAddress:null,cc:[],bcc:[]})
  const [digest,subjectDigest]=await Promise.all([notificationRecipientDigest('email',[person]),hashToken(subject)])
  const result=await admitMessage(env,{projectId:actor.projectId,conversationId,actor,localId,content,expectedRevision:0,expectedLastMessageId:null,
   [preserveAssignment]:true,requireAvailableRequester:true,
   [messageAuthority]:{sql:`EXISTS(${capability.sql}) AND EXISTS(SELECT 1 FROM conversations WHERE id=? AND project_id=? AND contact_id=?)`,args:[...capability.params,conversationId,actor.projectId,person.id]},
   [messageAuthorship]:{kind:'ai',sourceKind:'business-agent',sourceId:operationId,sourcePart:null},
   [messageCommit]:(messageId,ticketId,now)=>[...authorityAssertions(env,authority),...sendAgentFiles(env,actor.projectId,fileIdsOf(args),messageId,ticketId,now),agentOperation(env,authority,'conversation',conversationId,
    {sql:'EXISTS(SELECT 1 FROM messages WHERE id=?)',params:[messageId]},
    {message_id:messageId,notification_recipient_digest:digest,notification_recipient_ids:[person.id],notification_subject_digest:subjectDigest,...(mailDigest?{notification_mail_digest:mailDigest}:{})}),...tellStatements(env,actor.projectId,told.filter(fact=>fact.customer===person.id),messageId),
    // One call says it once, for everyone it writes to.
    ...(first?moneySaid(env,ctx,args,{projectId:actor.projectId,tool:START_TOOL,target:{type:'conversation',id:conversationId}},{sql:'EXISTS(SELECT 1 FROM messages WHERE id=?)',params:[messageId]}):[])]})
  if(!result.accepted)throw new ToolRefusal(result.reason??'admission_denied')
  const id=String(result.message.id)
  const outbox=await env.DB.prepare('SELECT id FROM conversation_outbox WHERE project_id=? AND conversation_id=? AND message_id=? AND delivered_at IS NULL').bind(actor.projectId,conversationId,id).first<{id:number}>()
  return {started:{person:person.person,id:person.id,conversation_id:conversationId,message_id:id},
   job:outbox&&{type:'outbox.recover',id,projectId:actor.projectId,conversationId,outboxId:outbox.id}}
 }
}
