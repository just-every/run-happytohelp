import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {turnAuthority,turnReporting} from '../integrations/turn-authority'
import {deliverTurn} from '../integrations/turn-relay'
import type {DeskRow} from './store'

/** Tells the Business that a customer wrote, the same way as for a ticket kept here: the kind and a meaningless key, nothing else.
 * That is what can start the agent without its asking on a timer. An answer that was lost is asked again under the same key. */
export async function tellBusiness(env:Env,desk:DeskRow,most:number){
 const {results}=await env.DB.prepare(`SELECT id,told_id,last_public_id,opened_at FROM outside_tickets WHERE project_id=? AND state='waiting' AND told_id IS NOT last_public_id ORDER BY waiting_since LIMIT ?`)
  .bind(desk.project_id,most).all<{id:string;told_id:string|null;last_public_id:string;opened_at:number}>()
 if(!results.length)return
 const {url}=turnAuthority(env),on=url!==null&&(await turnReporting(env)).state==='on'
 const told=(await Promise.all(results.map(async row=>{
  if(!on)return row
  const type=row.told_id===null&&row.opened_at>desk.connected_at?'product.ticket_opened':'product.customer_reply'
  return await deliverTurn(env,url!,{event_type:type,event_key:await hashToken(`outside:${row.id}:${row.last_public_id}`)})==='unknown'?null:row
 }))).filter(row=>row!==null)
 if(told.length)await env.DB.batch(told.map(row=>env.DB.prepare('UPDATE outside_tickets SET told_id=? WHERE id=?').bind(row.last_public_id,row.id)))
}
