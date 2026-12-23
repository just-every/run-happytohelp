import {publishMessageMail} from '../integrations/notification-publication'
import {customerTurn,recordCustomerTurn,type Intake} from './customer-turn'
import {customerMailboxHistorySql} from '../move-in/mailbox-privacy'
import {knowledgeWords} from '../knowledge/words'
import {referenceAdmissionPolicy} from '../knowledge/reference-policy'
import {referenceIds,tokenPattern} from '../knowledge/reference-store'
import {literal,readerSet} from '../knowledge/door'
import {canonicaliseKnowledge,ticketCustody} from '../knowledge/canonicaliser'
import {createBlocks,referencesAdmittedSql,referenceVisibility} from '../knowledge/reference-store'
import {articleSourceIdentities} from '../knowledge/source-identity'
import {currentTicketReaders,combineReaders} from '../knowledge/readers'
import {ticketScopeSql,requireTicketScope} from '../access/ticket-scope'
import {companyPortalReply,portalTicketScope} from '../portal/company-visibility'
import {workflowNow,workflowEnvironment} from '../workflows/clock'
import {followupId,staffFollowupId,createFollowupStatement,carryFollowupStatements} from '../workflows/followups'
import {scheduledAdmission,type ScheduledAdmission} from '../workflows/schedule-authority'
import {assignmentHistoryStatement} from '../outcomes/assignment-history.ts'
import {inboundAuthority,mailboxOwnerSql,type InboundAuthority} from '../integrations/inbound-authority.ts'
import {contactAvailableSql} from './contact-privacy.ts'
import {joinedMatterSql,unansweredQuestions,type UnansweredQuestion} from './unanswered'
import {tokenGuard,type TokenAuthority} from '../../platform/integration-authority.ts'
import {authoringSource,authorshipStatement,type Authoring,type Authorship} from '../outcomes/provenance.ts'
import {trackingStatement} from '../outcomes/tracking.ts'
import {requiredToSolve,solving} from '../tickets/fields.ts'
import {memberAccess} from '../access/gate.ts'
import {resolvePublicCitations,readKnowledgeSource,knowledgeRetrievalAdmissionGuard,activeSourceProjectSql,type PublicReference} from '../knowledge/public-sources.ts'
import type { Actor,Env } from '../../platform/env'
import {preservesMacroAssignment} from '../macros/assignment'
import {assertPublicReplyPlaceholders} from '../macros/placeholders'
import {writableConversationSql} from '../conversation-actions/merge-read'
import {customerAiSql} from '../ai-support/reply-mode'
/** Local ids the server mints: `email:` identifies an inbound email claim, `erased:`
 * replaces a client-supplied id when its contact is erased (contact-erasure/statements.ts)
 * `away:` identifies an away reply and `agent-door:` identifies a Business operation.
 * Browser clients may use none of these prefixes. */
export const reservedLocalId=(localId:unknown)=>typeof localId==='string'&&/^(?:email|erased|away|schedule|problem|agent-door):/.test(localId)
/** An internal authority may add a transaction predicate; JSON callers cannot mint this symbol. */
export const messageAuthority=Symbol('messageAuthority')
/** Operator ticket reservation has already chosen its assignment, including unassigned. */
export const preserveAssignment=Symbol('preserveAssignment')
export const messageCommit=Symbol('messageCommit')
/** Internal atomic receipt updates; never populated from request JSON. */
export const messageCommitStatements=Symbol('messageCommitStatements')
export const messageOutbox=Symbol('messageOutbox')
export const messageAuthorship=Symbol('messageAuthorship')
/** Lets a teammate's reply to a closed ticket open its one follow-up. JSON callers keep the closed refusal. */
export const staffFollowup=Symbol('staffFollowup')
/** An answer the team already gave in its own mailbox (integrations/office-answers.ts). It is recorded, not asked for:
 * its writer may be nobody the mail names, and it neither reopens nor hands over a ticket. A late one answers what came
 * before a later question, so what its writer has begun to answer to that question stays. */
export const officeAnswer=Symbol('officeAnswer')
export const sharedChannelParticipant=Symbol('sharedChannelParticipant')
export interface MessageInput {[officeAnswer]?:'last'|'late';[customerTurn]?:Intake;[messageAuthorship]?:Authorship;[preserveAssignment]?:true;[staffFollowup]?:true;[sharedChannelParticipant]?:true;[messageCommitStatements]?:(messageId:string)=>D1PreparedStatement[];[messageCommit]?:(messageId:string,conversationId:string,now:number)=>D1PreparedStatement[];[companyPortalReply]?:true;[messageAuthority]?:{sql:string;args:unknown[]};requireAvailableRequester?:true;[scheduledAdmission]?:ScheduledAdmission;[inboundAuthority]?:InboundAuthority;projectId:string;conversationId:string;actor:Actor;localId:string;content:string;expectedRevision:number;expectedLastMessageId?:string|null;mediaIds?:string[];resolve?:boolean;generationId?:string;citations?:PublicReference[];authoring?:Authoring;sessionHash?:string;tokenAuthority?:TokenAuthority}
export interface MessageResult {accepted:boolean;duplicate?:boolean;message?:any;reason?:string;content?:string;blockedReferences?:unknown[];followupConversationId?:string;/** The reply was to solve the ticket, but these questions keep it open. */unanswered?:UnansweredQuestion[];[messageOutbox]?:number}
export const atomicMessage=Symbol('atomicMessage')
export interface AtomicMessageInput {
 [atomicMessage]:true;projectId:string;conversationId:string;operatorId:string;newRequesterId?:string;
 messages:{content:string;authorContactId?:string}[];
 commit:(contents:string[])=>D1PreparedStatement[]
}
export async function admitMessage(env:Env,input:AtomicMessageInput):Promise<MessageResult&{results?:D1Result[]}>;
export async function admitMessage(env:Env,input:MessageInput):Promise<MessageResult>;
export async function admitMessage(env:Env,input:MessageInput|AtomicMessageInput):Promise<MessageResult&{results?:D1Result[]}>{
 if(atomicMessage in input){
  const contents=await Promise.all(input.messages.map(message=>canonicaliseKnowledge(env,input.projectId,message.content,message.authorContactId,false,ticketCustody(input.conversationId)))),readers=input.newRequesterId?combineReaders(currentTicketReaders(input.projectId,input.conversationId,{}),readerSet([{kind:'contact',id:input.newRequesterId}])):currentTicketReaders(input.projectId,input.conversationId,{}),knowledge=referenceAdmissionPolicy(referenceIds(contents.join('\n')),literal(input.projectId),readers),id=crypto.randomUUID()
  const guard=env.DB.prepare(`${knowledge.prefix}INSERT INTO knowledge_write_guards(id,valid) SELECT ?,CASE WHEN ${knowledge.sql} AND ${contents.some(content=>knowledgeWords(content.replace(tokenPattern,'')).length>=12)?'NOT EXISTS(SELECT 1 FROM knowledge_index_dirty)':'1=1'} THEN 1 ELSE 0 END`).bind(...knowledge.params,id)
  try{const result=await env.DB.batch([guard,...input.commit(contents),env.DB.prepare('DELETE FROM knowledge_write_guards WHERE id=?').bind(id)]);return {accepted:true,results:result.slice(1,-1)}}catch(error){
   if(await env.DB.prepare(`${knowledge.prefix}SELECT 1 WHERE ${knowledge.sql}`).bind(...knowledge.params).first())throw error
   return {accepted:false,reason:'knowledge_access_denied'}
  }
 }

 const {projectId,conversationId,actor,localId,expectedRevision}=input,email=input[inboundAuthority],office=!!input[officeAnswer]&&!!email
 let content=input.content
 if(actor.projectId!==projectId)throw new Error('Project access denied')
 if(actor.role!=='contact'&&!office)assertPublicReplyPlaceholders(content)
 if(!localId||localId.length>200||localId.startsWith('erased:')||typeof content!=='string'||content.length>100000||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw new Error('Invalid message command')
 if(input.citations?.length&&!input.generationId)throw new Error('Only finalized AI messages may cite knowledge')
 const refs=input.citations??[]
 if(!Array.isArray(refs)||refs.length>10||refs.some(r=>!r||typeof r.id!=='string'||typeof r.sourceVersion!=='string'))throw new Error('Invalid public citations')
 const mediaIds=[...new Set(input.mediaIds||[])];if(mediaIds.length>20||(!content.trim()&&!mediaIds.length))throw new Error('Invalid message content')
 const intentHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({content,mediaIds:[...mediaIds].sort(),resolve:!!input.resolve,expectedRevision,expectedLastMessageId:input.expectedLastMessageId,generationId:input.generationId,...(refs.length?{citations:refs.map(r=>({id:r.id,sourceVersion:r.sourceVersion}))}: {})}))))).map(x=>x.toString(16).padStart(2,'0')).join('')
 const replayGuard=input.tokenAuthority?tokenGuard(input.tokenAuthority,projectId,input.tokenAuthority.scope==='messages:append'?'messages:append':'messages:write'):null
 const sharedSender=input[sharedChannelParticipant]===true&&actor.role==='contact'&&!!input[messageAuthority]
 const companyReply=input[companyPortalReply]===true&&actor.role==='contact'&&!!input.sessionHash&&!!input[messageAuthority]
 const authority=input[messageAuthority]
 const nativeReplay=!input.tokenAuthority&&!input.generationId&&actor.role!=='contact'&&!office
 const replayPredicate=(nativeReplay?` AND EXISTS(SELECT 1 FROM conversations scope_ticket WHERE scope_ticket.id=messages.conversation_id AND scope_ticket.project_id=messages.project_id AND ${ticketScopeSql('?','scope_ticket')})`:'')+(replayGuard?`AND erased_at IS NULL AND EXISTS(${replayGuard.sql}) AND EXISTS(SELECT 1 FROM conversations c WHERE c.id=messages.conversation_id AND c.project_id=messages.project_id AND ${contactAvailableSql()})`:'')+(authority?` AND (${authority.sql})`:'')
 const replayArgs=[...(nativeReplay?[actor.id]:[]),...(replayGuard?.params||[]),...(authority?.args||[])]
 const checkMembership=!input.tokenAuthority&&!input.generationId&&actor.role!=='contact'&&!office
 const resolutionOrdinal=input.resolve&&!input.generationId?'(SELECT MAX(ordinal) FROM conversation_resolutions WHERE conversation_id=c.id)':'NULL'
 // Read membership with the ticket to leave room for the publication write
 // on every incident of a bulk reply. Keep denial/replay precedence below,
 // and keep every live-authority and frontier predicate in the write itself.
 const membership=checkMembership?'EXISTS(SELECT 1 FROM memberships WHERE project_id=c.project_id AND user_id=? AND role=?)':'1'
 const observations=await env.DB.batch<any>([
  env.DB.prepare(`SELECT c.contact_id,c.resolved_at,c.assigned_to,c.group_id,c.status_id,c.status_category,c.ticket_version,c.subject,c.channel,${checkMembership?ticketScopeSql('?'):'1'} native_scope_allowed,${membership} member_allowed,${resolutionOrdinal} ordinal,${input.resolve?joinedMatterSql('c'):'0'} joined_matter FROM conversations c WHERE c.id=? AND c.project_id=? ${actor.role==='contact'?`AND ${customerMailboxHistorySql()}`:''}`).bind(...(checkMembership?[actor.id,actor.id,actor.role]:[]),conversationId,projectId),
  env.DB.prepare(`SELECT * FROM messages WHERE conversation_id=? AND project_id=? AND local_id=? ${replayPredicate}`).bind(conversationId,projectId,localId,...replayArgs),
  ...(input.generationId?[env.DB.prepare('SELECT ai_id FROM ai_generations WHERE id=? AND project_id=? AND conversation_id=?').bind(input.generationId,projectId,conversationId)]:[])
 ])
 const scope=observations[0].results[0]
 if(!scope||(!input.generationId&&actor.role==='contact'&&!email&&!companyReply&&!sharedSender&&scope.contact_id!==(actor.contactId||actor.id)))return {accepted:false,reason:'conversation_access_denied'}
 if(checkMembership&&!scope.native_scope_allowed){
  // A scheduled attempt needs a definite refusal so it can settle as cancelled.
  // Keep HTTP concealment for native callers and the live scope predicate at commit.
  if(input[scheduledAdmission])return {accepted:false,reason:'conversation_access_denied'}
  await requireTicketScope(env,actor.id,projectId,conversationId,email?'email':'dashboard')
 }
 if(checkMembership&&!scope.member_allowed)return {accepted:false,reason:'conversation_access_denied'}
 const generation=input.generationId?observations[2].results[0]:null
 if(input.generationId&&!generation)return {accepted:false,reason:'generation_not_found'}
 const writerId=generation?.ai_id||actor.id,existing=observations[1].results[0]
 async function replayAdmitted(message:any,target=conversationId):Promise<MessageResult>{
  const readers=currentTicketReaders(projectId,target,{contacts:email?.cc,localId}),knowledge=referenceAdmissionPolicy(referenceIds(message.content),literal(projectId),readers)
  if(!await env.DB.prepare(`${knowledge.prefix}SELECT 1 WHERE ${knowledge.sql}`).bind(...knowledge.params).first())return {accepted:false,reason:'knowledge_access_denied',content:message.content,blockedReferences:(await referenceVisibility(env,projectId,message.content,actor.id,readers)).filter(ref=>ref.recipients.some(recipient=>!recipient.visible))}
  return {accepted:true,duplicate:true,message,...(target!==conversationId?{followupConversationId:target}:{})}
 }

 if(existing){if(existing.actor_id!==writerId||existing.intent_hash!==intentHash) return {accepted:false,reason:'local_id_conflict'};return replayAdmitted(existing)}
 // A machine's answer is kept on its ticket as it is: it reopens nothing, assigns nobody and starts no follow-up.
 const machine=email?.automatic===true
 const staffOpens=input[staffFollowup]===true&&actor.role!=='contact',followup=scope.status_category==='closed'&&(actor.role==='contact'||staffOpens)&&!input.generationId&&!machine
 if(scope.status_category==='closed'&&!followup&&!machine)return {accepted:false,reason:'ticket_closed_followup_required'}
 const targetId=followup?await (staffOpens?staffFollowupId(projectId,conversationId):followupId(projectId,conversationId,actor.id,localId)):conversationId
 // A teammate's replay needs the same live authority as any staff replay; a customer's was admitted above.
 const replayInFollowup=staffOpens?replayPredicate:'',replayInFollowupArgs=staffOpens?replayArgs:[]
 if(followup){const replay=await env.DB.prepare(`SELECT * FROM messages WHERE project_id=? AND conversation_id=? AND local_id=? ${replayInFollowup}`).bind(projectId,targetId,localId,...replayInFollowupArgs).first<any>();if(replay){if(replay.actor_id!==writerId||replay.intent_hash!==intentHash)return {accepted:false,reason:'local_id_conflict'};return replayAdmitted(replay,targetId)}}
 const autoAssign=input[preserveAssignment]!==true&&actor.role!=='contact'&&!machine&&!input.generationId&&!input.tokenAuthority&&!await preservesMacroAssignment(env,projectId,conversationId,scope.assigned_to)&&(!scope.group_id||!!await env.DB.prepare('SELECT 1 FROM ticket_group_members WHERE project_id=? AND group_id=? AND user_id=?').bind(projectId,scope.group_id,actor.id).first())
 const authorship=input[messageAuthorship]??(machine?{kind:'unknown' as const,sourceKind:'automatic-email',sourceId:null,sourcePart:null}:undefined)??await authoringSource(env,actor,conversationId,input.authoring,input.generationId)
 const issued=input.generationId?(await env.DB.prepare('SELECT source_id id,source_version sourceVersion FROM ai_generation_sources WHERE generation_id=? AND project_id=?').bind(input.generationId,projectId).all<PublicReference>()).results:[]
 for(const source of issued)if(!await readKnowledgeSource(env,projectId,source,currentTicketReaders(projectId,conversationId,{contacts:email?.cc,localId})))return {accepted:false,reason:'knowledge_authority_changed'}
 const citations=refs.length?await resolvePublicCitations(env,projectId,input.generationId!,refs,currentTicketReaders(projectId,conversationId,{contacts:email?.cc,localId})):[]
 const fallback=[...new Set(citations.filter(citation=>citation.localeFallback).map(citation=>`${citation.requestedLocale} → ${citation.locale}`))]
 if(fallback.length)content+=`\n\nKnowledge language fallback: ${fallback.join(', ')}.`
 // A generation may carry its initiating contact actor; only genuine customer
 // speech receives the own-word exception, never an assistant's final answer.
 const authorContactId=!input.generationId&&actor.role==='contact'?actor.contactId||actor.id:undefined
 // Whoever writes into a ticket, copied spans stay in that ticket's custody;
 // an assistant's answer keeps its generation's custody inside the same ticket.
 content=await canonicaliseKnowledge(env,projectId,content,authorContactId,false,input.generationId??ticketCustody(targetId))
 // Keep copied-source checks alongside the generation's retrieved-source set.
 const copiedReferences=referenceIds(content)
 if(input.generationId){const sources=await env.DB.prepare('SELECT source_id FROM ai_generation_sources WHERE project_id=? AND generation_id=?').bind(projectId,input.generationId).all<{source_id:string}>();if(sources.results.length)[content]=await createBlocks(env,projectId,[{kind:'answer',text:content,sources:sources.results.map(row=>row.source_id),generationId:input.generationId}])}
 for(const citation of citations){const [token]=await createBlocks(env,projectId,[{kind:'link',text:`[${citation.title}](${citation.url})`,title:citation.title,url:citation.url,sources:[citation.id],sourceIdentities:articleSourceIdentities(projectId,[citation])}]);content+='\n\n'+token}
 const citationRefs=await createBlocks(env,projectId,citations.map(citation=>({kind:'text' as const,text:JSON.stringify(citation),title:citation.title,url:citation.url,sources:[citation.id],sourceIdentities:articleSourceIdentities(projectId,[citation])})))
 const citationJson=JSON.stringify(citationRefs.map(token=>({knowledge_citation:token})))
 const raw=email?await canonicaliseKnowledge(env,projectId,email.raw,authorContactId,false,ticketCustody(targetId)):undefined
 env=await workflowEnvironment(env)
 const messageId=crypto.randomUUID(),now=workflowNow(env);const predicates=[writableConversationSql('c'),'c.id=?','c.project_id=?'];const args:unknown[]=[conversationId,projectId]
 const frontier=['c.revision=?','c.contact_id=?','c.ticket_version=?',followup?"c.status_category='closed'":machine?'1=1':"c.status_category<>'closed'"]
 const frontierArgs:unknown[]=[expectedRevision,scope.contact_id,scope.ticket_version]
 // The customer or another call may have opened a follow-up since this one was prepared.
 if(followup&&staffOpens)frontier.push('NOT EXISTS(SELECT 1 FROM ticket_followups opened WHERE opened.project_id=c.project_id AND opened.original_id=c.id)')
 if(input.requireAvailableRequester===true)predicates.push(contactAvailableSql())
 if(autoAssign&&scope.group_id){predicates.push('EXISTS(SELECT 1 FROM ticket_group_members WHERE project_id=c.project_id AND group_id=c.group_id AND user_id=?)');args.push(actor.id)}
 if(input.resolve&&!input.generationId){frontier.push('c.resolved_at IS ?','(SELECT MAX(ordinal) FROM conversation_resolutions WHERE conversation_id=c.id) IS ?');frontierArgs.push(scope.resolved_at,scope.ordinal)}
 // Reply-and-resolve is a transition into solved: the same required-to-solve fields as every ticket door (tickets/mutate-validation.ts).
 const solves=input.resolve&&actor.role!=='contact'&&!input.generationId&&solving(scope.status_category,'solved')
 // One reply answers one matter. It is sent, but a question that waits beside it keeps the ticket open.
 const unanswered=solves&&scope.joined_matter?await unansweredQuestions(env,projectId,conversationId,{replying:true,viewer:input.tokenAuthority?null:actor.id}):[]
 const resolves=input.resolve&&!unanswered.length
 if(solves&&resolves){
  const [definitions,stored]=await env.DB.batch<any>([env.DB.prepare('SELECT * FROM ticket_fields WHERE project_id=?').bind(projectId),env.DB.prepare('SELECT field_id,value_json FROM ticket_field_values WHERE project_id=? AND conversation_id=?').bind(projectId,conversationId)])
  for(const field of requiredToSolve(definitions.results,Object.fromEntries(stored.results.map((v:any)=>[v.field_id,JSON.parse(v.value_json)])),{},input.tokenAuthority?null:await memberAccess(env.DB,projectId,actor.id))){predicates.push('EXISTS(SELECT 1 FROM ticket_field_values WHERE project_id=c.project_id AND conversation_id=c.id AND field_id=?)');args.push(field)}
 }
 if(actor.role==='contact')predicates.push(customerMailboxHistorySql())
 if(input.tokenAuthority){const guard=tokenGuard(input.tokenAuthority,projectId,input.tokenAuthority.scope==='messages:append'?'messages:append':'messages:write');predicates.push(`EXISTS(${guard.sql})`,contactAvailableSql());args.push(...guard.params)}else if(input.generationId){predicates.push(`c.assigned_to IS NULL AND ${activeSourceProjectSql('c.project_id')}`)}else if(companyReply){const visible=portalTicketScope({actor,sessionHash:input.sessionHash!});predicates.push(visible.sql);args.push(...visible.args)}else if(sharedSender){predicates.push("EXISTS(SELECT 1 FROM contacts ct JOIN conversation_participants cp ON cp.contact_id=ct.id AND cp.conversation_id=c.id WHERE ct.id=? AND ct.project_id=c.project_id AND coalesce(json_extract(ct.metadata_json,'$.is_erasing'),0)!=1 AND coalesce(json_extract(ct.metadata_json,'$.is_erased'),0)!=1 AND coalesce(json_extract(ct.metadata_json,'$.is_blocked'),0)!=1)");args.push(actor.id)}else if(actor.role==='contact'&&!email){predicates.push("c.contact_id=? AND EXISTS(SELECT 1 FROM contacts contact WHERE contact.id=c.contact_id AND COALESCE(json_extract(contact.metadata_json,'$.is_blocked'),0)!=1)");args.push(actor.contactId||actor.id)}else if(actor.role!=='contact'&&!office){predicates.push('EXISTS(SELECT 1 FROM memberships WHERE project_id=c.project_id AND user_id=? AND role=?)');args.push(actor.id,actor.role)}
 if(email){
  predicates.push(`EXISTS(SELECT 1 FROM inbound_emails receipt WHERE receipt.id=? AND receipt.project_id=c.project_id AND receipt.conversation_id=c.id AND receipt.claim_token=? AND receipt.state='processing' AND (EXISTS(SELECT 1 FROM email_settings mailbox WHERE mailbox.project_id=receipt.project_id AND mailbox.is_enabled=1 AND ? IS NULL) OR EXISTS(SELECT 1 FROM mailbox_connections mailbox JOIN mailbox_addresses address ON address.mailbox_id=mailbox.id AND address.project_id=mailbox.project_id WHERE mailbox.id=? AND mailbox.project_id=receipt.project_id AND mailbox.status='connected' AND address.address=?)))`,activeSourceProjectSql('c.project_id'),contactAvailableSql())
  args.push(email.receiptId,email.claimToken,email.mailboxId??null,email.mailboxId??null,email.mailboxAddress??null)
  if(actor.role==='contact'){
   // A grant continues its own ticket or its explicitly linked Closed follow-up; current membership is rechecked.
   predicates.push(`EXISTS(SELECT 1 FROM contacts sender WHERE sender.id=? AND sender.project_id=c.project_id AND (lower(sender.email)=? AND ${mailboxOwnerSql('sender')} OR EXISTS(SELECT 1 FROM email_reply_grants issued WHERE issued.token_hash=? AND issued.project_id=c.project_id AND (issued.conversation_id=c.id OR EXISTS(SELECT 1 FROM email_followup_links link JOIN conversations parent ON parent.id=link.parent_id AND parent.project_id=link.project_id WHERE link.project_id=c.project_id AND link.conversation_id=c.id AND parent.id=issued.conversation_id AND (parent.contact_id=sender.id OR EXISTS(SELECT 1 FROM conversation_participants current WHERE current.conversation_id=parent.id AND current.contact_id=sender.id)))) AND lower(issued.recipient)=? AND (lower(sender.email)=lower(issued.recipient) OR lower(json_extract(sender.metadata_json,'$.provided_email'))=lower(issued.recipient)))) AND coalesce(json_extract(sender.metadata_json,'$.is_blocked'),0)!=1 AND coalesce(json_extract(sender.metadata_json,'$.is_deleted'),0)!=1 AND coalesce(json_extract(sender.metadata_json,'$.is_erased'),0)!=1 AND coalesce(json_extract(sender.metadata_json,'$.is_erasing'),0)!=1 AND (c.contact_id=sender.id OR EXISTS(SELECT 1 FROM conversation_participants cp WHERE cp.conversation_id=c.id AND cp.contact_id=sender.id)))`)
   args.push(actor.id,email.sender,email.grant??null,email.sender)
  }else if(!office){
   predicates.push('EXISTS(SELECT 1 FROM memberships live JOIN users sender ON sender.id=live.user_id WHERE live.project_id=c.project_id AND live.user_id=? AND live.role=? AND lower(sender.email)=?)')
   args.push(actor.id,actor.role,email.sender)
  }
 }
 if(checkMembership){predicates.push(ticketScopeSql('?'));args.push(actor.id)}
 if(input[scheduledAdmission]){const guard=input[scheduledAdmission]!;predicates.push(guard.sql);args.push(...guard.params)}
 if(input.sessionHash){predicates.push(activeSourceProjectSql('c.project_id'));predicates.push("EXISTS(SELECT 1 FROM sessions s WHERE s.token_hash=? AND s.actor_id=? AND s.revoked_at IS NULL AND s.expires_at>? AND (s.role='contact' AND s.project_id=c.project_id AND s.contact_id="+(companyReply?'?':'c.contact_id')+" OR s.role<>'contact' AND (s.project_id IS NULL AND s.role='operator' OR s.project_id=c.project_id AND EXISTS(SELECT 1 FROM memberships live WHERE live.project_id=s.project_id AND live.user_id=s.actor_id AND live.role=s.role))))");args.push(input.sessionHash,actor.id,Date.now(),...(companyReply?[actor.contactId||actor.id]:[]))}
 if(authority){predicates.push(`(${authority.sql})`);args.push(...authority.args)}
 if(input.expectedLastMessageId!==undefined){frontier.push('c.last_message_id IS ?');frontierArgs.push(input.expectedLastMessageId)}
 if(mediaIds.length){predicates.push(`(SELECT COUNT(*) FROM media WHERE id IN (${mediaIds.map(()=>'?').join(',')}) AND project_id=c.project_id AND conversation_id=c.id AND message_id IS NULL AND NOT EXISTS(SELECT 1 FROM conversation_note_media nm WHERE nm.media_id=media.id) AND uploaded_by=?)=?`);args.push(...mediaIds,actor.id,mediaIds.length)}
 if(input.generationId){predicates.push(`EXISTS(SELECT 1 FROM ai_generations g WHERE g.id=? AND g.project_id=c.project_id AND g.conversation_id=c.id AND g.state='running' AND g.source_revision=c.revision AND (SELECT revision FROM context_subjects WHERE project_id=c.project_id AND subject_id=c.contact_id)=g.source_context_revision AND c.resolved_at IS NULL AND EXISTS(SELECT 1 FROM conversation_ai ca JOIN ai_profiles a ON a.id=ca.ai_id WHERE ca.conversation_id=c.id AND a.id=g.ai_id AND a.project_id=c.project_id AND a.is_enabled=1 AND a.model=json_extract(g.ai_profile_json,'$.model') AND a.prompt=json_extract(g.ai_profile_json,'$.prompt')) AND ${customerAiSql('c.project_id')})`);args.push(input.generationId)}
 if(input.generationId){const guard=knowledgeRetrievalAdmissionGuard(input.generationId);predicates.push(guard.sql);args.push(...guard.args)}
 if(authorship.guard){predicates.push(authorship.guard.sql);args.push(...authorship.guard.params)}
 const indexedContent=knowledgeWords(content.replace(tokenPattern,'')).length>=12
 const knowledge=referenceAdmissionPolicy([...new Set([...copiedReferences,...referenceIds(content)])],literal(projectId),currentTicketReaders(projectId,conversationId,{contacts:email?.cc,localId}))
 predicates.push(knowledge.sql,...(indexedContent?[`NOT EXISTS(SELECT 1 FROM knowledge_index_dirty)`]:[]))
 const citationColumns=',citations_json'+(email?',content_raw':''),citationValues=',?'+(email?',?':'')
 const nextCategory=machine?scope.status_category:followup||unanswered.length?'open':actor.role!=='contact'&&resolves?'solved':actor.role==='contact'?['pending','on_hold','solved'].includes(scope.status_category)?'open':scope.status_category:(office?['new']:['solved','new']).includes(scope.status_category)?'open':scope.status_category
 const nextStatusId=!followup&&nextCategory===scope.status_category?scope.status_id:nextCategory
 const conditions=[...predicates,...frontier],params=[...args,...frontierArgs]
 const outbox=env.DB.prepare('INSERT INTO conversation_outbox(project_id,conversation_id,message_id,created_at) SELECT project_id,conversation_id,id,created_at FROM messages WHERE id=? RETURNING id').bind(messageId)
 const writes=['revision=revision+1','ticket_version=ticket_version+1','last_message_id=?','updated_at=?','ticket_actor_id=?','ticket_actor_type=?','ticket_source=?']
 const changes:unknown[]=[messageId,now,writerId,actor.role==='contact'?'contact':input.tokenAuthority?'api':input.generationId?'system':'user',
  email?'email':input[scheduledAdmission]?'schedule':actor.role==='contact'?'customer_reply':input.tokenAuthority?'api':input.generationId?'system':'dashboard']
 const assignedTo=followup?null:scope.assigned_to
 const resolvedAt=machine||office?scope.resolved_at:actor.role!=='contact'&&resolves?now:null
 if(!followup&&scope.resolved_at!==resolvedAt){writes.push('resolved_at=?');changes.push(resolvedAt)}
 if(!followup&&scope.status_id!==nextStatusId){writes.push('status_id=?');changes.push(nextStatusId)}
 if(!followup&&scope.status_category!==nextCategory){writes.push('status_category=?');changes.push(nextCategory)}
 if(autoAssign&&assignedTo!==actor.id){writes.push('assigned_to=?');changes.push(actor.id)}
 if((followup||expectedRevision===0)&&(!scope.subject||followup)){
  writes.push("subject=CASE WHEN revision=0 AND subject='' THEN coalesce((SELECT substr(json_extract(evidence_json,'$.subject'),1,500) FROM inbound_emails WHERE id=? AND claim_token=? AND conversation_id=conversations.id),?) ELSE subject END")
  changes.push(email?.receiptId??null,email?.claimToken??null,content.split(/\r?\n/,1)[0].trim().slice(0,500))
 }
 if(email&&(followup||expectedRevision===0)&&(followup||scope.channel!=='email')){writes.push("channel=CASE WHEN revision=0 THEN 'email' ELSE channel END")}
 const advance=env.DB.prepare(`UPDATE conversations SET ${writes.join(',')} WHERE id=? AND EXISTS(SELECT 1 FROM messages WHERE id=?)`).bind(...changes,targetId,messageId)
 const intake=actor.role==='contact'&&!input.generationId?input[customerTurn]:undefined
 const statements=[...(followup?[createFollowupStatement(env,{id:targetId,now,actorId:actor.id,staff:staffOpens,predicates:conditions,args:params,prefix:knowledge.prefix,prefixArgs:knowledge.params,...(email?{email:{receiptId:email.receiptId,claimToken:email.claimToken}}:{})})]:[]),env.DB.prepare(`${knowledge.prefix}INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at,intent_hash${citationColumns}) SELECT ?,c.project_id,?,?,?,?,?,${followup?'1':'c.revision+1'},?,?${citationValues} FROM conversations c WHERE ${conditions.join(' AND ')} AND NOT EXISTS(SELECT 1 FROM messages WHERE conversation_id=? AND local_id=?)`).bind(...knowledge.params,messageId,targetId,localId,writerId,input.generationId?'ai':actor.role,content,now,intentHash,citationJson,...(email?[raw]:[]),...params,targetId,localId),authorshipStatement(env,messageId,authorship,now),...(input[messageCommit]?.(messageId,targetId,now)??[]),
  ...(intake?[recordCustomerTurn(env,messageId,intake,followup)]:[]),trackingStatement(env,targetId,followup,messageId),advance,outbox]
 if(followup){statements.push(...carryFollowupStatements(env,{id:targetId,originalId:conversationId,messageId,actorId:actor.id,localId,now}));if(email)statements.push(env.DB.prepare('UPDATE inbound_emails SET conversation_id=? WHERE id=? AND claim_token=? AND EXISTS(SELECT 1 FROM messages WHERE id=?)').bind(targetId,email.receiptId,email.claimToken,messageId),env.DB.prepare('INSERT OR IGNORE INTO email_followup_links(project_id,parent_id,conversation_id,created_at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM messages WHERE id=?)').bind(projectId,conversationId,targetId,now,messageId))}
 if(email?.cc.length)for(const contactId of email.cc)statements.push(env.DB.prepare(`INSERT OR IGNORE INTO conversation_participants(id,conversation_id,contact_id,created_at,joined_via) SELECT ?,m.conversation_id,ct.id,?,'cc_header' FROM messages m JOIN contacts ct ON ct.project_id=m.project_id WHERE m.id=? AND ct.id=? AND coalesce(json_extract(ct.metadata_json,'$.is_blocked'),0)!=1 AND coalesce(json_extract(ct.metadata_json,'$.is_erased'),0)!=1 AND coalesce(json_extract(ct.metadata_json,'$.is_erasing'),0)!=1`).bind(crypto.randomUUID(),now,messageId,contactId))
 // A participant writing with authenticated mail or its issued reply address proves its own address.
 if(email&&!machine&&actor.role==='contact'&&(email.authenticated||email.grant))statements.push(env.DB.prepare("UPDATE conversation_participants SET joined_via='self' WHERE conversation_id=? AND contact_id=? AND joined_via='cc_header' AND EXISTS(SELECT 1 FROM messages WHERE id=?)").bind(targetId,actor.id,messageId))
 if(autoAssign&&assignedTo!==actor.id)statements.push(assignmentHistoryStatement(env,{id:`message:${messageId}`,conversationId:targetId,actorId:actor.id,agentId:actor.id,createdAt:now,kind:'replied'},'EXISTS(SELECT 1 FROM messages WHERE id=?)',[messageId]))
 if(actor.role!=='contact'&&!input.generationId)statements.push(env.DB.prepare("UPDATE ai_generations SET state='cancelled',updated_at=? WHERE conversation_id=? AND project_id=? AND state IN ('queued','running') AND EXISTS(SELECT 1 FROM messages WHERE id=?)").bind(new Date(now).toISOString(),conversationId,projectId,messageId))
 if(mediaIds.length)statements.push(env.DB.prepare(`UPDATE media SET message_id=?,conversation_id=? WHERE id IN (${mediaIds.map(()=>'?').join(',')}) AND EXISTS(SELECT 1 FROM messages WHERE id=?)`).bind(messageId,targetId,...mediaIds,messageId))
 if(input.generationId)statements.push(env.DB.prepare("UPDATE ai_generations SET state='completed' WHERE id=? AND EXISTS(SELECT 1 FROM messages WHERE id=?)").bind(input.generationId,messageId))
 // The guarded insert owns this fresh ID. Its own writes can change the
 // conversation evidence that authorized it, so only a replay rechecks it.
 if(actor.role!=='contact'&&input[officeAnswer]!=='late')statements.push(env.DB.prepare('DELETE FROM macro_drafts WHERE project_id=? AND conversation_id=? AND actor_id=? AND EXISTS(SELECT 1 FROM messages WHERE id=?)').bind(projectId,conversationId,actor.id,messageId))
 if(input[messageCommitStatements])statements.push(...input[messageCommitStatements]!(messageId))
 statements.push(publishMessageMail(env,messageId))
 const scheduled=input[scheduledAdmission]
 if(scheduled)statements.unshift(...scheduled.cancelDrift)
 const committedIndex=statements.length
 statements.push(
  env.DB.prepare('SELECT * FROM messages WHERE id=?').bind(messageId),
  env.DB.prepare(`SELECT * FROM messages WHERE conversation_id=? AND project_id=? AND local_id=? ${replayPredicate}`).bind(followup&&staffOpens?targetId:conversationId,projectId,localId,...replayArgs)
 )
 const committed=await env.DB.batch<any>(statements),message=committed[committedIndex].results[0]
 if(!message){
  const duplicate=committed[committedIndex+1].results[0]
  if(duplicate&&duplicate.actor_id===writerId&&duplicate.intent_hash===intentHash)return replayAdmitted(duplicate,duplicate.conversation_id)
  const visible=await env.DB.prepare(`${knowledge.prefix}SELECT 1 WHERE ${knowledge.sql}`).bind(...knowledge.params).first()
  if(!visible){
   const references=await referenceVisibility(env,projectId,content,actor.id,currentTicketReaders(projectId,conversationId,{contacts:email?.cc,localId}))
   return {accepted:false,reason:'knowledge_access_denied',content,blockedReferences:references.filter(ref=>ref.recipients.some(recipient=>!recipient.visible))}
  }
  // Only diagnose a refusal. Successful writes stay inside the statement budget for bulk replies.
  const stale=await env.DB.prepare(`${knowledge.prefix}SELECT 1 FROM conversations c WHERE NOT EXISTS(SELECT 1 FROM messages WHERE id=?) AND ${predicates.join(' AND ')} AND NOT (${frontier.join(' AND ')})`).bind(...knowledge.params,messageId,...args,...frontierArgs).first()
  return {accepted:false,reason:stale?'conversation_changed':'admission_denied'}
 }
 return {accepted:true,duplicate:false,message,[messageOutbox]:Number(committed[statements.indexOf(outbox)].results[0].id),...(followup?{followupConversationId:targetId}:{}),...(unanswered.length?{unanswered}:{})}
}
