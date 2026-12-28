import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {outsideDoorErasure} from '../../edition/agent-door/outside-desk-erasure'
import {decryptToken} from '../integrations/secrets'
import {askedState} from './own-notes'
import {sameDesk,type DeskRow} from './store'
import {revokeZendesk} from './zendesk-oauth'

/** Text of an outside ticket goes this long after nobody waits on the company there, or after the desk could last be read. */
export const KEEP_DAYS=7
const keep=KEEP_DAYS*86400000

/** Everything written about these tickets goes: the drafts and answers, what people sent instead, and the copies the agent door
 * keeps of calls and approvals. What stays is that a draft was written and what became of it. */
async function forgetWords(env:Env,projectId:string,ids:readonly string[]){
 return [...await outsideDoorErasure(env,projectId,ids),
  env.DB.prepare(`UPDATE outside_writes SET content=NULL,body=NULL,sent_text=NULL,rests_on=json_patch(CASE WHEN json_extract(rests_on,'$.question') IS NOT NULL THEN json_object('question',replace(${askedState()},'stands','ended')) WHEN ${askedState()} IS NOT NULL THEN json_object('asks',json_object('state',replace(${askedState()},'stands','ended'))) ELSE '{}' END,
   json_object('comparison',json_extract(rests_on,'$.comparison'))),state=CASE WHEN state IN ('sending','unconfirmed') THEN 'failed' ELSE state END
   WHERE project_id=? AND ticket_id IN (SELECT value FROM json_each(?))`).bind(projectId,JSON.stringify(ids))]
}
/** Runs with every look, also while agents are paused or the desk refuses the key. Returns whether there was anything to forget. */
export async function forgetQuiet(env:Env,row:DeskRow,now:number){
 const unread=(row.looked_at??row.connected_at)<now-keep
 const {results}=await env.DB.prepare(`SELECT id FROM outside_tickets WHERE project_id=? AND state<>'erased' AND (?=1 OR quiet_at<?) LIMIT 20`).bind(row.project_id,Number(unread),now-keep).all<{id:string}>(),ids=results.map(({id})=>id)
 if(ids.length)await env.DB.batch([...await forgetWords(env,row.project_id,ids),
  env.DB.prepare('DELETE FROM outside_tickets WHERE project_id=? AND id IN (SELECT value FROM json_each(?))').bind(row.project_id,JSON.stringify(ids))])
 return ids.length>0
}
/** A person who is erased here is forgotten in what was kept of the other desk too. That desk's own record is the company's to
 * erase. Until then their ticket stays open there, so its number is kept, with nothing else, and it is never read again. */
export async function forgetPerson(env:Env,projectId:string,emails:readonly string[]):Promise<D1PreparedStatement[]>{
 const hashes=await Promise.all(emails.map(email=>hashToken(email.trim().toLowerCase())))
 const {results}=await env.DB.prepare('SELECT id FROM outside_tickets WHERE project_id=? AND customer_hash IN (SELECT value FROM json_each(?))').bind(projectId,JSON.stringify(hashes)).all<{id:string}>(),ids=results.map(({id})=>id)
 return ids.length?[...await forgetWords(env,projectId,ids),
  env.DB.prepare(`UPDATE outside_tickets SET state='erased',subject='',customer_name=NULL,customer_hash=NULL,stamp='',last_public_id=NULL,told_id=NULL,heard_id=NULL,heard_at=NULL,excerpt='',earlier_json='[]',waiting_since=NULL,quiet_at=NULL
   WHERE project_id=? AND id IN (SELECT value FROM json_each(?))`).bind(projectId,JSON.stringify(ids))]:[]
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
