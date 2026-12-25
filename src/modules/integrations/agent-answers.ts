import {businessStoppedSql} from '../../platform/business-ask'
import {agentAnswerHours,agentLookHours} from './agent-answer-rule'
import {mailNotSentSql} from './message-mail-status'

/** Unread mail while an agent answers customers. A teammate hears at once about what is theirs, and about a
 * conversation the agent looks after only when nobody opened it in time or the customer has waited (agent-answer-rule.ts). */

const reply="'happytohelp.conversations.reply'"
/** The door keeps its times as text. `seconds` is Unix time. */
const iso=(seconds:string)=>`strftime('%Y-%m-%dT%H:%M:%fZ',${seconds},'unixepoch')`
const waitingReply=(a:string)=>`${a}.state='pending' AND json_extract(${a}.saved,'$.tool')=${reply} AND json_extract(${a}.saved,'$.expires_at')>${iso('unixepoch()')}`
/** The door records every call, also a refused one, which showed the agent nothing. */
const ranHere=(row:string)=>`json_extract(${row},'$.outcome')='done' AND json_extract(${row},'$.tool') GLOB 'happytohelp.conversations.*'`

// `c` is the conversation in every fragment below.

/** The agent `id` has standing access and answers customers here: it has replied to one, however long ago, or its reply
 * waits for a yes. One that only reads and drafts answers nobody. A lapsed policy lease is no withdrawal: it returns by itself.
 * The operations are read in order of ticket id, so among 5000 of them one that answers customers shows itself. */
const answering=(id:string)=>`EXISTS(SELECT 1 FROM agent_door_agents g JOIN agent_door_state door ON door.id=1
 JOIN memberships sponsor ON sponsor.project_id=c.project_id AND sponsor.user_id=g.sponsor
 WHERE g.id=${id} AND g.revoked=0 AND door.local_paused=0 AND json_extract(door.envelope,'$.paused') IS NOT 1
 AND NOT ${businessStoppedSql}
 AND NOT EXISTS(SELECT 1 FROM json_each(door.envelope,'$.revoked.agents') WHERE value=g.id)
 AND NOT EXISTS(SELECT 1 FROM json_each(door.envelope,'$.revoked.consents') WHERE value=(
  SELECT json_extract(used.row,'$.consent') FROM agent_door_audit used WHERE used.agent=g.id ORDER BY used.sequence DESC LIMIT 1))
 AND (EXISTS(SELECT 1 FROM (SELECT tool,agent_id FROM h2h_agent_operations WHERE project_id=c.project_id AND target_type='conversation' LIMIT 5000)
   WHERE tool=${reply} AND agent_id=g.id)
  OR EXISTS(SELECT 1 FROM agent_door_approvals held CROSS JOIN conversations asked ON asked.id=json_extract(held.saved,'$.args.id') AND asked.project_id=c.project_id
   WHERE ${waitingReply('held')} AND json_extract(held.saved,'$.principal.agent.id')=g.id)))`

/** Such an agent still comes by: among its last 200 calls, one on conversations ran within the week. */
const agentComesBy=`EXISTS(SELECT 1 FROM agent_door_agents near WHERE EXISTS(SELECT 1 FROM
  (SELECT at,row FROM agent_door_audit WHERE agent=near.id ORDER BY sequence DESC LIMIT 200) came
  WHERE came.at>=${iso('unixepoch()-7*86400')} AND ${ranHere('came.row')}) AND ${answering('near.id')})`

/** Such an agent has opened this conversation since `at` (milliseconds), or has worked on it, or its reply from then waits for
 * a yes. A list does not count: the door does not record what it asked for, so it proves nothing about one ticket. The usage
 * table is the one with an index on time. */
const openedSinceSql=(at:string)=>`(EXISTS(SELECT 1 FROM agent_door_usage used CROSS JOIN agent_door_audit seen ON seen.id=used.decision_id
  WHERE used.at>=${at} AND (${ranHere('seen.row')} AND json_extract(seen.row,'$.resource.id')=c.id
   OR json_extract(seen.row,'$.outcome')='done' AND json_extract(seen.row,'$.resource')='happytohelp://projects/'||c.project_id||'/conversations/'||c.id)
  AND ${answering('seen.agent')})
 OR EXISTS(SELECT 1 FROM agent_door_approvals held JOIN agent_door_audit asked ON asked.id=json_extract(held.saved,'$.decision_id')
  WHERE ${waitingReply('held')} AND json_extract(held.saved,'$.args.id')=c.id AND asked.at>=${iso(at+'/1000.0')}))`

/** An agent's reply assigns the ticket to its sponsor. That hands nothing over: a later assignment,
 * the agent's own call to assign it, or a person's reply does, from the customer's next message on. */
const keptByAgent=`EXISTS(SELECT 1 FROM (SELECT e.id,e.created_at FROM context_tracked_events e
  WHERE e.project_id=c.project_id AND e.subject_id=c.contact_id AND e.local_id>='assignment:' AND e.local_id<'assignment;'
  AND json_extract(e.payload,'$.conversation_id')=c.id ORDER BY e.created_at DESC,e.rowid DESC LIMIT 1) last
 JOIN messages answer ON 'message:'||answer.id=last.id AND answer.id=substr(last.id,9) AND answer.actor_id=c.assigned_to
 JOIN message_authorship author ON author.message_id=answer.id AND author.source_kind='business-agent'
 WHERE NOT EXISTS(SELECT 1 FROM h2h_agent_operations handed WHERE handed.project_id=c.project_id AND handed.target_type='conversation'
  AND handed.target_id=c.id AND handed.at>=last.created_at AND handed.tool='happytohelp.conversations.assign')
 AND NOT EXISTS(SELECT 1 FROM messages staff LEFT JOIN message_authorship wrote ON wrote.message_id=staff.id
  WHERE staff.conversation_id=c.id AND staff.revision>answer.revision AND staff.actor_role NOT IN ('contact','system','ai')
  AND wrote.source_kind IS NOT 'business-agent'
  AND staff.revision<(SELECT max(next.revision) FROM messages next WHERE next.conversation_id=c.id AND next.actor_role='contact')))`

export const withAgentSql=`(${agentComesBy} AND (c.assigned_to IS NULL OR ${keptByAgent}))`

/** A later answer to activity row or message `a` went out to the customer. An answer whose email failed leaves them waiting. */
export const laterAnswerSql=(a:string,author='')=>`EXISTS(SELECT 1 FROM messages later ${author} WHERE later.project_id=${a}.project_id
  AND later.conversation_id=${a}.conversation_id AND later.revision>${a}.revision AND later.actor_role NOT IN ('contact','system') AND NOT ${mailNotSentSql('later.id')})`
const machineSql=(a:string)=>`EXISTS(SELECT 1 FROM messages asked JOIN inbound_emails ie ON ie.project_id=asked.project_id AND ie.conversation_id=asked.conversation_id AND (ie.message_id=asked.id OR ie.local_id=asked.local_id)
  WHERE asked.id=${a}.message_id AND ie.automatic=1)`

/** Nobody waits on activity row `a`, whoever would be mailed: a connected agent's answer went out, or a machine wrote. */
export const settledSql=(a:string)=>`(${laterAnswerSql(a,"JOIN message_authorship author ON author.message_id=later.id AND author.source_kind='business-agent'")} OR ${machineSql(a)})`
/** The same with anybody's answer: what counts for a conversation the agent looks after. */
export const answeredSql=(a:string)=>`(${laterAnswerSql(a)} OR ${machineSql(a)})`

/** Whether unread activity may be settled now. `now` is a SQL expression. Each message has its own time: opened or not. */
export const activityReadySql=(now:string)=>`(c.resolved_at IS NOT NULL OR NOT ${withAgentSql}
 OR coalesce((SELECT min(wrote.created_at+CASE WHEN ${openedSinceSql('wrote.created_at')} THEN ${agentAnswerHours*3600000} ELSE ${agentLookHours*3600000} END)
  FROM operator_notification_activity w JOIN messages wrote ON wrote.id=w.message_id
  WHERE w.batch_id IS NULL AND w.conversation_id=c.id AND NOT ${answeredSql('w')}),0)<=${now})`

/** Why a mail about batch `batch` comes while an agent looks after the conversation. Null without one. */
export const agentWaitSql=(batch:string)=>`CASE WHEN ${withAgentSql} THEN (SELECT CASE WHEN ${openedSinceSql('wrote.created_at')} THEN 'unanswered' ELSE 'unopened' END
  FROM operator_notification_activity w JOIN messages wrote ON wrote.id=w.message_id WHERE w.batch_id=${batch} AND w.conversation_id=c.id AND NOT ${answeredSql('w')}
  ORDER BY w.revision DESC LIMIT 1) END`

/** The person already had a mail about an earlier message of this same wait. */
export const mailedInWaitSql=(a:string,user:string)=>`EXISTS(SELECT 1 FROM messages earlier
 JOIN operator_notification_activity before ON before.message_id=earlier.id AND before.batch_id<>${a}.batch_id
 JOIN operator_notifications sent ON sent.id='unread:'||before.batch_id||':'||${user}
 WHERE earlier.conversation_id=c.id AND earlier.revision<${a}.revision AND NOT ${answeredSql('before')}
 AND (sent.state='pending' OR EXISTS(SELECT 1 FROM email_deliveries mail WHERE mail.id=sent.id AND mail.state<>'failed')))`

/** An agent's answer that waits for a yes, and whether `user` may give it. It answers the conversation as it stands now, or
 * is marked with ask_owner, whose yes counts however far the conversation has gone on. */
export const waitingAnswerSql=(user:string)=>`CASE WHEN ${withAgentSql} THEN (SELECT json_object('id',held.id,
  'mine',json_extract(held.saved,'$.principal.person.id')=${user} OR EXISTS(SELECT 1 FROM h2h_business_project link WHERE link.project_id=c.project_id AND link.owner_user_id=${user}))
 FROM agent_door_approvals held WHERE ${waitingReply('held')} AND json_extract(held.saved,'$.args.id')=c.id
 AND (json_extract(held.saved,'$.args.revision')=c.revision OR json_type(held.saved,'$.args.ask_owner') IS NOT NULL) ORDER BY held.rowid DESC LIMIT 1) END`
