import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {unknownTurn} from './conversation-id'
import {audienceChanged} from '../../modules/integrations/notification-publication'
import {agentRecipientsChanged} from '../../modules/integrations/notification-recipients'
import {agentMessageMailSql} from '../../modules/integrations/message-mail-status'
import {operatorTurnSql,withTurn} from '../../modules/conversations/turn-read'
import {sponsoredOperationSql} from '../../modules/conversations/author-read'
import {replyMailStatus} from './reply-mail-status'
import {selectedTarget} from './local-credentials'
import {actorFor,redacted} from './read'
import {issueSql,visibleTicketSql} from './waiting-turn'
import {mailStopFilters,stoppedReplyLimit} from './conversation-schema'

export type MailStopFilter=typeof mailStopFilters[number]

// Historical evidence only, correlated with a visible ticket c. A published
// staff reply qualifies when one of its own claims stopped on the audience
// check and a recorded requester change away from the publication's requester
// falls between the reply and that stop. The trigger on that change revokes
// the publication, so the change alone stops the mail. Other stops, raw
// requester writes without ticket history and erased evidence are not listed.
const claims=`d.project_id=sm.project_id AND d.id>='message:'||sm.id||':notification' AND d.id<'message:'||sm.id||':notification;'
 AND (d.id='message:'||sm.id||':notification' OR substr(d.id,1,length('message:'||sm.id||':notification:'))='message:'||sm.id||':notification:')`
const stopReasons=[audienceChanged,agentRecipientsChanged].map(reason=>`'${reason.replace(/'/g,"''")}'`).join(',')
export const requesterStops=(select:string)=>`(WITH stopped AS MATERIALIZED (
 SELECT sm.id,sm.revision,sm.created_at,p.requester_id,
  (SELECT min(d.updated_at) FROM email_deliveries d WHERE ${claims} AND d.state='failed' AND d.error IN (${stopReasons})) stopped_at
 FROM messages sm JOIN notification_publications p ON p.kind='message' AND p.work_id=sm.id
  AND p.project_id=sm.project_id AND p.conversation_id=sm.conversation_id AND p.revision=sm.revision AND p.actor_id IS sm.actor_id
 WHERE sm.project_id=c.project_id AND sm.conversation_id=c.id AND sm.erased_at IS NULL
  AND sm.actor_role NOT IN ('contact','system') AND p.revoked=1
), evidence AS MATERIALIZED (
 SELECT s.id,s.revision,s.created_at,s.stopped_at,(SELECT min(h.at) FROM ticket_history h
  WHERE h.project_id=c.project_id AND h.conversation_id=c.id AND h.at>=s.created_at AND h.at<=s.stopped_at
   AND json_valid(h.changes_json) AND json_extract(h.changes_json,'$.requester_id.from')=s.requester_id
   AND json_extract(h.changes_json,'$.requester_id.to') IS NOT s.requester_id) requester_changed_at
 FROM stopped s WHERE s.stopped_at IS NOT NULL
) ${select})`

const listed=(before?:number)=>`SELECT json_object('id',id,'revision',revision,'created_at',created_at,'stopped_at',stopped_at,'requester_changed_at',requester_changed_at) item
 FROM evidence WHERE requester_changed_at IS NOT NULL${before===undefined?'':` AND revision<${Math.trunc(before)}`} ORDER BY revision DESC LIMIT ${stoppedReplyLimit+1}`
// Page rows carry the newest replies, or those below a continuation's
// revision, and a count of all. The frontier digest binds every listed reply,
// so a stop that lands behind a queue cursor restarts the scan.
export const stopFilterSql=`AND EXISTS${requesterStops('SELECT 1 FROM evidence WHERE requester_changed_at IS NOT NULL')}`
export const stopFrontierSql=`${requesterStops(`SELECT group_concat(id||':'||revision,' ') FROM (SELECT id,revision FROM evidence
 WHERE requester_changed_at IS NOT NULL ORDER BY revision,id)`)} stops`
export const stopPageSql=(before?:number)=>`${requesterStops(`SELECT json_object('count',(SELECT count(*) FROM evidence WHERE requester_changed_at IS NOT NULL),
 'items',(SELECT json_group_array(json(item)) FROM (${listed(before)})))`)} stopped_json`

// Read one listed reply exactly. Its public text and current mail status are
// what the transcript shows for it; nothing here authorizes another send.
export async function stoppedReplyRead(env:Env,ctx:ToolContext,id:string,messageId:string){
 const actor=await actorFor(env,ctx)
 await selectedTarget(env,ctx,'conversations',id)
 const row=await env.DB.prepare(`SELECT ${issueSql},m.id message_id,m.content,m.revision message_revision,
  CASE WHEN instr(m.actor_id,'@')=0 THEN m.actor_id END actor_id,m.actor_role,m.created_at message_created_at,${operatorTurnSql},
  ${agentMessageMailSql} recorded_mail,op.agent_name,op.sponsor_name,op.approvers_json,
  ${requesterStops(`SELECT json_object('stopped_at',stopped_at,'requester_changed_at',requester_changed_at) FROM evidence
   WHERE id=m.id AND requester_changed_at IS NOT NULL`)} stop_json
  FROM conversations c JOIN messages m ON m.conversation_id=c.id AND m.project_id=c.project_id
  LEFT JOIN message_authorship a ON a.message_id=m.id AND a.project_id=m.project_id AND a.source_kind='business-agent'
  LEFT JOIN h2h_agent_operations op ON ${sponsoredOperationSql} AND m.erased_at IS NULL
  WHERE ${visibleTicketSql} AND c.id=? AND m.id=?`).bind(actor.projectId,'',actor.id,id,messageId).first<Record<string,any>>()
 if(!row?.stop_json)throw await unknownTurn(env,ctx,actor,id,'stopped_message_id','no reply of this ticket whose email stopped has this id now. List again with mail_stopped, and read the ticket with id alone for what was said')
 const {message_id,content,message_revision,actor_id,actor_role,message_created_at,turn_json,author_json,recorded_mail,agent_name,sponsor_name,approvers_json,stop_json,...ticket}=row
 const message=withTurn({turn_json,author_json,id:message_id,content,revision:message_revision,actor_id,actor_role,created_at:message_created_at})
 return redacted({ticket,messages:[{...message,...(author_json?{}:{actor_id:null}),
  email_status:replyMailStatus(recorded_mail),mail_stopped:{reason:'requester_changed',...JSON.parse(stop_json)},
  ...(agent_name?{prepared_by:{agent:agent_name,sponsor:sponsor_name,approvers:JSON.parse(approvers_json)}}:{})}],
  attachments:[],activity:[],jobs:[]})
}
