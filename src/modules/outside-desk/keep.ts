import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {outsideDoorErasure} from '../../edition/agent-door/outside-desk-erasure'
import {decryptToken} from '../integrations/secrets'
import {askedState} from './own-notes'
import {sameDesk,type DeskRow} from './store'
import {revokeZendesk} from './zendesk-oauth'

import {compactReminder,currentReminder,expireReminders,quietTime} from './reminder-retention'
export {KEEP_DAYS} from './reminder-retention'

/** Quiet cleanup always clears all message text, including the reply
 * itself. Only a confirmed, attributable reminder gets extra time. */
function forgetWords(env:Env,projectId:string,ids:readonly string[],quiet=false){
 const remainder=`json_patch(CASE WHEN json_extract(rests_on,'$.question') IS NOT NULL THEN json_object('question',replace(${askedState()},'stands','ended')) WHEN ${askedState()} IS NOT NULL THEN json_object('asks',json_object('state',replace(${askedState()},'stands','ended'))) ELSE '{}' END,
   json_object('comparison',json_extract(rests_on,'$.comparison')))`
 const compact=quiet?`WHEN w.kind='answer' AND w.content IS NOT NULL AND ${currentReminder}
   THEN coalesce((SELECT ${compactReminder} FROM outside_tickets t
    WHERE t.project_id=w.project_id AND t.id=w.ticket_id AND t.state<>'erased' AND t.customer_hash IS NOT NULL),'{}')`:''
 return env.DB.prepare(`UPDATE outside_writes AS w SET content=NULL,body=NULL,sent_text=NULL,
   rests_on=CASE WHEN NOT json_valid(w.rests_on) THEN '{}' ${compact} ELSE ${remainder} END,
   state=CASE WHEN state IN ('sending','unconfirmed') THEN 'failed' ELSE state END
   WHERE project_id=? AND ticket_id IN (SELECT value FROM json_each(?))`).bind(projectId,JSON.stringify(ids))
}
/** Runs with every ordinary look, also while agents are paused or the desk refuses the key. */
export async function forgetQuiet(env:Env,row:DeskRow,now:number){
 const unread=(row.looked_at??row.connected_at)<=now-quietTime
 const {results}=await env.DB.prepare(`SELECT id FROM outside_tickets WHERE project_id=? AND state<>'erased' AND (?=1 OR quiet_at<=?) LIMIT 20`).bind(row.project_id,Number(unread),now-quietTime).all<{id:string}>(),ids=results.map(({id})=>id)
 const expire=expireReminders(env,row,now)
 if(!ids.length){await expire.run();return false}
 await env.DB.batch([expire,forgetWords(env,row.project_id,ids,!unread),...await outsideDoorErasure(env,row.project_id,ids),
  env.DB.prepare("DELETE FROM outside_tickets WHERE project_id=? AND state<>'erased' AND id IN (SELECT value FROM json_each(?))").bind(row.project_id,JSON.stringify(ids))])
 return true
}
/** Match the address even after quiet cleanup. Leave the same number-only
 * erasure marker, so a later look cannot read the forgotten ticket again. */
export async function forgetPerson(env:Env,projectId:string,emails:readonly string[]){
 const hashes=JSON.stringify(await Promise.all(emails.map(email=>hashToken(email.trim().toLowerCase()))))
 const retained=`project_id=?1 AND content IS NULL AND kind='answer' AND json_valid(rests_on)
   AND json_extract(rests_on,'$.owed_for') IN (SELECT value FROM json_each(?2))`
 const {results}=await env.DB.prepare(`SELECT id FROM outside_tickets WHERE project_id=?1 AND customer_hash IN (SELECT value FROM json_each(?2))
  UNION SELECT ticket_id id FROM outside_writes WHERE ${retained}`).bind(projectId,hashes).all<{id:string}>(),ids=results.map(({id})=>id)
 return {ids,statements:ids.length?[
  env.DB.prepare(`INSERT INTO outside_tickets(id,project_id,number,url,subject,state,stamp,opened_at,seen_at)
   SELECT ticket_id,project_id,number,'','','erased','',0,0 FROM outside_writes WHERE ${retained}
   ON CONFLICT(project_id,number) DO NOTHING`).bind(projectId,hashes),
  forgetWords(env,projectId,ids),
  env.DB.prepare(`UPDATE outside_tickets SET state='erased',subject='',customer_name=NULL,customer_hash=NULL,stamp='',last_public_id=NULL,told_id=NULL,heard_id=NULL,heard_at=NULL,excerpt='',earlier_json='[]',waiting_since=NULL,quiet_at=NULL
   WHERE project_id=? AND id IN (SELECT value FROM json_each(?))`).bind(projectId,JSON.stringify(ids))]:[]}
}

export const FORGET_JOB='outside-desk-forget'
/** Deletes the key and everything kept of that desk at once, then takes the key back in the desk where it can be. The owner's yes to
 * answers there and the requests that wait for one end in the same statement, by a trigger (migration 384). The agent door's
 * copies are found by the tickets' ids and go in jobs of their own, queued first, so that no number of tickets leaves some behind.
 * `recorded` is the entry in the history, written with it. Returns null, and does and records nothing, where that connection is gone already. */
export async function disconnect(env:Env,row:DeskRow,recorded:(guard:{sql:string;params:unknown[]})=>D1PreparedStatement):Promise<'revoked'|'refused'|'unreachable'|'by_hand'|null>{
 const {results}=await env.DB.prepare('SELECT ticket_id id FROM outside_writes WHERE project_id=?1 UNION SELECT id FROM outside_tickets WHERE project_id=?1').bind(row.project_id).all<{id:string}>()
 for(let from=0;from<results.length;from+=100)await env.JOBS.send({type:FORGET_JOB,id:row.project_id,projectId:row.project_id,tickets:results.slice(from,from+100).map(({id})=>id)})
 const {sql:connection,params}=sameDesk(row)
 const [,gone]=await env.DB.batch<{access_ciphertext:string}>([recorded({sql:`EXISTS(SELECT 1 FROM outside_desks WHERE ${connection})`,params}),
  env.DB.prepare(`DELETE FROM outside_desks WHERE ${connection} RETURNING access_ciphertext`).bind(...params)])
 // The key it held at the end. A look may have renewed the one in `row`.
 const sealed=gone!.results[0]?.access_ciphertext
 if(!sealed)return null
 return row.vendor==='zendesk'?revokeZendesk(row.account,await decryptToken(env,row.project_id,sealed)):'by_hand'
}
export async function forgetDoorCopies(env:Env,projectId:string,tickets:readonly string[]){
 const statements=await outsideDoorErasure(env,projectId,tickets)
 if(statements.length)await env.DB.batch(statements)
}
