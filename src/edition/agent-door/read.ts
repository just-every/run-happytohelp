import {transcriptFilesSql} from '../../modules/conversations/public-files'
import {doNotWriteView,readDoNotWrite} from '../../modules/customers/do-not-write'
import {START_TOOL} from '../../platform/agent-message-tools'
import {startedPeople} from './start-read'
import {unknownConversation} from './conversation-id'
import {ticketHistory} from './ticket-history'
import {humanTurn,requesterSql,seesPeople} from './requester'
import {livePortalContact} from '../../modules/portal/identity'
import {realContactSql} from '../../modules/customers/no-requester'
import {sponsoredOperationSql} from '../../modules/conversations/author-read'
import {operatorTurnSql,withTurn} from '../../modules/conversations/turn-read'
import {agentMessageMailSql} from '../../modules/integrations/message-mail-status'
import {replyMailStatus} from './reply-mail-status'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {SCHEDULED_REPLY} from '../../modules/workflows/schedule-agent'
import {draftJobTool} from '../delegation/draft-job'
import {specialistWriteTool} from '../delegation/specialist-job'
import {noRequesterId} from '../../modules/customers/no-requester'
import type {Env,Actor} from '../../platform/env'
import {ToolRefusal,type Principal,type ClassAndFacts,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index.ts'
import {memberAccess,type MemberAccess} from '../../modules/access/gate'
import {readMacro} from '../../modules/macros/store'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {getTicket} from '../../modules/tickets/model'
import {getContextPacket} from '../../modules/customer-context/service'
import {redactRepositoryContent} from '../../modules/integrations/repository'
import {installerPersonGuard} from './installer-owner'
import {isInstallerGrant} from './installer'
import {linkedProject,nativeProjectPerson} from './people.ts'
import {renderKnowledgeFields} from '../../modules/knowledge/reference-store'
import {anonymousReaders,articleVisible,memberReaders} from '../../modules/knowledge/door'
import {articleCanonicalUrl,safePublicUrl} from '../../modules/knowledge/public-sources'
import {selectedTarget} from './local-credentials.ts'
import type {Permission} from '../../modules/access/catalogue'
import type {Article} from './editorial-access'
export type Who=Pick<Principal,'person'|'clientId'>&Pick<ToolContext,'ownerSponsorGuard'>&{scopes:readonly string[]}
export const actorFor=async(env:Env,who:Who,permission?:Permission):Promise<Actor>=>(await accessFor(env,who,permission)).actor
export async function accessFor(env:Env,who:Who,permission?:Permission):Promise<{actor:Actor;access:MemberAccess}>{
 const guard=isInstallerGrant(who.clientId)?installerPersonGuard(env,who.person.id):who.ownerSponsorGuard
 const native=await nativeProjectPerson(env,who.person.id,true,guard)
 if(!native)throw new ToolRefusal('sponsor_unavailable')
 const {person,projectId,role,access}=native
 if(permission&&!access.permissions.has(permission)&&!(permission==='knowledge.read'&&access.permissions.has('knowledge.edit')))throw new ToolRefusal('not_found')
 if(who.ownerSponsorGuard&&role!=='owner')throw new ToolRefusal('not_found')
 return {actor:{id:person.id,projectId,role},access}
}
/** Redact recognizable credential material even when it was pasted into customer text. */
export function redacted<T>(input:T):T{
 if(typeof input==='string')return redactRepositoryContent(input) as T
 if(Array.isArray(input))return input.map(redacted) as T
 if(input&&typeof input==='object')return Object.fromEntries(Object.entries(input).filter(([key])=>!/(?:token|secret|password|authorization|object_key|key_hash|session)/i.test(key)).map(([key,value])=>[key,redacted(value)])) as T
 return input
}
/** Text that quotes a help article is stored as a reference to it. Show the words, under the
 * sponsor's own article access, as the dashboard does; the raw reference tells an agent nothing. */
export async function readable<T>(env:Env,who:Who,record:T):Promise<T>{
 if(!JSON.stringify(record)?.includes('⟦k:'))return record
 const project=await linkedProject(env)
 if(!project)throw new ToolRefusal('not_found')
 return redacted(await renderKnowledgeFields(env,project.project_id,record,memberReaders(who.person.id)))
}
export const protectedText=(text:string)=>/\b(?!000|666|9\d{2})\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/.test(text)
export function readClasses(record:unknown):ClassAndFacts[]{
 return protectedText(JSON.stringify(record))?[{class:'standard',facts:{measure:1}},{class:'sensitive',facts:{measure:1,kind:'protected-content'}}]:[{class:'standard',facts:{measure:1}}]
}
const bareSubject=(subject:string)=>subject.replace(/^\s*(?:(?:re|aw|sv|vs|fwd?|wg|tr)\s*:\s*)+/i,'').trim()
/** The subject of mail that joined this ticket without naming it, where it is another one. Solving counts the same mail as
 * a question of its own (conversations/unanswered.ts). */
const ownSubject=(joined:string|null,ticket:string|null)=>joined&&bareSubject(joined)!==bareSubject(ticket??'')?{mail_subject:joined.trim()}:{}
/** `history:false` leaves out the change history, which is most of a quiet ticket, and gives its count. */
export async function conversationRead(env:Env,who:Who,id:string,{history=true}={}){
 const actor=await actorFor(env,who)
 await selectedTarget(env,who,'conversations',id)
 let ticket:any
 try{ticket=await getTicket(env,actor,id)}catch{throw await unknownConversation(env,who,actor,id)}
 await ticketHistory(env,ticket)
 if(!history){const {history:changes,...rest}=ticket;ticket={...rest,history_count:changes.length}}
 if(seesPeople(who))ticket.requester=JSON.parse((await env.DB.prepare(`SELECT ${requesterSql('?')} requester`).bind(ticket.id).first<{requester:string|null}>())?.requester??'null')
 ticket.do_not_write=doNotWriteView(await readDoNotWrite(env,actor.projectId,ticket.contact_id))
 const messages=await env.DB.prepare(`SELECT m.id,m.content,
  CASE WHEN m.actor_role='contact' AND ${humanTurn} THEN 1 END customer,
  CASE WHEN m.erased_at IS NULL AND instr(m.actor_id,'@')=0 AND (m.actor_role<>'contact' OR EXISTS(
   SELECT 1 FROM contacts ct WHERE ct.project_id=m.project_id AND ct.id=m.actor_id AND ${realContactSql('ct')} AND ${livePortalContact()}))
   THEN m.actor_id END actor_id,m.actor_role,m.revision,m.created_at,m.erased_at,${operatorTurnSql},
  CASE WHEN m.actor_role NOT IN ('contact','system') AND m.erased_at IS NULL THEN ${agentMessageMailSql} END recorded_mail,
  CASE WHEN m.actor_role='contact' AND m.erased_at IS NULL THEN (SELECT CASE WHEN json_valid(i.evidence_json) AND json_extract(i.evidence_json,'$.joined')=1 THEN substr(json_extract(i.evidence_json,'$.subject'),1,500) END
   FROM inbound_emails i WHERE i.project_id=m.project_id AND i.message_id=m.id LIMIT 1) END own_subject,
  op.agent_name,op.sponsor_name,op.approvers_json FROM messages m
  JOIN conversations c ON c.project_id=m.project_id AND c.id=m.conversation_id
  LEFT JOIN message_authorship a ON a.message_id=m.id AND a.project_id=m.project_id AND a.source_kind='business-agent'
  LEFT JOIN h2h_agent_operations op ON ${sponsoredOperationSql} AND m.erased_at IS NULL
  WHERE m.project_id=? AND m.conversation_id=? ORDER BY m.revision DESC LIMIT 1000`).bind(actor.projectId,id).all<{
   id:string;customer:number|null;actor_role:string;turn_json:string|null;author_json:string|null;recorded_mail:string|null;own_subject:string|null;erased_at:number|null;agent_name:string|null;sponsor_name:string|null;approvers_json:string|null
  }>()
 // Select before reversing or testing erasure, so a removed turn never points back to an older request.
 const latest=messages.results.find(m=>m.customer)
 ticket.request_resolution={state:'unverified',customer_message_id:latest?.erased_at===null?latest.id:null}
 const media=await env.DB.prepare(`${transcriptFilesSql} AND f.project_id=? AND f.conversation_id=?`).bind(actor.projectId,id).all()
 const operations=await env.DB.prepare('SELECT tool,agent_name,sponsor_name,approvers_json,at FROM h2h_agent_operations WHERE project_id=? AND target_id=? AND target_type<>? ORDER BY at LIMIT 200').bind(actor.projectId,id,SCHEDULED_REPLY).all()
 const jobs=await env.DB.prepare('SELECT id,mode,status FROM local_jobs WHERE project_id=? AND conversation_id=? ORDER BY created_at DESC LIMIT 100').bind(actor.projectId,id).all()
 return redacted({ticket,jobs:jobs.results,messages:messages.results.reverse().map(({customer,recorded_mail,own_subject,agent_name,sponsor_name,approvers_json,...message})=>({
  ...withTurn(message),...ownSubject(own_subject,ticket.subject),
  // Missing staff evidence can be a removed membership or a source placeholder.
  ...(!message.author_json&&message.actor_role!=='contact'?{actor_id:null}:{}),
  ...(recorded_mail||agent_name&&!message.erased_at?{email_status:replyMailStatus(recorded_mail)}:{}),...(agent_name?{prepared_by:{agent:agent_name,sponsor:sponsor_name,approvers:JSON.parse(approvers_json!)}}:{}),
 })),attachments:media.results,activity:operations.results.map((row:any)=>({...row,label:`${row.agent_name} for ${row.sponsor_name}`,approvers:JSON.parse(row.approvers_json)}))})
}
export async function articleRead(env:Env,who:Who,id:string,inspect?:(actor:Actor,article:Article)=>Promise<object>){
 const actor=await actorFor(env,who,'knowledge.read')
 await selectedTarget(env,who,'articles',id)
 const access=await memberAccess(env.DB,actor.projectId,actor.id)
 if(access?.knowledgeArticleIds!==null&&!access?.knowledgeArticleIds.includes(id))throw new ToolRefusal('not_found')
 const article=await env.DB.prepare('SELECT id,title,slug,content,summary,status,source_revision,source_incarnation,publication_version,updated_at FROM knowledge_articles WHERE project_id=? AND id=?').bind(actor.projectId,id).first<Article>()
 if(!article)throw new ToolRefusal('not_found')
 // Only an article anyone can open has a link worth giving a customer.
 const open=safePublicUrl(env.APP_ORIGIN)&&await articleVisible(env,actor.projectId,id,anonymousReaders)
 const publication=inspect&&access.permissions.has('knowledge.publish')?await inspect(actor,article):{}
 return redacted({...article,...publication,public_url:open?articleCanonicalUrl(env,actor.projectId,article.slug):null})
}
export async function contextRead(env:Env,who:Who,id:string){
 const actor=await actorFor(env,who),conversation=await conversationRead(env,who,id)
 // Match the native JSON packet, which omits an absent subject revision.
 return redacted(JSON.parse(JSON.stringify(await getContextPacket(env,actor.projectId,conversation.ticket.requester_status==='none'?noRequesterId(actor.projectId):conversation.ticket.contact_id,actor.id))))
}
export async function jobRead(env:Env,who:Who,id:string){
 const actor=await actorFor(env,who)
 // The sponsor's live ticket scope applies to the job's ticket, as it does to the ticket itself.
 const job=await env.DB.prepare(`SELECT j.id,j.conversation_id,j.mode,j.status,j.parent_delegation_id,j.source_proposal_id,j.created_at,j.completed_at FROM local_jobs j JOIN conversations c ON c.id=j.conversation_id AND c.project_id=j.project_id WHERE j.project_id=? AND j.id=? AND ${ticketScopeSql('?')}`).bind(actor.projectId,id,actor.id).first<any>()
 if(!job)throw new ToolRefusal('not_found')
 await selectedTarget(env,who,'conversations',job.conversation_id)
 return {...job,observation:job.status==='completed'?'Reported by connector; independent verification is separate.':'Unavailable or unconfirmed until the connector reports.'}
}
export async function operationRead(env:Env,who:Who,id:string){
 const actor=await actorFor(env,who)
 const row=await env.DB.prepare('SELECT id,tool,target_type,target_id,agent_name,sponsor_name,approvers_json,at,result_json FROM h2h_agent_operations WHERE project_id=? AND id=?').bind(actor.projectId,id).first<any>()
 if(!row)throw new ToolRefusal('not_found',undefined,{reason:'id: no operation here has this id. Use the operation value a change returned, such as a reply. A ticket, message or approval id is not one'})
 const ticket=row.target_type==='conversation'||row.target_type===SCHEDULED_REPLY
 if(ticket||row.target_type==='article')await selectedTarget(env,who,row.target_type==='article'?'articles':'conversations',row.target_id)
 // The sponsor's live access to the target applies too: its ticket scope, or its knowledge role and selection.
 if(ticket&&!await env.DB.prepare(`SELECT 1 FROM conversations c WHERE c.project_id=? AND c.id=? AND ${ticketScopeSql('?')} AND (? NOT IN (?,?) OR ${contactAvailableSql()})`).bind(actor.projectId,row.target_id,actor.id,row.tool,draftJobTool,specialistWriteTool).first())throw new ToolRefusal('not_found')
 if(row.target_type==='article'){const access=await memberAccess(env.DB,actor.projectId,actor.id);if(!(access?.permissions.has('knowledge.read')||access?.permissions.has('knowledge.edit'))||access.knowledgeArticleIds!==null&&!access.knowledgeArticleIds.includes(row.target_id))throw new ToolRefusal('not_found')}
 // A saved reply's operation follows the sponsor's current personal/role/group/brand visibility of that reply.
 // A settings receipt is read by those who can manage Settings.
 if(row.target_type==='settings'&&!(await memberAccess(env.DB,actor.projectId,actor.id))?.permissions.has('settings.manage'))throw new ToolRefusal('not_found')
 if(row.target_type==='saved_reply')await readMacro(env,actor,row.target_id).catch(()=>{throw new ToolRefusal('not_found')})
 if(!ticket&&row.target_type!=='article'&&who.clientId?.startsWith('edition:'))throw new ToolRefusal('not_found')
 const {result_json,...rest}=row,messageId=row.tool===START_TOOL?JSON.parse(result_json).message_id:undefined
 return {...rest,...(messageId?{people:await startedPeople(env,actor,messageId)}:{}),approvers:JSON.parse(row.approvers_json),label:`${row.agent_name} for ${row.sponsor_name}`}
}
