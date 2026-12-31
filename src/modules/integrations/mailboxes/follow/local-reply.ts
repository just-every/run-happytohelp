import {localMailOrigin} from '../../../../edition/local-mail/configuration'
import type {Env} from '../../../../platform/env'

/** The original mailbox for a local draft. A one-time history import is closed.
 * Keep the destination even if reading has since stopped. Never infer it from
 * the contact, the workspace sender or the first connected mailbox. */
export function localReplyMailboxSql(env:Env,project:string,ticket:string){
 if(!localMailOrigin(env))return 'NULL'
 return `(SELECT json_extract(origin.source_json,'$.mailbox')
  FROM move_in_conversations desk JOIN move_in_origins origin
   ON origin.project_id=desk.project_id AND origin.target_kind='conversation' AND origin.target_id=desk.conversation_id
  WHERE desk.project_id=${project} AND desk.conversation_id=${ticket}
   AND desk.vendor='mailbox' AND desk.source_state<>'closed')`
}
