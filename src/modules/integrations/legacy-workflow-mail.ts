import {legacyWorkflowAllowedSql} from '../workflows/run-origin'
import type {Env} from '../../platform/env'
import {notificationFetch} from './email-send-window'

export const legacyWorkflowNotice=Symbol('customer notice from a legacy agent update')

// A pre-adoption run can be resumed after adoption or race with it while its
// transport prepares the request. Only its own recipient claim may submit.
export function legacyWorkflowFetch(env:Env,deliveryId:string):typeof fetch {
 return async (request,init)=>{
  const claim=await env.DB.prepare(`UPDATE email_deliveries SET updated_at=? WHERE id=? AND state='sending'
   AND ${legacyWorkflowAllowedSql}`).bind(Date.now(),deliveryId).run()
  if(!claim.meta.changes){
   await env.DB.prepare("UPDATE email_deliveries SET state='failed',error='Legacy workflow has no approved customer dispatch',updated_at=? WHERE id=? AND state='sending'").bind(Date.now(),deliveryId).run()
   throw new Error('Legacy workflow has no approved customer dispatch')
  }
  return notificationFetch(request,init)
 }
}
