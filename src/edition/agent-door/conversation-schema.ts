import {targetId} from './input'

const nullableId={type:['string','null']}
const timestamp={type:'integer',description:'Unix milliseconds.'}
const q={type:'string',maxLength:200,description:'Literal ticket subject substring, using SQLite lower-case matching.'}
export const listInput={
 q,needs_reply:{type:'boolean',description:'Only New or Open tickets whose latest public turn is an unanswered customer message.'},
 limit:{type:'integer',minimum:1,maximum:100,description:'Page size, default 100.'},
 cursor:{type:'string',minLength:1,maxLength:128,description:'Pass next_cursor with the same manager, sponsor, client, scopes, filters and limit. Each call needs current access. Fresh equivalent grants work. On queue_restart_required discard prior pages and restart without cursor.'},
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
 },required:['id','subject','revision','ticket_version','note_count','needs_reply_message_id','needs_reply_message_revision','waiting_since']}},
 next_cursor:{...nullableId,description:'Null at the end of this visible queue. Continue with cursor otherwise.'},
}
export const readInput={
 id:targetId,
 needs_reply_message_id:{...targetId,description:'From conversations.list. Read only that still-waiting message in messages[0], including its content, revision, created_at, author, actor_id and actor_role, even outside the latest 1,000 turns. Includes customer_turn provenance and reporting state, a ticket summary and only public file metadata for this turn. No file access, activity or jobs. Refresh list on not_found.'},
 q:{...q,description:'Optional subject filter to recheck with needs_reply_message_id.'},
}
