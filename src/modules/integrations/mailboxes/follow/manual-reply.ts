import {localMailOrigin} from '../../../../edition/local-mail/configuration'
import {emailConfigured} from '../../email-config'
import type {Env} from '../../../../platform/env'

/** Where to reply by hand when outgoing mail is off. A one-time history import is closed.
 * Keep the destination even if reading has since stopped. Never infer it from
 * the contact, the workspace sender or the first connected mailbox. */
export function manualReplyMailboxSql(env:Env,project:string,ticket:string){
 // Follow brings in no sending mailbox. Like notifyMessage, require a configured
 // sender and respect an explicit workspace opt-out. Local mail is suppressed.
 const workspaceOff=emailConfigured(env)&&!localMailOrigin(env)
  ? 'AND EXISTS (SELECT 1 FROM email_settings e WHERE e.project_id=desk.project_id AND e.is_enabled=0)'
  : ''
 return `(SELECT json_extract(origin.source_json,'$.mailbox')
  FROM move_in_conversations desk JOIN move_in_origins origin
   ON origin.project_id=desk.project_id AND origin.target_kind='conversation' AND origin.target_id=desk.conversation_id
  WHERE desk.project_id=${project} AND desk.conversation_id=${ticket}
   AND desk.vendor='mailbox' AND desk.source_state<>'closed' ${workspaceOff})`
}
