import {hashToken} from '../../platform/auth'
import type {Env} from '../../platform/env'
import {readable,type OutsideDesk,type Vendor} from '../../modules/outside-desk/contract'
import {readState} from '../../modules/outside-desk/public-thread'
import {activeSql,sameDesk,type DeskRow} from '../../modules/outside-desk/store'
import {lastPublic} from '../../modules/outside-desk/thread'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {targetId} from './input'
import {excludedPeople,heardId,omitted,waitingSql} from './outside-desk-heard'
import {READ} from './outside-desk-names'
import {connectedDesk,object} from './outside-desk-shared'

export const checkInput={type:'array',maxItems:100,items:object({id:targetId,ticket:targetId}),
 description:'Timer only. Check outside.list event ids with their open.args.id as ticket. An empty array checks the connection. Separate from watch and follow_up.'}
export const checkOutput={type:'array',items:{enum:['waiting','inactive','unknown','deferred']},
 description:'One result per event in order. Inactive rules out a start for this message only. It does not prove a reply or fulfilment. Check unknowns separately. Deferred means the request allowance ran out.'}
interface Wait {id:string;ticket:string}
interface Saved {id:string;number:string;last_public_id:string;customer_hash:string|null}

/** Only current events from this connection. Check eligibility again after the
 * network read, including blocks, erasures and notes written in the meantime. */
async function eligible(env:Env,row:DeskRow,generation:number,waits:Wait[]){
 const recent=Date.now()-7*86400000,same=sameDesk(row)
 const {results:out}=await excludedPeople(env,row.project_id,recent).all<{email:string}>()
 if(!out.length)return new Map<string,Saved>()
 const {results}=await env.DB.prepare(`SELECT t.id,t.number,t.last_public_id,t.customer_hash
  FROM outside_tickets t WHERE ${waitingSql} AND t.id IN (SELECT value FROM json_each(?))
  AND NOT EXISTS(SELECT 1 FROM outside_writes u WHERE u.project_id=t.project_id AND u.ticket_id=t.id AND u.state IN ('sending','unconfirmed'))
  AND ${activeSql('t.project_id')} AND EXISTS(SELECT 1 FROM outside_desks WHERE ${same.sql} AND generation=? AND state='connected' AND look_error IS NULL)`)
  .bind(row.project_id,recent,omitted(out),JSON.stringify(waits.map(w=>w.ticket)),...same.params,generation).all<Saved>()
 return new Map(results.map(t=>[heardId(row,t.number,t.last_public_id),t]))
}

async function check(desk:OutsideDesk,vendor:Vendor,saved:Saved){
 const thread=await readable(()=>desk.read(saved.number,{openOnly:true}))
 if(!thread||thread.ticket.number!==saved.number)return 'unknown'
 const email=thread.customer.email
 if(saved.customer_hash!==(email?await hashToken(email.trim().toLowerCase()):null))return 'unknown'
 const state=readState(vendor,thread)
 if(state==='unknown')return 'unknown'
 if(state!=='waiting')return 'inactive'
 // A later customer message needs its own event, after the next sync.
 return lastPublic(thread)?.id===saved.last_public_id?'waiting':'unknown'
}

/** A read, never a sync. No ticket words, people, rules or private references
 * travel back to the timer. Leave room for a whole thread and for other users. */
export async function checkWaits(env:Env,ctx:ToolContext,row:DeskRow,waits:Wait[]){
 if(!ctx.scopes.includes(READ)||!ctx.scopes.includes('events:read'))throw new ToolRefusal('insufficient_scope')
 if(!waits.length||row.state!=='connected'||row.look_error)return []
 const before=await eligible(env,row,row.generation,waits),checked=new Map<string,string>()
 const candidates=waits.filter(({id,ticket})=>before.get(id)?.id===ticket)
 if(!candidates.length)return waits.map(()=>'unknown')
 const desk=await connectedDesk(env,row),same=sameDesk(row)
 // Do not open the next ticket after a pause, a change of desk or erasure
 // while reading the previous one. A request in flight can still finish.
 const continuing=env.DB.prepare(`SELECT (${activeSql('d.project_id')}) active,EXISTS(
  SELECT 1 FROM outside_tickets t WHERE t.project_id=d.project_id AND t.id=? AND t.state='waiting' AND t.last_public_id=?) visible
  FROM outside_desks d WHERE ${same.sql} AND generation=? AND state='connected' AND look_error IS NULL`)
 for(const {id,ticket} of candidates){
  if(checked.has(id))continue
  if(checked.size>=20||desk.spent()+desk.dear>40||desk.left()<=.5)break
  const saved=before.get(id)!
  if(checked.size){
   const live=await continuing.bind(ticket,saved.last_public_id,...same.params,desk.generation).first<{active:number;visible:number}>()
   if(!live)throw new ToolRefusal('native_evidence_changed')
   if(!live.active)throw new ToolRefusal('agents_paused')
   if(!live.visible){checked.set(id,'unknown');continue}
  }
  checked.set(id,await check(desk,row.vendor,saved))
 }
 const after=await eligible(env,row,desk.generation,waits)
 return waits.map(({id,ticket})=>{
  const saved=after.get(id),was=before.get(id)
  if(!saved||saved.id!==ticket||!was||was.id!==ticket||saved.customer_hash!==was.customer_hash)return 'unknown'
  return checked.get(id)??'deferred'
 })
}
