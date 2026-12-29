import type {Env} from '../../platform/env'
import {continuation,fingerprint,position,restart,type Frontier} from './queue-cursor'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {isOwnKeyAgent} from '../../vendor/agent-base/modules/agent-door/own-keys'
import {memberAccess} from '../../modules/access/gate'
import {currentGrant} from './local-credentials'
import {actorFor,redacted} from './read'
import {automaticMailSql,continuousWaitSql,issueSql,movedInTurnSql,replyEvidenceSql,visibleTicketSql,waitingCandidatesSql,waitingTurnSql} from './waiting-turn'
import {stopFilterSql,stopFrontierSql,stopPageSql,type MailStopFilter} from './stopped-mail'
import {contactWritableSql} from '../../platform/contact-state'
import {excerptOf,latestCustomerSql,requesterSql,seesMessages,seesPeople} from './requester'
import {problemIdSql,problemTicketsSql,requireProblem} from './problem-link'
import {stoppedPosition,stoppedReplies} from './stopped-page'
import {invalidArgument} from './refusals'
import {mailArrival,stoppedMailbox} from './mail-arrival'
import {otherDeskSql,otherDeskView,waitsSince} from '../../modules/move-in/other-desk'
import {heldMailSummary} from './held-mail'
import {ownerAnswerSummary} from './owner-waiting'
import {scheduledFilterSql,scheduledRowSql} from './scheduled-read'
import {heardThere,leftOut} from './outside-desk-heard'
import {olderWaitingSummary} from './older-waiting'
import {followedMailboxesSummary} from './followed-mailboxes'
import {ticketUrl} from '../../modules/api-integrations/ticket-link'

type ListArgs={q?:string;requester_id?:string;email?:string;needs_reply?:boolean;oldest_first?:boolean;automatic_mail?:boolean;moved_in?:boolean;source_ticket_id?:string;mail_stopped?:MailStopFilter;problem_id?:string;scheduled_reply?:'waiting'|'not_sent';updated_since?:string;cursor?:string;limit?:number;stopped_replies_cursor?:string}

const instant=/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/
/** Tickets where something happened from this moment on. A private note does not move a ticket's own time, and what an
 * import brings keeps the time it was written in the other product: those count from when they came here. For a file of
 * the agent's only the start of its import is known, so its tickets show for ten minutes more, and while it is under way. */
const changedSinceSql=` AND (c.updated_at>=? OR c.id IN (SELECT conversation_id FROM conversation_notes WHERE created_at>=? UNION ALL SELECT conversation_id FROM api_notes WHERE created_at>=?
  UNION ALL SELECT CASE made.target_kind WHEN 'conversation' THEN made.target_id WHEN 'status' THEN substr(made.target_id,1,instr(made.target_id,'/')-1)
   ELSE coalesce((SELECT m.conversation_id FROM messages m WHERE m.id=made.target_id),(SELECT n.conversation_id FROM move_in_notes n WHERE n.id=made.target_id)) END
   FROM (SELECT batch.kit_job_id job FROM move_in_runs run JOIN move_in_batches batch ON batch.run_id=run.id WHERE run.project_id=? AND run.updated_at>=?
    UNION SELECT job.id FROM ik_door_approvals approved JOIN ik_door_plans plan ON plan.id=approved.plan_id JOIN ik_jobs job ON job.id=plan.job_id
     WHERE job.destination=? AND (approved.approved_at>=? OR job.state NOT IN ('completed','undone'))) came
   CROSS JOIN ik_provenance made ON made.job_id=came.job AND made.reversed=0 WHERE made.target_kind IN ('conversation','reply','status')))`
const changedSince=(project:string,from:number)=>[from,from,from,project,from,project,new Date(Math.max(0,from-600_000)).toISOString()]

const inOtherDesk=(json:string|null|undefined,here:string)=>{const other_desk=otherDeskView(json,here);return other_desk?{other_desk}:{}}

export async function conversationList(env:Env,ctx:ToolContext,args:ListArgs){
 // A stopped replies continuation reads one ticket alone, so queue filters and paging do not apply.
 const more=args.stopped_replies_cursor
 if(more!==undefined&&(!args.mail_stopped||['q','requester_id','email','needs_reply','oldest_first','automatic_mail','moved_in','source_ticket_id','problem_id','scheduled_reply','updated_since','limit','cursor'].some(key=>(args as Record<string,unknown>)[key]!==undefined)))throw invalidArgument('stopped_replies_cursor','give it with mail_stopped and nothing else')
 if(args.oldest_first&&!args.needs_reply)throw invalidArgument('oldest_first','give it with needs_reply:true')
 const {updated_since}=args,from=updated_since===undefined?undefined:instant.test(updated_since)?Date.parse(updated_since):NaN
 if(Number.isNaN(from))throw invalidArgument('updated_since','a date and time with its zone, in ISO 8601','2026-12-01T09:00:00Z')
 const actor=await actorFor(env,ctx)
 const {requester_id,email}=args,people=seesPeople(ctx),connected=!!ctx.clientId?.startsWith('edition:'),messages=seesMessages(ctx)
 // Finding a customer's tickets by who they are needs the grant that names customers.
 if((requester_id!==undefined||email!==undefined)&&!people)throw new ToolRefusal('insufficient_scope','insufficient_scope',{reason:'requester_id and email also need the happytohelp.people.read scope'})
 let targets:string|null=null
 if(connected){
  const grant=await currentGrant(env,ctx.clientId!.slice(8))
  if(!grant||grant.principal_id!==ctx.person.id||grant.project_id!==actor.projectId)throw new ToolRefusal('insufficient_scope')
  targets=grant.targets
 }
 const access=await memberAccess(env.DB,actor.projectId,actor.id)
 if(!access)throw new ToolRefusal('not_found')
 const {q='',needs_reply=false,oldest_first=false,automatic_mail=false,moved_in=false,source_ticket_id,mail_stopped,problem_id,scheduled_reply,cursor}=args,limit=more===undefined?args.limit??100:1
 if(scheduled_reply&&connected)throw new ToolRefusal('insufficient_scope')
 const caller=[ctx.origin,ctx.seed,ctx.grant?.business,ctx.grant?.installation,actor.projectId,actor.id,
  access.key,access.ticketScope,ctx.door,ctx.agent.id,ctx.clientId,ctx.grant?.subject,ctx.grant?.issuer,env.RER_INSTALLATION_ID,
  [...ctx.scopes].sort(),targets]
 const scope=[...caller,q,needs_reply,limit,...(oldest_first?['oldest_first']:[]),...(automatic_mail?['automatic_mail']:[]),...(moved_in?[['moved_in']]:[]),...(source_ticket_id===undefined?[]:[['source',source_ticket_id]]),...(mail_stopped?[mail_stopped]:[]),...(requester_id===undefined&&email===undefined?[]:[{requester_id,email}]),...(problem_id===undefined?[]:[['problem',problem_id]]),...(scheduled_reply?[['scheduled',scheduled_reply]]:[]),...(from===undefined?[]:[['updated_since',from]])],stopScope=[...caller,mail_stopped]
 if(problem_id!==undefined)await requireProblem(env,actor.projectId,problem_id)
 const {offset,digest}=await position(env,scope,limit,cursor)
 const only=more===undefined?undefined:await stoppedPosition(env,stopScope,more)
 const since=await waitsSince(env),turnSql=waitingTurnSql(since)
 // Keep the latest question for exact reads. Its time orders the wait only when the history is incomplete.
 const clock=oldest_first
  ?`,coalesce(${continuousWaitSql},(SELECT latest.created_at FROM messages latest WHERE latest.id=${turnSql})) wait_order`
  :''
 // The consumed prefix, page boundary and returned rows must all use the same order.
 const turns=`${turnSql} needs_reply_message_id${clock}${moved_in?`,${movedInTurnSql} moved_in_json`:''}`
 const order=oldest_first?'wait_order,c.id':'c.updated_at DESC,c.id'
 const source=`FROM ${needs_reply?`(${waitingCandidatesSql}) waiting CROSS JOIN conversations c ON c.id=waiting.id`:'conversations c'} WHERE ${visibleTicketSql}
  AND (? IS NULL OR 'projects/'||c.project_id||'/conversations/'||c.id IN (SELECT value FROM json_each(?)))
  ${needs_reply?'AND needs_reply_message_id IS NOT NULL':''}
  ${automatic_mail?`AND ${automaticMailSql} IS NOT NULL`:''}
  ${moved_in?'AND moved_in_json IS NOT NULL':''}
  ${scheduledFilterSql(scheduled_reply)}
  ${mail_stopped?stopFilterSql:''}${only?' AND c.id=?':''}
  ${requester_id===undefined&&email===undefined?'':`AND c.requester_id IN (SELECT ct.id FROM contacts ct WHERE ct.project_id=c.project_id AND ${contactWritableSql('ct')}
   ${requester_id===undefined?'':'AND ct.id=?'} ${email===undefined?'':'AND lower(ct.email)=lower(trim(?))'})`}${problem_id===undefined?'':problemTicketsSql}${source_ticket_id===undefined?'':' AND EXISTS(SELECT 1 FROM move_in_conversations s WHERE s.project_id=c.project_id AND s.conversation_id=c.id AND s.source_id=?)'}${from===undefined?'':changedSinceSql}
  ORDER BY ${order}`
 // The order of the placeholders above: visibility, then ticket, requester, email, problem, source ticket and time.
 const params=[...(needs_reply?[actor.projectId,actor.projectId]:[]),actor.projectId,q,actor.id,targets,targets,...(only?[only.ticket]:[]),...(requester_id===undefined?[]:[requester_id]),...(email===undefined?[]:[email]),...(problem_id===undefined?[]:[problem_id,actor.projectId,problem_id]),...(source_ticket_id===undefined?[]:[source_ticket_id.replace(/^#/,'')]),...(from===undefined?[]:changedSince(actor.projectId,from))]
 // One D1 snapshot for verification and the next page. Only this page
 // hydrates ticket details. Look ahead through the same visibility filter.
 const page=env.DB.prepare(`SELECT c.*,${replyEvidenceSql} evidence,${otherDeskSql} other_desk_json,${scheduledRowSql} scheduled_json,turn.created_at waiting_since,turn.revision needs_reply_message_revision
  ${people?`,${requesterSql('c.id')} requester_json`:''}${messages?`,${latestCustomerSql} latest_json`:''}
  FROM (SELECT ${issueSql},c.project_id,c.updated_at,
   (SELECT count(*) FROM conversation_notes n WHERE n.conversation_id=c.id)+(SELECT count(*) FROM api_notes n WHERE n.conversation_id=c.id)
    +(SELECT count(*) FROM move_in_notes n WHERE n.project_id=c.project_id AND n.conversation_id=c.id) note_count,
   ${problemIdSql} problem_id,${automaticMailSql} automatic_json,${turns}${mail_stopped?`,${stopFrontierSql},${stopPageSql(only?.before)}`:''} ${source} LIMIT ? OFFSET ?) c
  LEFT JOIN messages turn ON turn.id=c.needs_reply_message_id AND turn.conversation_id=c.id AND turn.project_id=?
  ORDER BY ${order}`).bind(...params,limit+1,offset,actor.projectId)
 const prefix=env.DB.prepare(`SELECT c.id,c.revision,c.ticket_version,${turns}${mail_stopped?','+stopFrontierSql:''}
  ${source} LIMIT ?`).bind(...params,offset)
 // A queue summary, like older_waiting, for the linked owner alone, by a Business or an own key, and with the desk's own checks. Another owner of
 // this workspace is not enough. Never return a ticket, message or event id: opening the desk needs its own permission.
 const desk=(ctx.grant && ctx.clientId==='rer-business' || isOwnKeyAgent(ctx.agent.id)) && access.key==='owner' && needs_reply && Object.keys(args).every(k=>k==='needs_reply')
  ?leftOut(env,ctx,access,actor.projectId,0):null
 const linked=env.DB.prepare('SELECT 1 FROM h2h_business_project WHERE singleton=1 AND project_id=? AND owner_user_id=?').bind(actor.projectId,actor.id)
 const [prior,current,excluded,owns]=await env.DB.batch<Frontier & {project_id:string;wait_order?:number;evidence:string|null;stopped_json?:string;requester_json?:string|null;latest_json?:string|null;automatic_json?:string|null;moved_in_json?:string|null;other_desk_json?:string|null;scheduled_json?:string|null;status:string}>([prefix,page,...(desk?[desk,linked]:[])])
 const latest=owns?.results.length&&excluded!.results.length?(await heardThere(env,actor.projectId,0,1,excluded!.results as unknown as {email:string}[],true))[0]:null
 if(cursor!==undefined&&(prior.results.length!==offset||digest!==await fingerprint(prior.results)))restart()
 const conversations=current.results.slice(0,limit)
 if(only&&!conversations.length)throw new ToolRefusal('not_found')
 const next_cursor=current.results.length>limit&&!only?await continuation(env,scope,[...prior.results,...conversations]):null
 // An empty queue can mean that nobody wrote, or that no customer mail arrives here at all.
 const looksAll=!conversations.length&&cursor===undefined&&!connected&&[q||undefined,requester_id,email,source_ticket_id,mail_stopped,problem_id,scheduled_reply].every(value=>value===undefined)
 // While a mailbox is not read, the queue can miss a customer, or an answer that somebody wrote in the mailbox.
 const unread=needs_reply&&cursor===undefined&&!only&&await stoppedMailbox(env,actor.projectId)
 const mail={...(looksAll||unread?{mail_arrival:await mailArrival(env,actor.projectId)}:{}),...(cursor===undefined&&more===undefined?await heldMailSummary(env,ctx,actor):{}),
  ...(needs_reply&&cursor===undefined&&!automatic_mail&&!moved_in&&[q||undefined,requester_id,email,source_ticket_id,mail_stopped,problem_id,scheduled_reply,from].every(value=>value===undefined)?{...await ownerAnswerSummary(env,ctx,actor),...targets===null?{...await olderWaitingSummary(env,actor,since),...await followedMailboxesSummary(env,actor.projectId)}:{}}:{})}
 return redacted({conversations:await Promise.all(conversations.map(async({project_id,wait_order,evidence,stops,stopped_json,requester_json,latest_json,automatic_json,moved_in_json,other_desk_json,scheduled_json,...row})=>{
  const excerpt=messages?await excerptOf(env,ctx,latest_json??null):null
  return {
   ...row,url:ticketUrl(env,ctx.origin,project_id,row.id),automatic_mail:JSON.parse(automatic_json??'null'),...(moved_in_json?{moved_in:JSON.parse(moved_in_json)}:{}),...inOtherDesk(other_desk_json,row.status),...(scheduled_json&&!connected?{scheduled_reply:JSON.parse(scheduled_json)}:{}),...(people?{requester:JSON.parse(requester_json??'null')}:{}),...excerpt,
   request_resolution:{state:'unverified',customer_message_id:excerpt?.excerpt_message_id??null},
   ...(stopped_json?await stoppedReplies(env,stopScope,row.id,stopped_json):{}),
   ...(evidence?JSON.parse(evidence):{reply_state:'unknown',latest_inbound_at:null,latest_reply_at:null,continuous_wait_since:null}),
  }
 })),next_cursor,...mail,...(owns?.results.length?{kept_waiting:latest?Date.parse(latest.at):0}:{})})
}
