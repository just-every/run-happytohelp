import {noticePermissionSql} from '../../modules/workflows/notice-permission'
import {WORKFLOW_NOTICE} from './customer-kinds'

export const heldNoticeYes='This permission is on hold. The first ticket change could not be confirmed. Review each new request separately.'
const scope='This permission covers workflow notices triggered by later ticket changes. Review individual deliveries in Rule execution history.'
const title='Workflow notices to customers'
interface Entry {id:string;surface:string;revoked_at:string|null;in_force:boolean;words:string;code?:string}

// The native door has already checked the giver. Describe only the records
// it returned. A refusal is neither permission to send nor a withdrawal.
export async function noticeStanding(db:D1Database,response:Response,one?:string){
 const html=response.headers.get('content-type')?.startsWith('text/html')
 const page=html?await response.text():''
 const body=html?null:await response.json<{standing:Entry|Entry[]}>()
 const entries=body?[body.standing].flat().filter(entry=>entry.surface===WORKFLOW_NOTICE):[]
 const ids=body?entries.map(row=>row.id):one?[decodeURIComponent(one)]:[...page.matchAll(/data-standing-id="([^"]+)"/g)].map(match=>match[1]!)
 const rows=ids.length?(await db.prepare(`SELECT s.id,s.revoked_at IS NULL AND NOT ${noticePermissionSql} held
  FROM agent_door_standing_approvals s WHERE s.surface=? AND s.id IN (SELECT value FROM json_each(?))`)
  .bind(WORKFLOW_NOTICE,JSON.stringify(ids)).all<{id:string;held:number}>()).results:[]
 if(body){
  for(const entry of entries){
   const row=rows.find(row=>row.id===entry.id)
   if(entry.revoked_at)entry.words='This permission for future workflow notices has been withdrawn.'
   else if(!row||row.held)Object.assign(entry,{in_force:false,code:'notice_unconfirmed',words:heldNoticeYes})
   else entry.words=scope
  }
  return Response.json(body,response)
 }
 if(!one)return new Response(page.replace(/(data-standing-id="([^"]+)">)[^<]*/g,(found,open,id)=>{
  const row=rows.find(row=>row.id===id)
  return row?open+title+(row.held?' · On hold':''):found
 }),response)
 const row=rows[0]
 if(!row)return new Response(page,response)
 const named=page.replace(/<h1>[^<]*<\/h1>/,`<h1>${title}</h1>`)
 return new Response(row.held?named
  .replace(/data-standing-state="[^"]+"><strong>.*?<\/strong>/,`data-standing-state="held"><strong>${heldNoticeYes}</strong>`)
  .replace(/<p data-standing-until="[^"]*">[^<]*<\/p>/,'<p>Only the giver can take this permission back. Until then a new approval covers just that change. Older versions may still use this permission.</p>'):named,response)
}
