import type {Env} from '../../../platform/env'
import {HTTPException} from 'hono/http-exception'
import type {MailboxRow} from './types'
/** `history` reads chosen folders once. `follow` goes on reading a mailbox that its owner still answers from. Neither can send.
 * `follow` is kept as `history` with a mark, so a version from before it takes the mailbox for one that is neither read nor sent from. */
export type MailboxMode='live'|'history'|'follow'
export function mailboxMode(row:Pick<MailboxRow,'cursor_json'>):MailboxMode{const cursor=row.cursor_json?JSON.parse(row.cursor_json):null;return cursor?.mode!=='history'?'live':cursor.follow?'follow':'history'}
/** What a connection in this mode starts with. Live mail keeps no mode. */
export const modeCursor=(mode:MailboxMode,sent?:string,shared?:boolean)=>mode==='live'?null:JSON.stringify({mode:'history',...(mode==='follow'?{follow:1,...(sent?{sent}:{}),...(shared?{shared:1}:{})}:{})})
/** A Microsoft 365 mailbox that is read under the sign-in of a person it is shared with. */
export const sharedMailbox=(row:Pick<MailboxRow,'cursor_json'>)=>mailboxMode(row)==='follow'&&JSON.parse(row.cursor_json!).shared===1
/** A mailbox that is followed, as SQL on its row. */
export const followedSql=(row:string)=>`json_extract(${row}.cursor_json,'$.follow')=1`
export function requestedMode(value:unknown):MailboxMode{if(value===undefined||value==='live')return 'live';if(value==='history'||value==='follow')return value;throw new HTTPException(400,{message:'Choose live mail, Read only or Import history only'})}
export function requireLiveMailbox(row:MailboxRow){const mode=mailboxMode(row);if(mode==='follow')throw new HTTPException(409,{message:'This mailbox is connected to be read only. It cannot send or receive live mail. Choose Turn on live mail first.'});if(mode==='history')throw new HTTPException(409,{message:'Import history only cannot send or receive live mail. Choose Turn on live mail first.'})}
/** Preserve each existing door's missing/disconnected-mailbox refusal. */
export async function assertLiveMailboxSelection(env:Env,projectId:string,id:string){const row=await env.DB.prepare('SELECT cursor_json FROM mailbox_connections WHERE id=? AND project_id=?').bind(id,projectId).first<MailboxRow>();if(row)requireLiveMailbox(row)}
