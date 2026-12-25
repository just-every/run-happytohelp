import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../../../platform/env'
import type {MailboxRow} from '../types'
import {followedSql} from '../mode'

/** Whether a mailbox that is only read also brings in what was answered there. It is off until somebody who runs the
 * workspace asks for it: until then no word of an answered mail is copied. Turned on, the days looked at are read again from the start. */
export async function bringAnswered(env:Env,row:MailboxRow,on:boolean,audit:D1PreparedStatement){
 // A look under way writes back what it knew when it began, so the choice waits for its end.
 const changed=await env.DB.prepare(`UPDATE mailbox_connections AS m SET cursor_json=${on?"json_set(json_remove(cursor_json,'$.seen','$.batch.seen'),'$.answered',1,'$.whole',json('false'))":"json_remove(cursor_json,'$.answered')"},updated_at=?
  WHERE id=? AND project_id=? AND status='connected' AND ${followedSql('m')} AND (sync_lock_until IS NULL OR sync_lock_until<?)`).bind(Date.now(),row.id,row.project_id,Date.now()).run()
 if(!changed.meta.changes)throw new HTTPException(409,{message:'This mailbox is being read just now, or it is not connected to be read only. Try again in a minute.'})
 await audit.run()
}
