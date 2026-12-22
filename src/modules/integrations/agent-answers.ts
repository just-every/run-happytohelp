import {mailNotSentSql} from './message-mail-status'

/** Unread mail while an agent answers customers. A teammate hears at once about what is theirs,
 * and about a conversation the agent looks after only when a customer has waited this long.
 * Eight hours leave room for an agent that looks in a few times a day and for the owner's own yes. */
export const agentAnswerHours=8
export const agentAnswerRule=`While an AI agent answers customers, this email comes only when a message has waited ${agentAnswerHours} hours without an answer.`

const reply="'happytohelp.conversations.reply'"
const week=7*24*3600000
const iso=(shift='')=>`strftime('%Y-%m-%dT%H:%M:%fZ','now'${shift})`
const waitingReply=(a:string)=>`${a}.state='pending' AND json_extract(${a}.saved,'$.tool')=${reply} AND json_extract(${a}.saved,'$.expires_at')>${iso()}`

// `c` is the conversation in every fragment below.

/** An agent with standing access replied here in the last week, or wrote a reply that waits for a yes.
 * Reading, drafting and articles do not count. A lapsed policy lease is no withdrawal: it returns by itself. */
const agentAtWork=`EXISTS(SELECT 1 FROM agent_door_agents g JOIN agent_door_state door ON door.id=1
 JOIN memberships sponsor ON sponsor.project_id=c.project_id AND sponsor.user_id=g.sponsor
 WHERE g.revoked=0 AND door.local_paused=0 AND json_extract(door.envelope,'$.paused') IS NOT 1
 AND NOT EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=1)
 AND NOT EXISTS(SELECT 1 FROM json_each(door.envelope,'$.revoked.agents') WHERE value=g.id)
 AND NOT EXISTS(SELECT 1 FROM json_each(door.envelope,'$.revoked.consents') WHERE value=(
  SELECT json_extract(used.row,'$.consent') FROM agent_door_audit used WHERE used.agent=g.id ORDER BY used.sequence DESC LIMIT 1))
 AND (EXISTS(SELECT 1 FROM conversations recent JOIN h2h_agent_operations op ON op.project_id=recent.project_id
   AND op.target_type='conversation' AND op.target_id=recent.id AND op.at>=unixepoch()*1000-${week}
   WHERE recent.project_id=c.project_id AND recent.updated_at>=unixepoch()*1000-${week} AND op.tool=${reply} AND op.agent_id=g.id)
  OR EXISTS(SELECT 1 FROM agent_door_approvals held JOIN conversations asked ON asked.id=json_extract(held.saved,'$.args.id') AND asked.project_id=c.project_id
   JOIN agent_door_audit opened ON opened.id=json_extract(held.saved,'$.decision_id') AND opened.at>=${iso(",'-7 days'")}
   WHERE ${waitingReply('held')} AND json_extract(held.saved,'$.principal.agent.id')=g.id)))`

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

export const withAgentSql=`(${agentAtWork} AND (c.assigned_to IS NULL OR ${keptByAgent}))`

/** A later answer to activity row `a` went out to the customer. An answer whose email failed leaves them waiting. */
const laterAnswerSql=(a:string,author='')=>`EXISTS(SELECT 1 FROM messages later ${author} WHERE later.project_id=${a}.project_id
  AND later.conversation_id=${a}.conversation_id AND later.revision>${a}.revision AND later.actor_role NOT IN ('contact','system') AND NOT ${mailNotSentSql('later.id')})`
const machineSql=(a:string)=>`EXISTS(SELECT 1 FROM messages asked JOIN inbound_emails ie ON ie.project_id=asked.project_id AND ie.conversation_id=asked.conversation_id AND (ie.message_id=asked.id OR ie.local_id=asked.local_id)
  WHERE asked.id=${a}.message_id AND ie.automatic=1)`

/** Nobody waits on activity row `a`, whoever would be mailed: a connected agent's answer went out, or a machine wrote. */
export const settledSql=(a:string)=>`(${laterAnswerSql(a,"JOIN message_authorship author ON author.message_id=later.id AND author.source_kind='business-agent'")} OR ${machineSql(a)})`
/** The same with anybody's answer: what counts for a conversation the agent looks after. */
export const answeredSql=(a:string)=>`(${laterAnswerSql(a)} OR ${machineSql(a)})`

/** Whether unread activity may be settled now. `now` is a SQL expression. */
export const activityReadySql=(now:string)=>`(c.resolved_at IS NOT NULL OR NOT ${withAgentSql}
 OR coalesce((SELECT min(asked.created_at) FROM operator_notification_activity w JOIN messages asked ON asked.id=w.message_id
  WHERE w.batch_id IS NULL AND w.conversation_id=c.id AND NOT ${answeredSql('w')}),0)<=${now}-${agentAnswerHours*3600000})`

/** The person already had a mail about an earlier message of this same wait. */
export const mailedInWaitSql=(a:string,user:string)=>`EXISTS(SELECT 1 FROM messages earlier
 JOIN operator_notification_activity before ON before.message_id=earlier.id AND before.batch_id<>${a}.batch_id
 JOIN operator_notifications sent ON sent.id='unread:'||before.batch_id||':'||${user}
 WHERE earlier.conversation_id=c.id AND earlier.revision<${a}.revision AND NOT ${answeredSql('before')}
 AND (sent.state='pending' OR EXISTS(SELECT 1 FROM email_deliveries mail WHERE mail.id=sent.id AND mail.state<>'failed')))`

/** An agent's answer to the conversation as it stands now that waits for a yes, and whether `user` may give it. */
export const waitingAnswerSql=(user:string)=>`CASE WHEN ${withAgentSql} THEN (SELECT json_object('id',held.id,
  'mine',json_extract(held.saved,'$.principal.person.id')=${user} OR EXISTS(SELECT 1 FROM h2h_business_project link WHERE link.project_id=c.project_id AND link.owner_user_id=${user}))
 FROM agent_door_approvals held WHERE ${waitingReply('held')} AND json_extract(held.saved,'$.args.id')=c.id
 AND json_extract(held.saved,'$.args.revision')=c.revision ORDER BY held.rowid DESC LIMIT 1) END`
