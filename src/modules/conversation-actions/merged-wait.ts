import {overtakenBySql,refusedMessageSql} from '../conversations/unanswered'

/** Merging answers nobody. A question that waited on a merged ticket waits on the surviving one, by the rule that
 * keeps it from being solved (conversations/unanswered.ts), in the queue, the page and the response targets. */

const human=(m:string)=>`NOT EXISTS(SELECT 1 FROM inbound_emails mail WHERE mail.project_id=${m}.project_id AND mail.conversation_id=${m}.conversation_id AND mail.automatic=1 AND (mail.message_id=${m}.id OR mail.local_id=${m}.local_id))`
/** The first customer message on a merged ticket, `source`, since its last public answer or solving. */
const askedSql=`(SELECT q.id FROM messages q WHERE q.conversation_id=source.id AND q.project_id=source.project_id AND q.actor_role='contact' AND q.erased_at IS NULL AND ${human('q')}
 AND q.id IS NOT ${refusedMessageSql('source')}
 AND q.revision>max(coalesce((SELECT r.revision FROM messages r WHERE r.conversation_id=source.id AND r.project_id=source.project_id AND r.actor_role NOT IN ('contact','system') AND ${overtakenBySql('r')} IS NULL ORDER BY r.revision DESC LIMIT 1),0),
  coalesce((SELECT max(done.resolved_revision) FROM conversation_resolutions done WHERE done.conversation_id=source.id),0))
 ORDER BY q.revision LIMIT 1)`
/** `source`, merged into `c`, with the question it brought along as `asked`. */
const broughtSql=(c:string)=>`conversation_merges joined CROSS JOIN conversations source ON source.id=joined.source_id AND source.project_id=joined.project_id AND source.resolved_at IS NULL
 CROSS JOIN messages asked ON asked.id=${askedSql} WHERE joined.project_id=${c}.project_id AND joined.target_id=${c}.id AND joined.undone_at IS NULL`
/** A reply on the surviving ticket goes to its own people. */
const reachedSql=(c:string)=>`(source.contact_id=${c}.contact_id OR EXISTS(SELECT 1 FROM conversation_participants person WHERE person.conversation_id=${c}.id AND person.contact_id=source.contact_id))`

/** The longest waiting merged question on ticket `c`, as JSON, or null. A public reply there after the merge ends it
 * for the customers it reaches, and solving the ticket settles it for all. */
export const mergedWaitSql=(c='c')=>`(SELECT json_object('ticket_id',source.id,'message_id',asked.id,'since',asked.created_at,'reached',${reachedSql(c)})
 FROM ${broughtSql(c)}
 AND NOT (${reachedSql(c)} AND EXISTS(SELECT 1 FROM messages reply WHERE reply.conversation_id=${c}.id AND reply.project_id=${c}.project_id AND reply.revision>joined.target_revision AND reply.actor_role NOT IN ('contact','system')
  AND ${overtakenBySql('reply')} IS NULL))
 AND NOT EXISTS(SELECT 1 FROM conversation_resolutions done WHERE done.conversation_id=${c}.id AND (done.resolved_revision>joined.target_revision OR done.resolved_revision=joined.target_revision AND done.resolved_at>=joined.created_at))
 ORDER BY asked.created_at,asked.id LIMIT 1)`
export interface MergedWait {ticket_id:string;message_id:string;since:number;reached:0|1}

/** Surviving tickets that are not New or Open, so no queue of open work starts from them. The merged tickets are
 * themselves still open rows, and only those are read. Takes the project. */
export const mergedCandidatesSql=`SELECT DISTINCT joined.target_id FROM conversations source INDEXED BY ticket_status_queue
 CROSS JOIN conversation_merges joined ON joined.project_id=source.project_id AND joined.source_id=source.id AND joined.undone_at IS NULL
 CROSS JOIN conversations c ON c.id=joined.target_id AND c.project_id=joined.project_id
 WHERE source.project_id=? AND source.status_category IN ('new','open') AND source.resolved_at IS NULL AND NOT (c.status_category IN ('new','open') AND c.resolved_at IS NULL)`

/** Every question that merges brought to the tickets `keys` ([[project,id]…], ?1), answered since or not. For the response targets. */
export const mergedQuestionsSql=`SELECT c.id conversation_id,asked.created_at asked_at,joined.created_at merged_at
 FROM json_each(?1) page CROSS JOIN conversations c ON c.id=page.value->>1 AND c.project_id=page.value->>0 CROSS JOIN ${broughtSql('c')} AND ${reachedSql('c')}`
