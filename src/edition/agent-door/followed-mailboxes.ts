import type {Env} from '../../platform/env'

const states={
 up_to_date:'Everybody who wrote to this mailbox in the last 30 days and still waits is in the list. It is read again every five minutes. Older mail is not looked at.',
 reading:'It is still being read, so more may come. List again in a minute.',
 not_reached:'The mailbox could not be read at the last try. It is tried again every five minutes. Until then an answer given there does not show here.',
 sign_in_ended:'The mailbox no longer accepts the sign-in. Ask the owner or an admin to open Settings, Email, choose the mailbox and connect it again. Until then an answer given there does not show here.',
 disconnected:'The owner disconnected this mailbox. It is not read any more, so an answer given there does not show here.',
}
export const followedMailboxesSchema={type:'array',description:'Only with needs_reply, on its first page: the mailboxes the business still answers from and HappyToHelp only reads. left_out counts mail from programs, such as newsletters and automatic notices, that is not in the list.',
 items:{type:'object',properties:{address:{type:'string'},state:{type:'string',enum:Object.keys(states)},last_read_at:{type:['integer','null'],description:'Unix milliseconds.'},left_out:{type:'integer'},meaning:{type:'string'}},required:['address','state','last_read_at','left_out','meaning'],additionalProperties:false}}

/** How far the list can be trusted for the mailboxes it is read from. */
export async function followedMailboxesSummary(env:Env,projectId:string){
 const {results}=await env.DB.prepare(`SELECT address,last_sync_at last_read_at,coalesce(json_extract(cursor_json,'$.left_out'),0) left_out,
   CASE WHEN status='disconnected' THEN 'disconnected' WHEN status<>'connected' THEN 'sign_in_ended' WHEN error_code IS NOT NULL THEN 'not_reached'
    WHEN json_extract(cursor_json,'$.whole') IS NOT 1 OR json_extract(cursor_json,'$.batch') IS NOT NULL THEN 'reading' ELSE 'up_to_date' END state
  FROM mailbox_connections WHERE project_id=? AND json_extract(cursor_json,'$.mode')='follow' ORDER BY address LIMIT 20`).bind(projectId).all<{address:string;last_read_at:number|null;left_out:number;state:keyof typeof states}>()
 return results.length?{followed_mailboxes:results.map(row=>({...row,meaning:states[row.state]}))}:{}
}
