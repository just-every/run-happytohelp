import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv} from '../../platform/env'
import {scope} from '../management/common'
import {rerMail} from './rer-mail-contract'
import {requestSource} from '../audit/record'
import {reconcileManagedDelivery} from './rer-mail-receipt'

export const rerMailRoutes=new Hono<AppEnv>()
rerMailRoutes.post('/projects/:projectId/email-settings/managed/reconcile',async c=>{
 const actor=await scope(c,true),body=await c.req.json()
 if(!rerMail(c.env)||typeof body?.deliveryId!=='string'||body.deliveryId.length>200)throw new HTTPException(400)
 const read=()=>c.env.DB.prepare('SELECT state FROM email_deliveries WHERE project_id=? AND id=?').bind(actor.projectId,body.deliveryId).first<{state:string}>()
 let row=await read()
 if(!row)throw new HTTPException(404)
 if(['uncertain','sending'].includes(row.state)){
  const outcome=await reconcileManagedDelivery(c.env,{projectId:actor.projectId,actorId:actor.id,source:requestSource(c)},body.deliveryId,null,AbortSignal.timeout(15000))
  row=await read()
  if(!row)throw new HTTPException(404)
  if(outcome==='uncertain'&&['uncertain','sending'].includes(row.state))return c.json({state:'uncertain'})
  if(['uncertain','sending'].includes(row.state))throw new HTTPException(503,{message:'The retained mail receipt is unavailable. The message has not been sent again.'})
 }
 return c.json({state:row.state==='sent'?'accepted':row.state})
})
