import {targetId} from './input'

export const mailStopFilters=['requester_changed'] as const
export const stoppedReplyLimit=20

const nullableId={type:['string','null']}
const timestamp={type:'integer',description:'Unix milliseconds.'}
const q={type:'string',maxLength:200,description:'Literal ticket subject substring, using SQLite lower-case matching.'}
export const listInput={
 q,needs_reply:{type:'boolean',description:'Only New or Open tickets whose latest public turn is an unanswered customer message.'},
 mail_stopped:{type:'string',enum:[...mailStopFilters],description:'requester_changed: only tickets, in any status, with a published staff reply whose email claim stopped after a recorded requester change. Historical mail evidence only. It never permits sending, reopening, retargeting or retrying, and says nothing about reading or whether the customer still needs an answer. Read each reply exactly for its email_status.requester_copy. Combine with needs_reply to require both.'},
 limit:{type:'integer',minimum:1,maximum:100,description:'Page size, default 100.'},
 cursor:{type:'string',minLength:1,maxLength:128,description:'Pass next_cursor with the same manager, sponsor, client, scopes, filters and limit. Each call needs current access. Fresh equivalent grants work. On queue_restart_required discard prior pages and restart without cursor.'},
 stopped_replies_cursor:{type:'string',minLength:1,maxLength:512,description:'From a row\'s stopped_replies_cursor, with mail_stopped and nothing else. Returns only that ticket\'s row, with its next older stopped_replies, the current stopped_reply_count and the next stopped_replies_cursor, null at the last. Replies newer than the first page are not repeated: list again to see them. Needs current access to the ticket. not_found once the ticket is hidden or no longer qualifies. On queue_restart_required list again.'},
}
export const listOutput={
 conversations:{type:'array',maxItems:100,items:{type:'object',properties:{
  id:targetId,subject:{type:'string'},revision:{type:'integer'},ticket_version:{type:'integer'},note_count:{type:'integer'},
  created_at:timestamp,updated_at:timestamp,last_message_id:nullableId,status:{type:'string'},priority:{type:'string'},channel:{type:'string'},
  assigned_to:{...nullableId,description:'Current assignee.'},requester_id:{...nullableId,description:'Current requester. Neither authorship nor a delivery address.'},
  needs_reply_message_id:{...nullableId,description:'Pass with id to happytohelp.conversations.read for the exact current inbound turn.'},
  needs_reply_message_revision:{type:['integer','null'],description:'Inbound revision, independent of the ticket frontier.'},
  reply_state:{type:'string',enum:['unanswered','answered','unknown'],description:'Public staff response after latest inbound in complete native history. Independent of ticket status and delivery. Gaps leave this unknown.'},
  latest_inbound_at:{type:['integer','null'],description:'Latest customer turn in complete history, Unix milliseconds.'},
  continuous_wait_since:{type:['integer','null'],description:'First continuously unanswered inbound after the last staff response, Unix milliseconds. Null if answered or unknown.'},
  waiting_since:{type:['integer','null'],description:'Creation time of that message in Unix milliseconds, null when no reply is due.'},
 stopped_replies:{type:'array',maxItems:stoppedReplyLimit,description:'Only with mail_stopped. Newest affected replies first, at most 20 per page. Pass message_id as stopped_message_id with id to happytohelp.conversations.read for that exact reply.',items:{type:'object',properties:{
  message_id:targetId,message_revision:{type:'integer'},created_at:timestamp,
  stopped_at:{...timestamp,description:'First stopped email claim for this reply, Unix milliseconds.'},
  requester_changed_at:{...timestamp,description:'First recorded requester change away from the requester at publication, between the reply and the stop, Unix milliseconds.'},
 },required:['message_id','message_revision','created_at','stopped_at','requester_changed_at'],additionalProperties:false}},
 stopped_reply_count:{type:'integer',description:'Only with mail_stopped. All affected replies on this ticket now.'},
 stopped_replies_cursor:{type:['string','null'],maxLength:512,description:'Only with mail_stopped. Pass as stopped_replies_cursor with mail_stopped for this ticket\'s next older stopped replies. Null when none remain.'},
 },required:['id','subject','revision','ticket_version','note_count','needs_reply_message_id','needs_reply_message_revision','waiting_since']}},
 next_cursor:{...nullableId,description:'Null at the end of this visible queue. Continue with cursor otherwise.'},
}
export const readInput={
 id:targetId,
 needs_reply_message_id:{...targetId,description:'From conversations.list. Read only that still-waiting message in messages[0], including its content, revision, created_at, author, actor_id and actor_role, even outside the latest 1,000 turns. Includes customer_turn provenance and reporting state, a ticket summary and only public file metadata for this turn. No file access, activity or jobs. Refresh list on not_found.'},
 q:{...q,description:'Optional subject filter to recheck with needs_reply_message_id.'},
 stopped_message_id:{...targetId,description:'From stopped_replies in conversations.list with mail_stopped. Read only that published reply in messages[0], with content, revision, author, email_status (including requester_copy for the requester it was published for) and mail_stopped, even outside the latest 1,000 turns, plus a ticket summary with the current requester. No files, activity or jobs. not_found once it is erased, hidden or no longer qualifies.'},
}
