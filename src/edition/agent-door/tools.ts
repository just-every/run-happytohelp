import {changeNoticeProofs} from '../../modules/workflows/change-notice'
import {noticeClauses,noticeReport,noticeWrite,readNotices} from './notices'
import {conversationList} from './conversation-list'
import {articleList,articleListInput} from './article-list'
import {afterId,idPage,nextCursor,pageCursor,pageSize} from './id-page'
import {waitingTurnRead} from './waiting-turn'
import {stoppedReplyRead} from './stopped-mail'
import {listInput,listOutput,readInput,requester,requestResolutionSchema,ticketUrlSchema} from './conversation-schema'
import {withSupportReadEffects} from './read-effects'
import {catchupTools} from './catchup'
import {withConversationEffects} from './conversation-effects'
import type {Env} from '../../platform/env'
import {HTTPException} from 'hono/http-exception'
import {ToolRefusal,type ToolDefinition,type ToolContext,type JsonSchemaObject} from '../../vendor/agent-base/modules/agent-door/index.ts'
import {accessFor,actorFor,articleRead,contextRead,conversationRead,jobRead,operationRead,readClasses,readable,redacted} from './read.ts'
import {readConversationReport} from '../../modules/reports/read'
import {addDays,reportRange} from '../../modules/reports/calendar'
import {mutateTicket} from '../../modules/tickets/mutate'
import {solving} from '../../modules/tickets/fields'
import {unansweredItem,unansweredQuestions,UnansweredQuestionsError} from '../../modules/conversations/unanswered'
import {findTag,ticketTag} from '../../modules/tickets/tags'
import {setNoReplyNeeded} from '../../modules/conversations/no-reply-needed'
import {privateNotes} from '../../modules/collaboration/note-read'
import {createNote} from '../../modules/collaboration/notes'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import {savedReplies,savedReply,projectSettings,customerChannels,ownDraft,staffProject} from './support-reads'
import {saveReplyDraft} from '../../modules/conversations/drafts'
import {contactWritable} from '../../platform/contact-state'
import {setTicketProblem} from './problem-link'
import {prepareDraftTool} from './prepare-draft'
import {specialistTools} from './specialist'
import {importTools} from './import'
import {legacyImportTools} from './legacy-import'
import {externalTools} from './external-tools'
import {workflowNoticeKind} from './workflow-notice-kind'
import {starterHelpTools} from './starter-help'
import {settingsUpdateTools} from './settings-update'
import {switchOnTools} from './switch-on'
import {conversationId,targetId as string} from './input'
import {argumentFields,invalidArgument} from './refusals'
import {mailArrivalSchema} from './mail-arrival'
import {mentionWords} from './money-rule'
import {filesFollowMail} from './file-policy'
import {replyPermission,replyPermissionSchema} from './reply-permission'
import {kindsHere} from './answer-kinds'
import {addressesHere} from './address-yes'
import {turnReporting} from '../../modules/integrations/turn-authority'
import {teammates} from './teammates'
import {blockRequester,spamStatus} from '../../modules/tickets/spam'
import {requesterProof,withRequesterProof} from './requester-proof'
import {doNotWriteTool,doNotWriteSchema} from './do-not-write'
import {factTools} from './facts'
import {toolWithTimes} from './times'
import {outsideDeskTools} from './outside-desk'
import {answeredBeforeSchema,besideMailbox,withOtherDesk} from './other-desk'
import {withCustomerFacts} from './facts-told'
import {askedOwnerSchema,withOwnerAnswers} from './owner-answers'
import {ticketFactsSchema} from './facts-shape'
import {waitingDraftSchema,withWaitingDraft} from './waiting-draft'
import {withdrawTool} from './withdraw-reply'
import {publicationFields,publicationInfo} from './publication-requests'
import {publicationControls} from './publication-controls'
import {filesTool} from './files-add'
import {ticketUrl} from '../../modules/api-integrations/ticket-link'
import {optOutTools} from './opt-outs'
import {scheduledRepliesSchema,withScheduledReplies} from './scheduled-read'
import {unschedule} from './unschedule'
import {takeOutTools} from './take-out'
import {aiReplyTools} from './ai-replies'
import {awayMessageTools} from './away-message'
import {automaticMessagesOff} from './automatic-messages-off'
import {heldMailSchema,heldMailTools} from './held-mail'
import {ownerAnswersSchema} from './owner-waiting'
import {outsideTools} from './outside'
import {cannotWait,cannotWaitSchema} from './cannot-wait'
import {olderWaitingSchema} from './older-waiting'
import {followedMailboxesSchema} from './followed-mailboxes'
import {outsideDeskPointer,outsideDeskSchema} from './outside-desk-pointer'
import {doNotWriteMarkSql,doNotWriteView} from '../../modules/customers/do-not-write'
const text={type:'string',minLength:1,maxLength:50000}
const schema=(properties:Record<string,unknown>={},required=Object.keys(properties)):JsonSchemaObject=>({type:'object',properties:properties as any,required,additionalProperties:false})
const record={type:'object'},array={type:'array',items:record}
const readOutputs:Record<string,Record<string,unknown>>={
 'notices.read':{notices:noticeReport},
 'conversations.list':listOutput,
 'conversations.read':{ticket:{...record,description:'Compare original_requester with message author by ticket-local contact ref. Unknown means there is no reliable original. requester_id describes current access. requester gives the current name and email, only with the happytohelp.people.read scope. requester_email, with the same scope, says whether the address is verified and by what; never look an unverified address up as this customer. history comes with include_history, otherwise history_count.',properties:{url:ticketUrlSchema,requester,request_resolution:requestResolutionSchema,do_not_write:doNotWriteSchema,facts:ticketFactsSchema,asked_owner:askedOwnerSchema,scheduled_replies:scheduledRepliesSchema,draft_waiting:waitingDraftSchema,answered_before:answeredBeforeSchema,if_it_cannot_wait:cannotWaitSchema}},
  messages:{...array,description:'Identify each turn by id and revision. Use author.kind and the ticket-local author.ref for contacts. actor_id can change on merge. For sponsored turns use prepared_by. Customer messages include customer_turn when visible. Check origin and action, received_at, released_at, committed_at and event_type, state and attempts. Unknown origin is not evidence of human intake. mail_subject is the subject of a new mail that joined this ticket under another subject: the customer may be asking about something else. email_status.requester_copy says whether the requester recorded at publication had their own copy and what happened to it.'},
  attachments:{...array,description:'Exact waiting reads return only filename, content_type and size for the selected public message.'},activity:array,jobs:array},
 'saved_replies.list':{data:array,sort:{type:'string'},direction:{type:'string'},pagination:record},'saved_replies.read':{reply:record},'settings.read':{settings:record},'drafts.read':{draft:{type:['object','null']}},'notes.read':{notes:{...array,maxItems:100,description:'Newest first. replaced: true marks one that a newer note took the place of.'},more:{type:'boolean',description:'Older notes were left out.'}},
 'context.read':{context:record},'articles.list':{articles:{...array,maxItems:pageSize},next_cursor:nextCursor},'articles.read':{article:{...record,properties:publicationFields,description:'public_url is the link to give a customer; null while the article is a draft or limited to some readers.'}},'jobs.read':{job:record},'operations.read':{operation:record},'reports.read':{report:{...record,description:'Tickets started from start up to, not including, end, in the workspace time zone. Durations are milliseconds. people counts requesters. topics has one row per ticket tag, at most 100, most tickets first; a ticket counts under each of its tags and topic null holds untagged tickets. open lists the oldest 100 of these tickets not Solved or Closed; use an earlier start for older ones. aiResolution counts only tickets no person was assigned to, and an agent reply assigns its sponsor.'}},'people.read':{people:{...array,items:{type:'object',properties:{do_not_write:doNotWriteSchema}},maxItems:pageSize},next_cursor:nextCursor},'teammates.list':{teammates:{...array,maxItems:pageSize},next_cursor:nextCursor},'workflows.read':{workflows:array},'ai.read':{assistants:array},'integrations.read':{mail_arrival:mailArrivalSchema,replies:replyPermissionSchema,email:{...record,description:'inbound_address is where customers write. receiving.ready false means mail to it cannot arrive yet, and reason says why. sending is remote when mail leaves this installation, local for development, unavailable when none is set up or email is off. sending_off_because appears when a provider is set up and MAIL_MODE=off alone keeps email off, with the command that turns it on; the owner decides whether to. not_leaving appears while the newest mail was not confirmed by the provider.'},
  links:{...record,description:'Public help center and contact form. Null when the installation has no public address.'},
  business_reporting:{...record,description:'Whether new tickets and customer replies are counted in the Business: state on or off, reason and a plain explanation.'}},
}
const output=(properties:Record<string,unknown>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
// Returned only when they apply: kept_waiting to the linked owner's needs_reply:true and nothing else, mail_arrival with an empty unfiltered queue, held_mail on a first page while mail waits in Suspended, owner_answers on a needs_reply first page while an answer of the owner's is not acted on, older_waiting there while older tickets are still open in the other desk, followed_mailboxes there while a mailbox is only read, outside_desk on the first page of an unfiltered list while the company keeps another desk, the requester to a grant that may read customer identities.
const optionalOutputs:Record<string,Record<string,unknown>>={'conversations.list':{kept_waiting:{type:'integer',minimum:0,description:'With needs_reply alone, for the owner who runs this installation, by a Run Edit Run Business or a key they made, the latest time in milliseconds a still waiting message was heard in the kept desk, or zero. Zero or absence does not show that nobody waits there. Read the desk separately.'},mail_arrival:mailArrivalSchema,held_mail:heldMailSchema,owner_answers:ownerAnswersSchema,older_waiting:olderWaitingSchema,followed_mailboxes:followedMailboxesSchema,outside_desk:outsideDeskSchema},'integrations.read':{outside_desk:outsideDeskSchema},'context.read':{requester:record,requester_email:{...record,description:'The requester’s address, whether it is verified and by what.'}}}
const tagNames={type:'array',items:{type:'string',minLength:1,maxLength:80},maxItems:20,uniqueItems:true}
export const notTools=[{clauses:['NATIVE-001','IDENTITY-002'],reason:'installation' as const},{clauses:['DELEGATION-001','PUSH-001'],reason:'connector' as const}]
/** One day when `end` is omitted. The native range refusal is an answer, not a failure. */
function askedRange({start,end}:{start:string;end?:string},timezone:string){
 try{return reportRange({period:'custom',start,end:end??addDays(start,1)},timezone)}catch(error){
  if(error instanceof HTTPException||error instanceof RangeError)throw new ToolRefusal('invalid_arguments',undefined,{reason:error instanceof HTTPException?error.message+(end===start?'. Omit end for one day':''):'Use a valid YYYY-MM-DD calendar date'})
  throw error
 }
}
export function happyTools(env:Env):ToolDefinition[]{
 const read=(name:string,title:string,clauses:string[],input:JsonSchemaObject,native:(args:any,ctx:ToolContext)=>Promise<any>,hint=''):ToolDefinition=>{
  const run=async(args:any,ctx:ToolContext)=>readable(env,ctx,await native(args,ctx))
  const prepared=new WeakMap<Record<string,unknown>,{person:string;record:unknown}>()
  return withSupportReadEffects(env,{
  name:'happytohelp.'+name,title,description:title+'. '+hint+'Reads current native project authority and redacted records.',scope:'happytohelp.'+name,readOnly:true,inputSchema:input,outputSchema:{...output(readOutputs[name]),properties:{...readOutputs[name],...optionalOutputs[name]} as any},classes:['conversations.list','conversations.read','context.read','articles.list','articles.read','reports.read','saved_replies.list','saved_replies.read','settings.read','drafts.read','notes.read'].includes(name)?['standard','sensitive']:['standard'],clauses,untrusted:true,
  async classify(args,ctx){const record=await run(args,ctx);prepared.set(args,{person:ctx.person.id,record});return ['conversations.list','conversations.read','context.read','articles.list','articles.read','reports.read','saved_replies.list','saved_replies.read','settings.read','drafts.read','notes.read'].includes(name)?readClasses(record):[{class:'standard',facts:{measure:1}}]},
  async target(args,ctx){
   if(name==='context.read'){const {ticket}=await conversationRead(env,ctx,String(args.id));return {kind:'conversation',id:ticket.id}}
   const field:Record<string,string>={'conversations.read':'ticket','articles.read':'article','jobs.read':'job','operations.read':'operation'}
   if(!field[name])return null
   const value=await run(args,ctx)
   return {kind:({'conversations.read':'conversation','articles.read':'article','jobs.read':'job','operations.read':'operation'} as Record<string,string>)[name],id:value[field[name]].id}
  },
  async run(args,ctx){const saved=prepared.get(args),current=await run(args,ctx);if(!saved||saved.person!==ctx.person.id||JSON.stringify(saved.record)!==JSON.stringify(current))throw new ToolRefusal('native_evidence_changed');return {result:current}},
  },prepared)
 }
 const projectRead=async(ctx:ToolContext)=>{if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope');return actorFor(env,ctx)}
 // Classification and execution reread the evidence against one event cutoff per call.
 const reportCutoffs=new WeakMap<object,number>()
 const tools:ToolDefinition[]=[
  read('conversations.list','Find support tickets, the latest customer message awaiting a reply, or replies whose email stopped after a requester change',['CONVERSATION-001','IDENTITY-001'],
   schema(listInput,[]),(a,ctx)=>conversationList(env,ctx,a),'For follow-up, list without needs_reply. Answered only records a later public reply. Check request_resolution and the customer excerpt. An empty queue also says under mail_arrival whether customer mail reaches HappyToHelp at all. With needs_reply, owner_answers names tickets where the owner said no to your ask_owner reply, or said yes to words that were not sent or whose mail failed, went out only for some or is unconfirmed, and the customer has had no other reply. '),
  read('conversations.read','Read a support transcript, the exact waiting turn or one stopped reply',['CONVERSATION-001','IDENTITY-001'],schema(readInput,['id']),async(a,c)=>{
   const seen=async<T extends {ticket:object}>(read:T)=>{
    const full=await withWaitingDraft(env,c,a.id,await withScheduledReplies(env,c,a.id,await withOwnerAnswers(env,c,a.id,await withCustomerFacts(env,c,a.id,await withOtherDesk(env,c,a.id,await withRequesterProof(env,c,a.id,read))))))
    const url=ticketUrl(env,c.origin,(await actorFor(env,c)).projectId,a.id)
    // The Business is told by the company's own agent, not by a connected application.
    return {...full,ticket:{...full.ticket,url,...(c.clientId?.startsWith('edition:')?{}:{if_it_cannot_wait:cannotWait('HappyToHelp',a.id,'the ticket with id '+a.id)})}}
   }
   if(a.stopped_message_id!==undefined){
    if(a.needs_reply_message_id!==undefined||a.q!==undefined)throw invalidArgument('stopped_message_id','give it with id alone, without needs_reply_message_id or q')
     return seen(await stoppedReplyRead(env,c,a.id,a.stopped_message_id))
    }
    if(a.needs_reply_message_id!==undefined)return seen(await waitingTurnRead(env,c,a.id,a.needs_reply_message_id,a.q))
    if(a.q!==undefined)throw invalidArgument('q','only together with needs_reply_message_id. To find tickets by subject, use happytohelp.conversations.list with q')
    return seen(await conversationRead(env,c,a.id,{history:a.include_history===true}))
  },'On a full transcript, compare ticket.request_resolution.customer_message_id and earlier requests with the replies. Pass include_history for the ticket\'s change history. A reply marked with ask_owner shows here under ticket.asked_owner, with the owner\'s answer, what became of the mail for the requester and for everybody else, and what to do next. A reply scheduled with send_at shows under ticket.scheduled_replies, and so does what became of it. ticket.draft_waiting says that an unsent draft is saved, which your reply would delete. '),
  read('saved_replies.list','Find native saved replies',['MACRO-001','IDENTITY-001'],schema({q:{type:'string',maxLength:500},page:{type:'integer',minimum:1,maximum:1000000},limit:{type:'integer',minimum:1,maximum:100}},[]),(a,c)=>savedReplies(env,c,a)),
  read('saved_replies.read','Read a native saved reply',['MACRO-001','IDENTITY-001'],schema({id:string}),(a,c)=>savedReply(env,c,a.id)),
  read('notices.read','Inspect request_received and ticket_solved effective scopes, published workflow actions, survey eligibility, independent hold revisions, routing, claims, the AI reply mode, which no hold covers, and every message HappyToHelp can send a customer by itself, on or off, with what stops it',noticeClauses,schema(),(_,ctx)=>readNotices(env,ctx)),
  ...(['automatic','workflow','survey'] as const).flatMap(family=>[noticeWrite(env,'hold',family),noticeWrite(env,'restore',family)]),
  read('settings.read','Read nonsecret native workspace Settings',['IDENTITY-001'],schema({project_id:{...string,description:'Optional. The linked workspace, as project_id on a ticket from happytohelp.conversations.read. Any other is not_found.'}},[]),(a,c)=>projectSettings(env,c,a.project_id)),
  read('drafts.read','Read your native reply draft',['CONVERSATION-001','IDENTITY-001'],schema({id:conversationId}),(a,c)=>ownDraft(env,c,a.id)),
  read('notes.read','Read the team\'s private notes on a ticket',['CONVERSATION-001','IDENTITY-001'],schema({id:conversationId}),async(a,c)=>{
   const actor=await actorFor(env,c,'conversations.notes')
   await projectRead(c)
   await conversationRead(env,c,a.id,{history:false})
   return redacted(await privateNotes(env,actor.projectId,a.id,100))
  },'Newest first. Written for teammates only: never quote or paraphrase one to a customer. '),
  read('context.read','Read permitted customer context',['CONTEXT-001','IDENTITY-001'],schema({id:conversationId}),async(a,c)=>({context:await contextRead(env,c,a.id),...await requesterProof(env,c,a.id)})),
  read('articles.list','Find permitted knowledge articles by title',['KNOWLEDGE-001','ACCESS-001'],schema(articleListInput,[]),(a,ctx)=>articleList(env,ctx,a)),
  read('articles.read','Read selected knowledge',['KNOWLEDGE-001','ACCESS-001'],schema({id:string,cursor:pageCursor},['id']),
   async(a,c)=>({article:await articleRead(env,c,a.id,(actor,article)=>publicationInfo(env,actor,c,article,a.cursor))}),
   'With the publication grant, check your publication_requests against this draft. Pass article.next_cursor for more. A publication_operation identifies your unchanged publication. Takedown still requires current authority. '),
  read('jobs.read','Read connector work without asserting recovery',['DELEGATION-001','PUSH-001'],schema({id:string}),async(a,c)=>({job:await jobRead(env,c,a.id)})),
  read('operations.read','Read attributed native work',['AGENT-002'],schema({id:{...string,description:'The operation value a change returned, such as a reply. Not a ticket, message or approval id.'}}),async(a,c)=>({operation:await operationRead(env,c,a.id)})),
  read('reports.read','Read native workspace report',['REPORTS-001'],schema({start:{type:'string',pattern:'^\\d{4}-\\d{2}-\\d{2}$',description:'First day, included.'},end:{type:'string',pattern:'^\\d{4}-\\d{2}-\\d{2}$',description:'First day left out, at most 366 days after start. Omit it for the one day in start.'}},['start']),async(a,ctx)=>{
   await projectRead(ctx);const actor=await actorFor(env,ctx,'reports.view'),settings=await env.DB.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(actor.projectId).first<{settings_json:string}>(),timezone=JSON.parse(settings?.settings_json??'{}').timezone??'UTC'
   const cutoff=reportCutoffs.get(a)??ctx.now()
   reportCutoffs.set(a,cutoff)
   return redacted({report:await readConversationReport(env,actor.projectId,askedRange(a,timezone),actor.id,cutoff)})
  },'Dates are calendar days in the workspace timezone. end is the first day left out: start 2026-03-08 with end 2026-03-09 is one day. Omit end for the one day in start. '),
  read('people.read','Read customer identities',['IDENTITY-001','ACCESS-001'],schema({cursor:pageCursor,email:{type:'string',minLength:3,maxLength:320,description:'Only who has exactly this email address, ignoring case, as their own or as the address replies go to. An empty answer means nobody here has it.'}},[]),async(a,ctx)=>{
   const after=await afterId('people',a.cursor),actor=await projectRead(ctx)
   const rows=await env.DB.prepare(`SELECT id,name,email,${doNotWriteMarkSql('contacts')} do_not_write FROM contacts WHERE project_id=? AND id>? AND ${contactWritable}${a.email===undefined?'':" AND lower(trim(?)) IN (lower(email),lower(json_extract(metadata_json,'$.provided_email')))"} ORDER BY id LIMIT ?`)
    .bind(actor.projectId,after,...(a.email===undefined?[]:[a.email]),pageSize+1).all<{id:string;do_not_write:string|null}>()
   const {page,next_cursor}=await idPage('people',rows.results)
   return {people:page.map(person=>({...person,do_not_write:doNotWriteView(JSON.parse(person.do_not_write??'null'))})),next_cursor}
  }),
  read('teammates.list','List the teammates a ticket can be assigned to',['IDENTITY-001','ACCESS-001'],schema({id:{...string,description:'A ticket. Only teammates it can be assigned to now, given its group and their access.'},cursor:pageCursor},[]),(a,c)=>teammates(env,c,a),'Gives each id and name. Pass the id as user_id to happytohelp.conversations.assign. '),
  read('workflows.read','Read current routing rules',['AUTOMATION-001','AUTOMATION-002'],schema(),async(_,ctx)=>{const actor=await projectRead(ctx);return redacted({workflows:(await env.DB.prepare('SELECT id,name,state,updated_at FROM workflow_rules WHERE project_id=? ORDER BY id').bind(actor.projectId).all()).results})}),
  read('ai.read','Read configured support assistants',['AI-001','AGENT-002'],schema(),async(_,ctx)=>{const actor=await projectRead(ctx);return {assistants:(await env.DB.prepare('SELECT id,name,model,is_enabled FROM ai_profiles WHERE project_id=? ORDER BY id').bind(actor.projectId).all()).results}}),
  read('integrations.read','Read the address customers write to, mail readiness, public help links and whether ticket and reply counts reach the Business, without credentials',['CONNECTIONS-001','INTEGRATION-001'],schema(),async(_,ctx)=>{const {actor,access}=await accessFor(env,ctx);return {...await outsideDeskPointer(env,ctx,access,actor.projectId),...await customerChannels(env,ctx),replies:{...await replyPermission(env,ctx),files:await filesFollowMail(env)?'policy':'ask_owner',mentions_of_money:await mentionWords(env,ctx),kinds:await kindsHere(env),addresses:await addressesHere(env)},business_reporting:await turnReporting(env)}},'Read it first: mail_arrival says whether customer mail reaches HappyToHelp and the next step, and replies says whether a reply needs a yes and what one yes covers. '),
 ]
 /** The statuses a ticket can be given, by id. Their names are the workspace's own settings. */
 const unknownStatus=async(projectId:string)=>{
  const {results}=await env.DB.prepare('SELECT id,name FROM ticket_statuses WHERE project_id=? AND active=1 ORDER BY id LIMIT 20').bind(projectId).all<{id:string;name:string}>()
  return new ToolRefusal('invalid_arguments',undefined,argumentFields({argument:'status_id',accepted:'the id of one of this workspace\'s statuses: '+results.map(({id,name})=>`${id} (${name})`).join(', '),example:results[0]?.id}))
 }
 const mutation=(name:string,title:string,clauses:string[],input:JsonSchemaObject,permission:'conversations.manage'|'conversations.notes'|'conversations.reply',effect:(args:any,ctx:ToolContext,actor:any,authority:any)=>Promise<any>,hint='',scope='happytohelp.'+name):ToolDefinition=>{
  const run=async(args:Record<string,unknown>,ctx:ToolContext,bind?:(authority:Awaited<ReturnType<typeof agentAuthority>>)=>void)=>{
   if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
   const actor=await actorFor(env,ctx,permission),authority=await agentAuthority(env,actor,ctx,'happytohelp.'+name,permission)
   if(notice&&!bind)Object.assign(authority,{[changeNoticeProofs]:notice.proofs(args)})
   bind?.(authority)
   let result:any
   try{result=await effect(args,ctx,actor,authority)}catch(error){
    // Ids, not the customer's own words: the agent reads the messages themselves.
    if(error instanceof UnansweredQuestionsError)throw new ToolRefusal('invalid_arguments',undefined,{reason:`These customer messages may not have a reply of their own: ${error.questions.slice(0,10).map(question=>question.id??'one on a merged ticket you may not open').join(', ')}. Read them on the ticket and answer what still waits. When each is answered, or needs no answer, call again with leave_unanswered true.`})
    if(error instanceof HTTPException){
     const codes:Record<number,string>={400:'invalid_arguments',403:'permission_denied',404:'not_found',409:'revision_conflict'}
     // The ticket's own revision can be right and the slot still taken: an earlier draft stays after a colleague sends it.
     const reason=error.status===409&&name==='conversations.draft'?'Nothing was saved: the ticket changed, or a newer draft is there, and a save replaces the whole draft. Keep your proposed text. Read the ticket and happytohelp.drafts.read again. Put your change into the latest draft text and keep every other correction in it. Save the combined text with that draft\'s usage_id as draft_id and the ticket\'s current revision and last_message_id. If the edits contradict each other, do not choose: leave a private note and ask the author.':error.status===400?error.message:''
     if(codes[error.status])throw new ToolRefusal(codes[error.status],undefined,reason?{reason}:undefined)
    }
    throw error
   }
   const target=String(args.id),operation=authority[nativeAgentAuthority].operationId
   const uri=`happytohelp://projects/${actor.projectId}/conversations/${target}`
   ctx.emit('conversation.changed',uri,{operation})
   return {result:{...result,operation},resources:[{uri,name:'Support ticket'},{uri:`happytohelp://projects/${actor.projectId}/operations/${operation}`,name:'Native operation'}]}
  }
  // A ticket change that makes a workflow mail the customer waits for the owner's first yes to workflow notices.
  const notice=['conversations.update','conversations.status','conversations.assign'].includes(name)?workflowNoticeKind(env,'conversations.manage'):undefined
  return withConversationEffects(env,{
  ...(notice?{standing:notice}:{}),
  name:'happytohelp.'+name,title,description:title+' through the native transaction; current role and source revision remain authoritative.'+hint,scope,readOnly:false,inputSchema:input,outputSchema:output({[name==='conversations.note'?'note':name==='conversations.draft'?'draft':'ticket']:record,operation:string}),classes:['standard'],clauses,
  async classify(args,ctx){await actorFor(env,ctx,permission);await conversationRead(env,ctx,String(args.id));return [{class:'standard',facts:{measure:1}}]},
  async target(args,ctx){await actorFor(env,ctx,permission);const {ticket}=await conversationRead(env,ctx,String(args.id));return {kind:'conversation',id:ticket.id}},
  revision:async(args,ctx)=>{const {ticket}=await conversationRead(env,ctx,String(args.id));return ticket.ticket_version},
  async summary(args,ctx){
   const {ticket}=await conversationRead(env,ctx,String(args.id)),items=[title]
   if(name==='conversations.draft'){items.push(String(args.content))}
   else if(name==='conversations.note'){
    items.push(String(args.content))
    if(Array.isArray(args.media_ids))for(const id of args.media_ids){
     const media=await env.DB.prepare('SELECT filename FROM media WHERE id=? AND conversation_id=? AND project_id=? AND uploaded_by=? AND message_id IS NULL').bind(id,ticket.id,ticket.project_id,ctx.person.id).first<{filename:string}>()
     if(!media)throw new ToolRefusal('not_found')
     items.push('Attachment: '+media.filename)
    }
   }else if(name==='conversations.status'){
    const status=await env.DB.prepare('SELECT name,category FROM ticket_statuses WHERE project_id=? AND id=? AND active=1').bind(ticket.project_id,args.status_id).first<{name:string;category:string}>()
    if(!status)throw await unknownStatus(ticket.project_id)
    items.push('Set status to '+status.name+(status.category==='closed'?' (closed tickets are final and cannot be changed again)':''))
    const questions=args.leave_unanswered===true&&solving(ticket.status_category,status.category)?await unansweredQuestions(env,ticket.project_id,ticket.id,{viewer:ctx.person.id}):[]
    if(questions.length)items.push(unansweredItem(questions))
   }else if(name==='conversations.spam'){
    items.push('Block the sender: their later mail is held for review and they get no notices, on every ticket','Set the ticket to Solved')
   }else if(name==='conversations.assign'){
    const assignee=args.user_id===null?null:await env.DB.prepare('SELECT u.name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.project_id=? AND m.user_id=?').bind(ticket.project_id,args.user_id).first<{name:string}>()
    if(args.user_id!==null&&!assignee)throw new ToolRefusal('not_found')
    items.push(assignee?'Assign to '+assignee.name:'Remove the current assignment')
   }else if(name==='conversations.unschedule'){
    items.push('Take back the scheduled reply '+String(args.scheduled_id)+'. It is not sent.')
   }else if(name==='conversations.no_reply_needed'){
    items.push(args.no_reply_needed?'Nobody waits on message '+String(args.message_id):'Message '+String(args.message_id)+' waits for a reply again')
   }else if(name==='conversations.link'){
    if(args.problem_id===null)items.push('Remove this ticket from its problem')
    else if(args.problem_id===ticket.id)items.push('Track a problem on this ticket')
    else{const {ticket:problem}=await conversationRead(env,ctx,String(args.problem_id));items.push('Link to the problem '+(problem.subject||problem.id))}
   }else{
    if(args.subject!==undefined)items.push('Subject: '+String(args.subject))
    if(args.priority!==undefined)items.push('Priority: '+String(args.priority))
    if(Array.isArray(args.add_tags))items.push(...args.add_tags.map(name=>'Add tag: '+name))
    if(Array.isArray(args.remove_tags))items.push(...args.remove_tags.map(name=>'Remove tag: '+name))
   }
   const preview=await notice?.preview(args,ctx)
   return {target:{id:ticket.id,name:ticket.subject||'Support ticket'},...preview,items:[...items,...preview?.items??[]]}
  },
  run,
 },run)
 }
 tools.push(
  mutation('conversations.draft','Save an internal reply draft',['CONVERSATION-001','IDENTITY-001'],schema({id:conversationId,content:text,draft_id:{type:['string','null'],maxLength:200},revision:{type:'integer',minimum:0},last_message_id:{type:['string','null'],maxLength:200}}),'conversations.reply',async(a,ctx,actor,authority)=>{await staffProject(env,ctx);return {draft:await besideMailbox(env,actor.projectId,a.id,()=>saveReplyDraft(env,actor,a.id,{content:a.content,draft_id:a.draft_id,revision:a.revision,last_message_id:a.last_message_id},authority))}}),
  mutation('conversations.update','Update a support ticket',['CONVERSATION-001','QUEUE-001'],schema({id:conversationId,version:{type:'integer',minimum:0},subject:{type:'string',maxLength:500},priority:{enum:['low','normal','high','urgent']},
   add_tags:{...tagNames,description:'Tag names, such as the topic of the ticket. An existing name matches without regard to case; a new one is created. reports.read counts tickets by tag.'},remove_tags:{...tagNames,description:'Names of existing workspace tags.'}},['id','version']),'conversations.manage',async(a,_ctx,actor,authority)=>{
   const native={...authority,source:'api'},tags_add:string[]=[],tags_remove:string[]=[]
   for(const name of a.remove_tags??[]){const tag=await findTag(env,actor.projectId,name);if(!tag)throw invalidArgument('remove_tags','names of tags this workspace has, as tag_names shows them in happytohelp.conversations.read. One of these is not a tag here',['shipping']);tags_remove.push(tag.id)}
   for(const name of a.add_tags??[])tags_add.push((await ticketTag(env,actor,a.id,name,native,a.version)).id)
   return {ticket:await mutateTicket(env,actor,a.id,{expected_ticket_version:a.version,...(a.subject===undefined?{}:{subject:a.subject}),...(a.priority===undefined?{}:{priority:a.priority}),...(a.add_tags||a.remove_tags?{tags_add,tags_remove}:{})},native)}
  }),
  mutation('conversations.status','Set a support ticket status, including closing it',['CONVERSATION-001','QUEUE-001'],schema({id:conversationId,version:{type:'integer',minimum:0},status_id:{type:'string',minLength:1,maxLength:200},leave_unanswered:{type:'boolean',description:'true solves although customer messages on this ticket may have no reply of their own. Only after a refusal named them and you read them.'}},['id','version','status_id']),'conversations.manage',async(a,_ctx,actor,authority)=>({ticket:await mutateTicket(env,actor,a.id,{expected_ticket_version:a.version,status_id:a.status_id,...(a.leave_unanswered===undefined?{}:{leave_unanswered:a.leave_unanswered})},{...authority,source:'api'})}),' Solving can email the customer. A ticket can hold several questions: solving is refused once with the messages that may still wait. For spam use happytohelp.conversations.spam.'),
  // The app has no spam status: a teammate blocks the contact, which stops every notice to them, then solves the ticket.
  mutation('conversations.spam','Close a ticket as spam and block its sender',['CONVERSATION-001','QUEUE-001'],schema({id:conversationId,version:{type:'integer',minimum:0}}),'conversations.manage',async(a,_ctx,actor,authority)=>({ticket:await mutateTicket(env,actor,a.id,{expected_ticket_version:a.version,status_id:await spamStatus(env,actor.projectId)},{...authority,source:'api',[blockRequester]:true})}),' Sends the sender nothing. Their later mail is held for review. A teammate undoes it with Unblock on the contact and by reopening the ticket.'),
  mutation('conversations.assign','Assign a support ticket',['CONVERSATION-001','QUEUE-001'],schema({id:conversationId,version:{type:'integer',minimum:0},user_id:{type:['string','null']}},['id','version','user_id']),'conversations.manage',async(a,_ctx,actor,authority)=>({ticket:await mutateTicket(env,actor,a.id,{expected_ticket_version:a.version,agent_id:a.user_id},{...authority,source:'api'})}),' Find user_id with happytohelp.teammates.list.'),
  mutation('conversations.link','Group tickets about one problem',['CONVERSATION-003'],schema({id:conversationId,version:{type:'integer',minimum:0},problem_id:{type:['string','null'],minLength:1,maxLength:200,description:'The ticket own id to start tracking a problem on it, the tracking ticket id to link this ticket to that problem, or null to undo either. A linked ticket must be unlinked before it moves. Internal: customers are not told and no status changes. List the group with problem_id on happytohelp.conversations.list.'}}),'conversations.manage',async(a,ctx,actor,authority)=>setTicketProblem(env,ctx,actor,a,{...authority,source:'api'})),
  mutation('conversations.no_reply_needed','Mark a customer email as automatic, so nobody waits on it, or take that back',['CONVERSATION-001','QUEUE-001'],schema({id:conversationId,message_id:{...string,description:'A customer email on this ticket, such as an absence notice that carried no mark.'},no_reply_needed:{type:'boolean',description:'false takes back an agent\'s mark. A mark the mail itself carried stays.'}}),'conversations.manage',async(a,_ctx,actor,authority)=>{
   const refused=await setNoReplyNeeded(env,actor,{id:a.id,messageId:a.message_id,noReplyNeeded:a.no_reply_needed},authority)
   if(refused)throw new ToolRefusal(refused)
   return {ticket:{id:a.id,message_id:a.message_id,no_reply_needed:a.no_reply_needed}}
  },' The message stays on the ticket and the customer is not told. The status stays as it is: solve the ticket with happytohelp.conversations.status.'),
  mutation('conversations.unschedule','Take back a reply you scheduled',['CONVERSATION-001'],schema({id:conversationId,scheduled_id:{...string,description:'id of your waiting reply, from ticket.scheduled_replies in happytohelp.conversations.read or from the scheduled result.'}}),'conversations.reply',(a,ctx,actor,authority)=>unschedule(env,ctx,actor,a,authority),' Only a reply you scheduled with send_at that still waits. Nothing is sent and the customer is not told.','happytohelp.conversations.reply'),
  mutation('conversations.note','Add a private internal note',['CONVERSATION-001'],schema({id:conversationId,content:text,media_ids:{type:'array',items:string,maxItems:20},replaces:{...string,description:'When this note takes the place of one you left on this ticket, such as a draft that is out of date: its id, from happytohelp.notes.read. The team then sees the old one folded away as replaced.'}},['id','content']),'conversations.notes',async(a,_ctx,actor,authority)=>({note:await besideMailbox(env,actor.projectId,a.id,()=>createNote(env,actor,a.id,{content:a.content,media_ids:a.media_ids,...(a.replaces===undefined?{}:{replaces:a.replaces})},{...authority,source:'api'}))})),
 )
 return [...tools,prepareDraftTool(env),...specialistTools(env),...externalTools(env),...publicationControls(env),withdrawTool(env),filesTool(env),doNotWriteTool(env),...optOutTools(env),...factTools(env),...starterHelpTools(env),...settingsUpdateTools(env),...switchOnTools(env),...aiReplyTools(env),...awayMessageTools(env),automaticMessagesOff(env),...heldMailTools(env),...outsideTools(env),...takeOutTools(env),...importTools(env),...legacyImportTools(env),...catchupTools(env),...outsideDeskTools(env)].map(toolWithTimes).sort((a,b)=>a.name.localeCompare(b.name))
}
