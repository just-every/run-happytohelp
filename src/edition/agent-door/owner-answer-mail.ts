import type {Env,Actor} from '../../platform/env'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {agentMessageMailSql,recordedMessageMail} from '../../modules/integrations/message-mail-status'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {whyNotSent} from './scheduled-read'

// What became of the mail with a reply the owner approved. The ticket and the needs_reply queue both read it here, so
// that they never tell the manager two things. It decides nothing: repeats and sends have their own evidence.

type Copy='accepted'|'failed'|'pending'|'unknown'
type Counts=Record<Copy,number>
/** The columns of `approvedMailSql`, for one approval. */
export interface MailEvidence {phase:string|null;reason:string|null;message:string|null;follow_up:string|null;queued:number;status:string|null;copies:string|null}

/** Joins the approved message `m` to ticket `c`, by the approval's own record of it. A schedule `s` names its message once
 * it is published. A follow-up counts only while this caller may read it. Bind the actor's id once. */
export const approvedMailJoin=(message:string,schedule:string)=>`LEFT JOIN workflow_schedules s ON s.id=${schedule} AND s.kind='reply' AND s.project_id=c.project_id AND s.conversation_id=c.id
 LEFT JOIN messages m ON m.id=CASE WHEN ${schedule} IS NULL THEN ${message} ELSE s.message_id END AND m.project_id=c.project_id AND m.erased_at IS NULL
  AND m.actor_role IN ('owner','admin','operator') AND (m.conversation_id=c.id OR EXISTS(
   SELECT 1 FROM ticket_followups f JOIN conversations child ON child.id=f.conversation_id AND child.project_id=f.project_id
   WHERE f.project_id=c.project_id AND f.original_id=c.id AND f.conversation_id=m.conversation_id
    AND ${ticketScopeSql('?','child')} AND ${contactAvailableSql('child')}))`
/** The claimed copies `d` of that message, one for each person. */
export const mailClaimsSql=`FROM email_deliveries d WHERE d.project_id=m.project_id
 AND d.id>='message:'||m.id||':notification' AND d.id<'message:'||m.id||':notification;'
 AND (d.id='message:'||m.id||':notification' OR substr(d.id,1,length('message:'||m.id||':notification:'))='message:'||m.id||':notification:')`
export const approvedMailSql=`s.state phase,s.reason,m.id message,CASE WHEN m.conversation_id IS NOT c.id THEN m.conversation_id END follow_up,
 EXISTS(SELECT 1 FROM conversation_outbox o WHERE o.message_id=m.id AND o.delivered_at IS NULL) queued,
 CASE WHEN m.id IS NOT NULL THEN ${agentMessageMailSql} END status,(SELECT group_concat(d.state) ${mailClaimsSql}) copies`

const copy=(state:string):Copy=>state==='sent'?'accepted':state==='sending'?'pending':state==='failed'?'failed':'unknown'
function describe({accepted,failed,pending,unknown}:Counts,cc=false){
 const copies=(n:number)=>n+(cc?' CC ':' ')+(n===1?'copy':'copies')
 return [
  accepted&&`The provider accepted ${copies(accepted)}.`,
  failed&&`${copies(failed)} failed.`,
  pending&&`${copies(pending)} ${pending===1?'is':'are'} still pending.`,
  unknown&&`Acceptance is unknown for ${copies(unknown)}.`,
 ].filter(Boolean).join(' ')
}
const requesterWords={
 accepted:'The provider accepted the copy for the requester at publication.',
 failed:'The copy for the requester at publication failed.',
 pending:'The copy for the requester at publication is pending.',
 unknown:'Acceptance of the copy for the requester at publication is unknown.',
 excluded:'No copy was addressed to the requester at publication.',
}

/** Every approved recipient needs a claim of their own before the whole is called accepted, partial or failed. */
function outcome(phase:string|null,total:Counts,complete:boolean){
 if(phase==='uncertain'||total.unknown)return 'unknown'
 if(phase==='sending')return 'pending'
 if(!complete)return 'unknown'
 if(total.pending)return 'pending'
 if(total.failed)return total.accepted?'partial':'failed'
 return phase==='failed'?'unknown':'accepted'
}
const outcomes={
 accepted:'The reply was sent to the mail provider, which accepted every copy.',
 partial:'Only some copies were accepted.',
 failed:'The reply is on the ticket, but its mail did not leave.',
 pending:'Mail is still pending.',
 unknown:'The mail outcome is unknown or incomplete.',
}
const check='Do not send it again. Ask the owner to check each copy with the mail provider.',later='Do not send it again. Check back later.'
const actions={
 accepted:'Do not send it again.',partial:check,unknown:check,pending:later,
 failed:'Do not send it again. Check whether the customer can read the reply on the ticket. Take it up with the owner only if they still need it, and leave what happens next to him.',
}

/** Only for an executed ask that the caller may read. Neither the approval receipt nor the primary slot proves who got mail. */
export function ownerAnswerMail(saved:SavedApproval,row:MailEvidence|null){
 const {phase=null,message=null}=row??{}
 if(phase==='pending')return {answer:'yes_scheduled',mail:{state:'scheduled'},detail:'He said yes. The scheduled reply is waiting for its time.',action:later}
 if(phase==='sending'&&!message)return {answer:'yes_scheduled',mail:{state:'pending'},detail:'He said yes. The scheduled send is in progress. No copy is confirmed yet.',action:later}
 if(phase==='cancelled'&&!message)return {answer:'yes_not_sent',mail:{state:'cancelled'},detail:'He said yes, but the scheduled reply was cancelled.',action:`${whyNotSent(row!.reason)}. Read the ticket before taking any further action.`}
 const expected=saved.summary&&'recipients' in saved.summary&&Array.isArray(saved.summary.recipients)?saved.summary.recipients.length:undefined
 const states=row?.copies?.split(',')??[],place=row?.follow_up?`The reply is on the follow-up ticket ${row.follow_up}.`:''
 if(message&&expected===0&&(!phase||phase==='sent')&&states.every(state=>state==='failed')){
  return {answer:'yes_sent',mail:{state:'not_addressed'},detail:['He said yes. The reply is on the ticket. No email was addressed.',place].filter(Boolean).join(' '),action:actions.accepted}
 }
 // Committed, and its first mail attempt has not been claimed yet. The outbox still takes it up by itself.
 if(message&&!states.length&&row?.queued&&(!phase||phase==='sent')){
  return {answer:'yes_unknown',mail:{state:'pending'},detail:['He said yes. The reply is on the ticket. Its mail has not left yet.',place].filter(Boolean).join(' '),action:later}
 }
 const status=recordedMessageMail(row?.status??null),own=status?.requester_copy
 // Count missing claims as unknown. Only subtract a requester identified by the
 // publication and its own claim, never by today's ticket or delivery order.
 const total:Counts={accepted:0,failed:0,pending:0,unknown:Math.max(0,(expected??0)-states.length)}
 for(const state of states)total[copy(state)]++
 const complete=states.length>0&&states.length===expected
 const requester=own?.copy?(own.accepted===false?'failed':copy(own.copy.state)):complete&&own?.audience==='excluded'?'excluded':'unknown'
 const cc=own?.copy||requester==='excluded'?{...total}:null
 if(cc&&requester!=='excluded')cc[requester]--
 const roles=cc?[requesterWords[requester],describe(cc,true)]:['Requester and CC copies cannot be distinguished.',describe(total)]
 const delivery=status?.delivery
 const events=delivery?`The provider reported ${delivery.delivered} delivered to receiving mail servers and ${delivery.bounced} bounced.`:''
 const acceptance=total.accepted?'Provider acceptance does not confirm receipt by a person.':''
 const state=outcome(phase,total,complete)
 const mail={state,requester,cc,copies:total,...(own?.copy?.delivery?{requester_delivery:own.copy.delivery}:{}),
  ...(delivery?{delivered_to_server:delivery.delivered,bounced:delivery.bounced}:{})}
 // Keep the published answer vocabulary. Only the copy breakdown can express a partial failure.
 const answer=state==='pending'&&phase==='sending'?'yes_scheduled':state==='accepted'?'yes_sent':state==='failed'?'yes_not_sent':'yes_unknown'
 const outcomeWords=state==='pending'&&!total.accepted?'The mail has not left yet.':outcomes[state]
 const ended=phase==='failed'&&['failed','unknown'].includes(state)?' The scheduled send failed.':phase==='uncertain'?' The scheduled send ended without confirmation.':''
 return {answer,mail,detail:[`He said yes.${ended}`,outcomeWords,place,...roles,events,acceptance].filter(Boolean).join(' '),
  action:state==='accepted'&&delivery?.bounced?check:actions[state]}
}

export const alone='His yes covers nothing else.'
/** The same words wherever the outcome is shown. */
export const nextAfterMail=({detail,action}:{detail:string;action:string})=>`${detail} ${action} ${alone}`

/** For one approval on one ticket. */
export async function readOwnerAnswerMail(env:Env,actor:Actor,ticket:string,saved:SavedApproval,result:unknown){
 const receipt=result as {message?:{id:string};scheduled?:{id:string}}|undefined
 return ownerAnswerMail(saved,await env.DB.prepare(`SELECT ${approvedMailSql}
  FROM (SELECT ? message_id,? schedule_id) ask JOIN conversations c ON c.id=? ${approvedMailJoin('ask.message_id','ask.schedule_id')}`)
  .bind(receipt?.message?.id??null,receipt?.scheduled?.id??null,ticket,actor.id).first<MailEvidence>())
}
