import {Hono} from 'hono'
import type {AppEnv} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {lookAtNamed,mayLookAtNamed} from './look'
import {announced,announcedCountSql} from './pending'
import type {DeskRow} from './store'

/** Which ticket the desk's message is about: Zendesk's own events carry it as `detail.id`, a rule can send it as `ticket_id`. */
function named(text:string){
 try{const body=JSON.parse(text),id=String(body?.detail?.id??body?.ticket_id??'');return /^\d{1,20}$/.test(id)?id:null}catch{return null}
}
async function bounded(request:Request,limit=65536){
 const reader=request.body?.getReader(),decoder=new TextDecoder();let text='',size=0
 if(reader)for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();return ''}text+=decoder.decode(value,{stream:true})}
 return text
}
/** The desk says that something happened there. The address is the secret, only its hash is kept, and nothing in the message is
 * believed: it can only name a ticket, which is then read from the desk itself. The first name on an empty list starts a look at it. Any
 * more join that list, and are looked at with it or right after, so a flood of messages is never a flood of requests to the desk. */
export const deskHook=new Hono<AppEnv>()
deskHook.post('/hook/:token',async c=>{
 const token=c.req.param('token')
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))return c.notFound()
 const number=named(await bounded(c.req.raw)),now=Date.now(),hash=await hashToken(token)
 const [added,found]=await c.env.DB.batch<DeskRow>([
  c.env.DB.prepare(`UPDATE outside_desks SET named_json=json_insert(named_json,'$[#]',?1) WHERE hook_hash=?2 AND ?1 IS NOT NULL AND ${announcedCountSql}<50
   AND NOT EXISTS(SELECT 1 FROM json_each(named_json) WHERE value=?1) RETURNING project_id,named_json,state,look_error,next_look_at`).bind(number,hash),
  c.env.DB.prepare('UPDATE outside_desks SET hook_seen_at=? WHERE hook_hash=? RETURNING project_id').bind(now,hash)])
 if(!found!.results.length)return c.notFound()
 const row=added!.results[0]
 if(row&&announced(row.named_json).length===1&&mayLookAtNamed(row,now))await lookAtNamed(c.env,row.project_id)
 return c.body(null,204)
})
