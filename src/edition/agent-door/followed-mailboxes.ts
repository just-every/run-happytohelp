import type {Env} from '../../platform/env'

const states={
 up_to_date:'Everybody who wrote to this mailbox in the last 30 days and still waits is in the list. It is read again every five minutes. Older mail is not looked at.',
 newest_only:'More mail arrived here in the last 30 days than is read at once, so only the newest messages are looked at. Whoever wrote before them may be missing from the list. Ask the people who answer in this mailbox to look at its oldest messages.',
 reading:'It is still being read, so more may come. List again in a minute.',
 not_reached:'The mailbox could not be read at the last try. It is tried again every five minutes. Until then an answer given there does not show here.',
 sign_in_ended:'The mailbox no longer accepts the sign-in. Ask the owner or an admin to open Settings, Email, choose the mailbox and connect it again. Until then an answer given there does not show here.',
 disconnected:'The owner disconnected this mailbox. It is not read any more, so an answer given there does not show here.',
}
export const followedMailboxesSchema={type:'array',description:'Only with needs_reply, on its first page: the mailboxes the business still answers from and HappyToHelp only reads. left_out counts mail from programs, such as newsletters and automatic notices, that is not in the list.',
 items:{type:'object',properties:{address:{type:'string'},state:{type:'string',enum:Object.keys(states)},last_read_at:{type:['integer','null'],description:'Unix milliseconds.'},left_out:{type:'integer'},answered_mail:{type:'boolean',description:'Whether mail the business has already answered comes in too, as solved tickets: that of the last 30 days, and all from then on. While it is false, you do not know how the same question was answered before. The owner or an admin can turn it on under Settings, Email.'},refused:{type:'integer',description:'Only when there are any: messages that could not be brought in. The owner sees why under Move in. Somebody may wait in one of them.'},meaning:{type:'string'}},required:['address','state','last_read_at','left_out','answered_mail','meaning'],additionalProperties:false}}

/** How far the list can be trusted for the mailboxes it is read from. */
export async function followedMailboxesSummary(env:Env,projectId:string){
 const {results}=await env.DB.prepare(`SELECT address,last_sync_at last_read_at,coalesce(json_extract(cursor_json,'$.left_out'),0) left_out,json_extract(cursor_json,'$.answered') IS NOT NULL answered_mail,coalesce(json_array_length(cursor_json,'$.refused'),0) refused,
   CASE WHEN status='disconnected' THEN 'disconnected' WHEN status<>'connected' THEN 'sign_in_ended' WHEN error_code IS NOT NULL THEN 'not_reached'
    WHEN json_extract(cursor_json,'$.whole') IS NOT 1 OR json_extract(cursor_json,'$.batch') IS NOT NULL THEN 'reading' WHEN json_extract(cursor_json,'$.cut')=1 THEN 'newest_only' ELSE 'up_to_date' END state
  FROM mailbox_connections WHERE project_id=? AND json_extract(cursor_json,'$.follow')=1 ORDER BY address LIMIT 20`).bind(projectId).all<{address:string;last_read_at:number|null;left_out:number;answered_mail:number;refused:number;state:keyof typeof states}>()
 return results.length?{followed_mailboxes:results.map(({refused,answered_mail,...row})=>({...row,answered_mail:!!answered_mail,...(refused?{refused}:{}),meaning:states[row.state]}))}:{}
}
