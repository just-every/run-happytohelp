import type {Env} from '../../../../platform/env'
import {followedSql} from '../mode'
import {getMailbox} from '../store'
import {erased,heldHere,keys,openHere} from './records'
import {lookSince,readerOf,type FollowCursor} from './sync'

/** Whether a ticket is as its mailbox has it at this moment, asked before something is written on it. `moved`: there is a
 * message that is not here yet, or the exchange was answered or left the inbox. The next look, which then comes within a
 * minute, brings that in. `unread`: the mailbox did not answer, and the next look keeps the reason. Null when the ticket is in no mailbox that is followed. */
export async function mailboxNow(env:Env,projectId:string,ticketId:string):Promise<'same'|'moved'|'unread'|null>{
 const found=await env.DB.prepare(`SELECT m.id FROM move_in_conversations desk CROSS JOIN move_in_origins origin ON origin.project_id=desk.project_id AND origin.target_kind='conversation' AND origin.target_id=desk.conversation_id
  CROSS JOIN mailbox_connections m ON m.project_id=desk.project_id AND m.address=json_extract(origin.source_json,'$.mailbox') AND m.status='connected' AND ${followedSql('m')}
  WHERE desk.conversation_id=? AND desk.project_id=? AND desk.vendor='mailbox' AND desk.source_state<>'closed' LIMIT 1`).bind(ticketId,projectId).first<{id:string}>()
 if(!found)return null
 const row=await getMailbox(env,projectId,found.id),cursor=JSON.parse(row.cursor_json??'{}') as FollowCursor,now=Date.now()
 if((cursor.pause??0)>now)return 'unread'
 let moved=false
 try{
  const since=await lookSince(env,row,now),look=await (await readerOf(env,row,cursor)).look(cursor.seen,since)
  if(!look)return 'same'
  const key=keys(row),held=await heldHere(env,projectId,look.threads,key),refused=new Set(cursor.refused),here=look.threads.filter(thread=>held.of(thread)?.conversation===ticketId)
  // What a look leaves out for good, because somebody in it was erased here, holds nothing up.
  const gone=await erased(env,projectId,here.flatMap(({mails})=>mails)),kept=here.filter(({mails})=>!mails.some(mail=>!mail.ours&&gone.has(mail.from!.email)))
  moved=kept.some(({mails})=>mails.some(mail=>!held.messages.has(key(mail.id))&&!refused.has(key(mail.id))))
   ||kept.length>0&&held.of(kept[0]!)!.open&&!kept.some(({waits})=>waits)
   ||!!look.whole&&!here.length&&(await openHere(env,row,since)).some(open=>open.conversation===ticketId)
 }catch{return 'unread'}
 if(!moved)return 'same'
 await env.DB.prepare(`UPDATE mailbox_connections AS m SET cursor_json=json_set(cursor_json,'$.whole',json('false')) WHERE id=? AND project_id=? AND ${followedSql('m')}`).bind(row.id,projectId).run()
 return 'moved'
}
