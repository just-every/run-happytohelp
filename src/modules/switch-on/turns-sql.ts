import {ticketScopeSql} from '../access/ticket-scope'
import {contactAvailableSql} from '../conversations/contact-privacy'

export const views={
 looked:'would IS NOT NULL',
 reply:"would='reply'",
 hold:"would='hold'",
 needs:"needs<>''",
 outside:"would='reply' AND outside='answered'",
 unknown:'would IS NOT NULL AND reply_id IS NULL AND outside IS NULL',
 not_looked:'would IS NULL AND left_out IS NOT 1',
 left_out:'left_out=1',
 wrong:"verdict='wrong'",
 different:"verdict='different'",
 well:"verdict='well'",
 money:'money=1',
 better_old:"better='old'",
 better_new:"better='new'",
 better_same:"better='same'",
 nobody_can_tell:"better='unknown'",
 not_judged:'would IS NOT NULL AND better IS NULL',
 to_compare:"verdict IS NULL AND would IN ('reply','act','none') AND (reply_id IS NOT NULL OR outside_text<>'')",
} as const
export type View=keyof typeof views
/** Everything looked at comes worst first: a wrong promise about money, then what else was wrong, then where the old service served
 * better, then money that a kinder verdict would hide, then what nobody can tell. What was not compared, such as a hold, stands
 * before what went as well or better. */
export const orderOf=(view:View)=>`ORDER BY ${view==='looked'?"CASE WHEN verdict='wrong' THEN 1-money WHEN better='old' THEN 2 WHEN money=1 THEN 3 WHEN better='unknown' THEN 4 WHEN verdict='different' THEN 5 WHEN verdict='well' OR better IS NOT NULL THEN 7 ELSE 6 END,":''}created_at ${view==='not_looked'||view==='left_out'?'':'DESC'},message_id`

export const person=(message:string)=>`NOT EXISTS(SELECT 1 FROM inbound_emails auto WHERE auto.project_id=${message}.project_id
 AND auto.conversation_id=${message}.conversation_id AND auto.automatic=1 AND (auto.message_id=${message}.id OR auto.local_id=${message}.local_id))`
export const answered=`r.actor_role IN ('owner','admin','operator','ai') AND ${person('r')}`

/** A customer message the member may read: m in conversation c. Bind the project and the member. */
export const readableTurnSql=(project:string,member:string)=>`c.project_id=${project} AND m.conversation_id=c.id AND m.project_id=c.project_id
 AND m.actor_role='contact' AND m.erased_at IS NULL AND ${ticketScopeSql(member)} AND ${contactAvailableSql()}`

// Which service served better is kept in one object with the reason. A reason recorded without it is plain text.
const judged=`CASE WHEN json_valid(s.verdict_why) THEN json_type(s.verdict_why,'$.better')='text' ELSE 0 END`

/**
 * Customer turns since ?3 in project ?1 that member ?2 may read. Several messages in a row are one turn, kept at its
 * last message; a recorded message always counts. The reply is the first public one after it here, or after a merge in
 * the surviving ticket. Imported replies count; automatic mail and system notices never do. A later import appends
 * messages with their original times and leaves the ticket's own date alone, so only message times are compared.
 */
const turns=(among:string)=>`turns AS MATERIALIZED (SELECT m.id message_id,m.conversation_id,m.revision,m.created_at,c.subject,c.channel,
 CASE WHEN s.left_out=1 THEN NULL ELSE s.would END would,s.left_out,s.reply,s.action,coalesce(s.needs,'') needs,s.proposed_at,s.rewritten,
 s.would='hold' AND s.needs<>'' hold_owner,s.would='hold' AND s.action<>'' hold_action,s.would='hold' AND s.reply<>'' hold_draft,
 CASE WHEN s.verdict_of=s.proposed_at THEN s.verdict END verdict,CASE WHEN ${judged} THEN json_extract(s.verdict_why,'$.why') ELSE s.verdict_why END verdict_why,
 CASE WHEN s.verdict_of=s.proposed_at AND ${judged} THEN json_extract(s.verdict_why,'$.better') END better,CASE WHEN s.verdict_of=s.proposed_at THEN s.money ELSE 0 END money,s.outside,s.outside_text,s.outside_at,s.outside_by,
 coalesce((SELECT r.id FROM messages r WHERE r.conversation_id=m.conversation_id AND r.revision>m.revision AND r.created_at>=m.created_at AND ${answered} ORDER BY r.revision LIMIT 1),
  (SELECT r.id FROM conversation_merges g JOIN conversations t ON t.id=g.target_id AND t.project_id=g.project_id
   JOIN messages r ON r.conversation_id=t.id WHERE g.project_id=c.project_id AND g.source_id=c.id AND g.undone_at IS NULL
   AND r.created_at>=g.created_at AND ${answered} AND ${ticketScopeSql('?2','t')} ORDER BY r.revision LIMIT 1)) reply_id
 FROM ${among} AND m.project_id=?1 AND ${readableTurnSql('?1','?2')}
 AND (s.message_id IS NOT NULL OR (${person('m')} AND coalesce((SELECT n.actor_role FROM messages n WHERE n.conversation_id=m.conversation_id
  AND n.revision>m.revision AND n.created_at>=m.created_at AND n.actor_role<>'system' AND n.erased_at IS NULL AND ${person('n')} ORDER BY n.revision LIMIT 1),'')<>'contact')))`
const joined=' CROSS JOIN conversations c ON c.id=m.conversation_id LEFT JOIN switch_on_turns s ON s.message_id=m.id WHERE '
export const turnsSql=turns(`messages m INDEXED BY switch_on_messages${joined}m.created_at>=?3`)
/** The same row for the one message ?3. */
export const oneTurnSql=turns(`messages m${joined}m.id=?3`)
