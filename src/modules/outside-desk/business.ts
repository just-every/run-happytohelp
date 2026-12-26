import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {turnAuthority,turnReporting} from '../integrations/turn-authority'
import {deliverTurn} from '../integrations/turn-relay'
import {waitingSql} from './pending'
import type {DeskRow} from './store'

/** The Business refuses a key with 13 digits in a row, and a hash can hold such a run. That one goes in letters only. The rest
 * stay as they are, so that a turn which got no answer is asked again under the key it had. */
const turnKey=async(name:string)=>{const key=await hashToken(name);return /\d{13}/.test(key)?letters(key):key}
const letters=(key:string)=>key.replace(/\d/g,digit=>'ghijklmnop'[Number(digit)]!)

/** Tells the Business that a customer wrote, the same way as for a ticket kept here: the kind and a meaningless key, nothing else.
 * That is what can start the agent without its asking on a timer. An answer that was lost is asked again under the same key. */
export async function tellBusiness(env:Env,desk:DeskRow,most:number){
 const {results}=await env.DB.prepare(`SELECT id,told_id,last_public_id,opened_at FROM outside_tickets t WHERE project_id=? AND ${waitingSql} AND told_id IS NOT last_public_id ORDER BY waiting_since LIMIT ?`)
  .bind(desk.project_id,most).all<{id:string;told_id:string|null;last_public_id:string;opened_at:number}>()
 if(!results.length)return
 const {url}=turnAuthority(env),on=url!==null&&(await turnReporting(env)).state==='on'
 const told=(await Promise.all(results.map(async row=>{
  if(!on)return row
  const type=row.told_id===null&&row.opened_at>desk.connected_at?'product.ticket_opened':'product.customer_reply'
  return await deliverTurn(env,url!,{event_type:type,event_key:await turnKey(`outside:${row.id}:${row.last_public_id}`)})==='unknown'?null:row
 }))).filter(row=>row!==null)
 if(told.length)await env.DB.batch(told.map(row=>env.DB.prepare('UPDATE outside_tickets SET told_id=? WHERE id=?').bind(row.last_public_id,row.id)))
}

/** Tells the Business that its desk is connected, so that it stops asking for that: which desk it is and a meaningless key, nothing
 * else. Every connection has a key of its own. One that got no answer, or that came while the Business was paused, is reported again
 * under the same key with the next look. Returns how many requests that took. */
export async function tellConnected(env:Env,desk:DeskRow){
 const {url}=turnAuthority(env)
 if(desk.untold_generation===null||!url)return 0
 // Another workspace of this installation is not the Business's.
 const linked=await env.DB.prepare('SELECT 1 FROM h2h_business_project WHERE singleton=1 AND project_id=?').bind(desk.project_id).first()
 if(!linked||(await turnReporting(env)).state!=='on')return 0
 const key=letters(await hashToken(`outside-desk:${desk.project_id}:${desk.connected_at}:${desk.untold_generation}`))
 const answer=await deliverTurn(env,url,{event_type:'product.connected.'+desk.vendor,event_key:key})
 if(answer!=='unknown'&&answer!=='paused')await env.DB.prepare('UPDATE outside_desks SET untold_generation=NULL WHERE project_id=? AND connected_at=? AND untold_generation=?').bind(desk.project_id,desk.connected_at,desk.untold_generation).run()
 return 1
}
