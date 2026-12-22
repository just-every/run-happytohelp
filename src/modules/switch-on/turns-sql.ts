import {ticketScopeSql} from '../access/ticket-scope'
import {contactAvailableSql} from '../conversations/contact-privacy'

export const views={
 looked:'would IS NOT NULL',
 reply:"would='reply'",
 hold:"would='hold'",
 needs:"needs<>''",
 outside:"would='reply' AND outside='answered'",
 unknown:'would IS NOT NULL AND reply_id IS NULL AND outside IS NULL',
 not_looked:'would IS NULL',
} as const
export type View=keyof typeof views

export const person=(message:string)=>`NOT EXISTS(SELECT 1 FROM inbound_emails auto WHERE auto.project_id=${message}.project_id
 AND auto.conversation_id=${message}.conversation_id AND auto.automatic=1 AND (auto.message_id=${message}.id OR auto.local_id=${message}.local_id))`
const answered=`r.actor_role IN ('owner','admin','operator','ai') AND ${person('r')}`

/** A customer message the member may read: m in conversation c. Bind the project and the member. */
export const readableTurnSql=(project:string,member:string)=>`c.project_id=${project} AND m.conversation_id=c.id AND m.project_id=c.project_id
 AND m.actor_role='contact' AND m.erased_at IS NULL AND ${ticketScopeSql(member)} AND ${contactAvailableSql()}`

/**
 * Customer turns since ?3 in project ?1 that member ?2 may read. Several messages in a row are one turn, kept at its
 * last message; a recorded message always counts. The reply is the first public one after it here, or after a merge in
 * the surviving ticket. Imported replies count; automatic mail and system notices never do. A later import appends
 * messages with their original times and leaves the ticket's own date alone, so only message times are compared.
 */
export const turnsSql=`turns AS MATERIALIZED (SELECT m.id message_id,m.conversation_id,m.revision,m.created_at,c.subject,c.channel,
 s.would,s.reply,s.action,coalesce(s.needs,'') needs,s.proposed_at,s.outside,s.outside_text,s.outside_at,s.outside_by,
 coalesce((SELECT r.id FROM messages r WHERE r.conversation_id=m.conversation_id AND r.revision>m.revision AND r.created_at>=m.created_at AND ${answered} ORDER BY r.revision LIMIT 1),
  (SELECT r.id FROM conversation_merges g JOIN conversations t ON t.id=g.target_id AND t.project_id=g.project_id
   JOIN messages r ON r.conversation_id=t.id WHERE g.project_id=c.project_id AND g.source_id=c.id AND g.undone_at IS NULL
   AND r.created_at>=g.created_at AND ${answered} AND ${ticketScopeSql('?2','t')} ORDER BY r.revision LIMIT 1)) reply_id
 FROM messages m INDEXED BY switch_on_messages CROSS JOIN conversations c ON c.id=m.conversation_id LEFT JOIN switch_on_turns s ON s.message_id=m.id
 WHERE m.project_id=?1 AND m.created_at>=?3 AND ${readableTurnSql('?1','?2')}
 AND (s.message_id IS NOT NULL OR (${person('m')} AND coalesce((SELECT n.actor_role FROM messages n WHERE n.conversation_id=m.conversation_id
  AND n.revision>m.revision AND n.created_at>=m.created_at AND n.actor_role<>'system' AND n.erased_at IS NULL AND ${person('n')} ORDER BY n.revision LIMIT 1),'')<>'contact')))`
