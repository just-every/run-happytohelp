import {conversationHasMessages} from '../management/inbox-visible'
import {availableTicketSql} from '../tickets/model'
// History belongs to the source even while a merge hides it from active queues.
export const legacySlaSql=`json_extract(s.state_json,'$.reply_order') IS NULL
 AND json_extract(s.state_json,'$.response_count')>1 AND json_extract(s.state_json,'$.resolution_count')>1`
export const slaQueueReady=(alias:string,key:string)=>`NOT EXISTS(SELECT 1 FROM conversation_merges m WHERE m.project_id=${alias}.project_id AND m.source_id=${alias}.${key} AND m.undone_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM ticket_sla_state s WHERE s.project_id=${alias}.project_id AND s.conversation_id=${alias}.${key} AND ${legacySlaSql})`
export const liveSlaTicketSql=(alias='c',requireMessages=true)=>`${availableTicketSql(alias)} ${requireMessages?'AND '+conversationHasMessages(alias):''} AND NOT EXISTS(SELECT 1 FROM move_in_conversations imported WHERE imported.project_id=${alias}.project_id AND imported.conversation_id=${alias}.id) AND NOT EXISTS(SELECT 1 FROM reporting_legacy_conversations legacy WHERE legacy.project_id=${alias}.project_id AND legacy.conversation_id=${alias}.id) AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=${alias}.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)`
