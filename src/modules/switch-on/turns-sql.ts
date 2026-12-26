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
 to_compare:"verdict IS NULL AND would IN ('reply','act','none') AND has_answer",
} as const
export type View=keyof typeof views
/** Everything looked at comes worst first: a wrong promise about money, then what else was wrong, then where the old service served
 * better, then money that a kinder verdict would hide, then what nobody can tell. What was not compared, such as what waits for the owner, stands
 * before what went as well or better. */
export const orderOf=(view:View)=>`ORDER BY ${view==='looked'?"CASE WHEN verdict='wrong' THEN 1-money WHEN better='old' THEN 2 WHEN money=1 THEN 3 WHEN better='unknown' THEN 4 WHEN verdict='different' THEN 5 WHEN verdict='well' OR better IS NOT NULL THEN 7 ELSE 6 END,":''}created_at ${view==='not_looked'||view==='left_out'?'':'DESC'},message_id`

export const person=(message:string)=>`NOT EXISTS(SELECT 1 FROM inbound_emails auto WHERE auto.project_id=${message}.project_id
 AND auto.conversation_id=${message}.conversation_id AND auto.automatic=1 AND (auto.message_id=${message}.id OR auto.local_id=${message}.local_id))`
export const answered=`r.actor_role IN ('owner','admin','operator','ai') AND ${person('r')}`

/** A customer message the member may read: m in conversation c. Bind the project and the member. */
export const readableTurnSql=(project:string,member:string)=>`c.project_id=${project} AND m.conversation_id=c.id AND m.project_id=c.project_id
 AND m.actor_role='contact' AND m.erased_at IS NULL AND ${ticketScopeSql(member)} AND ${contactAvailableSql()}`

/**
 * Customer turns since ?3 in project ?1 that member ?2 may read. Several messages in a row are one turn, kept at its
 * last message; a recorded message always counts. The reply is the first public one after it here, or after a merge in
 * the surviving ticket. Imported replies count; automatic mail and system notices never do. A later import appends
 * messages with their original times and leaves the ticket's own date alone, so only message times are compared.
 */
const pairs=(among:string)=>`pairs AS MATERIALIZED (SELECT m.id message_id,m.conversation_id,m.revision,m.created_at,c.subject,c.channel,
 CASE WHEN s.left_out=1 THEN NULL ELSE s.would END would,s.left_out,s.reply,s.action,coalesce(s.needs,'') needs,s.proposed_at,s.rewritten,
 s.outside,s.outside_text,s.outside_at,s.outside_by,
 coalesce((SELECT r.id FROM messages r WHERE r.conversation_id=m.conversation_id AND r.revision>m.revision AND r.created_at>=m.created_at AND ${answered} ORDER BY r.revision LIMIT 1),
  (SELECT r.id FROM conversation_merges g JOIN conversations t ON t.id=g.target_id AND t.project_id=g.project_id
   JOIN messages r ON r.conversation_id=t.id WHERE g.project_id=c.project_id AND g.source_id=c.id AND g.undone_at IS NULL
   AND r.created_at>=g.created_at AND ${answered} AND ${ticketScopeSql('?2','t')} ORDER BY r.revision LIMIT 1)) reply_id
 FROM ${among} AND m.project_id=?1 AND ${readableTurnSql('?1','?2')}
 AND (s.message_id IS NOT NULL OR (${person('m')} AND coalesce((SELECT n.actor_role FROM messages n WHERE n.conversation_id=m.conversation_id
  AND n.revision>m.revision AND n.created_at>=m.created_at AND n.actor_role<>'system' AND n.erased_at IS NULL AND ${person('n')} ORDER BY n.revision LIMIT 1),'')<>'contact')))`
const joined=' CROSS JOIN conversations c ON c.id=m.conversation_id LEFT JOIN switch_on_turns s ON s.message_id=m.id WHERE '
// Use the same words for comparing, checking a racing write and deciding what can still count.
// In particular a note about an unanswered message is not an answer.
const real=`coalesce((SELECT r.content FROM messages r WHERE r.id=p.reply_id AND r.project_id=?1 AND r.erased_at IS NULL),
 CASE WHEN p.outside='answered' THEN p.outside_text ELSE '' END)`
export const onePairSql=`${pairs(`messages m${joined}m.id=?3`)}, pair AS (SELECT p.*,${real} real FROM pairs p)`

// New comparisons name the native reply (including its absence). Outside edits invalidate them
// in the write. Older rows have no reply identity. A word verdict or money flag without words
// disproves the whole comparison, but a service judgement alone needs no answer.
// A legacy verdict without a service judgement stored the reason as plain text.
const reason=`CASE WHEN json_valid(s.verdict_why) THEN
 CASE WHEN json_type(s.verdict_why,'$.better') IN ('text','null') THEN s.verdict_why END END`
export const turnsSql=`${pairs(`messages m INDEXED BY switch_on_messages${joined}m.created_at>=?3`)},
 turns AS (SELECT p.*,${real}<>'' has_answer,s.verdict,coalesce(s.money,0) money,
  json_extract(${reason},'$.better') better,coalesce(json_extract(${reason},'$.why'),s.verdict_why) verdict_why
 FROM pairs p LEFT JOIN switch_on_turns s ON s.message_id=p.message_id AND s.verdict_of=p.proposed_at
  AND (json_type(${reason},'$.reply_id') IS NULL OR json_extract(${reason},'$.reply_id') IS p.reply_id)
  AND ((s.verdict IS NULL AND s.money=0) OR ${real}<>''))`
