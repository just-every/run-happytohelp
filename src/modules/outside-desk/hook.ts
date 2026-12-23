import {Hono} from 'hono'
import type {AppEnv} from '../../platform/env'
import {hashToken} from '../../platform/auth'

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
 * believed: it can only bring the next look forward and name a ticket, which is then read from the desk itself. */
export const deskHook=new Hono<AppEnv>()
deskHook.post('/hook/:token',async c=>{
 const token=c.req.param('token')
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))return c.notFound()
 const number=named(await bounded(c.req.raw)),now=Date.now()
 const found=await c.env.DB.prepare(`UPDATE outside_desks SET hook_seen_at=?1,next_look_at=min(next_look_at,?1),
  named_json=CASE WHEN ?2 IS NULL OR json_array_length(named_json)>=50 OR EXISTS(SELECT 1 FROM json_each(named_json) WHERE value=?2) THEN named_json ELSE json_insert(named_json,'$[#]',?2) END
  WHERE hook_hash=?3 RETURNING 1`).bind(now,number,await hashToken(token)).first()
 return found?c.body(null,204):c.notFound()
})
