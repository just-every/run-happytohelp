import {legacyWorkflowAllowedSql} from '../workflows/run-origin'
import {reviewNotice} from '../workflows/change-notice'
import type {WorkflowGuard} from '../workflows/actions'
import type {Env} from '../../platform/env'
import {notificationFetch} from './email-send-window'
import type {EmailInput} from './email'

export const legacyWorkflowNotice=Symbol('customer notice from a legacy agent update')
export type LegacyNotice=boolean|{recipients:{id:string;email:string}[];guard:WorkflowGuard;snapshot:WorkflowGuard}

// A pre-adoption run can be resumed after adoption or race with it while its
// transport prepares the request. Only its own recipient claim may submit.
// Check the entire audience again for each copy, including a managed retry.
export function legacyWorkflowFetch(env:Env,input:EmailInput):typeof fetch {
 const deliveryId=input.idempotencyKey,notice=input[legacyWorkflowNotice]
 const change=typeof notice==='object'?notice:null
 return async (request,init)=>{
  const addressed=!change||(!input.cc?.length&&!input.bcc?.length&&change.recipients.some(r=>r.email===input.to))
  const claim=addressed&&await env.DB.prepare(`UPDATE email_deliveries SET updated_at=? WHERE id=? AND state='sending'
   AND ${legacyWorkflowAllowedSql} ${change?'AND recipient=? AND project_id=? AND ('+change.guard.sql+') AND '+change.snapshot.sql:''}`)
   .bind(Date.now(),deliveryId,...change?[input.to,input.projectId!,...change.guard.params,...change.snapshot.params]:[]).run()
  if(!claim||!claim.meta.changes){
   const reason=change?reviewNotice:'Legacy workflow has no approved customer dispatch'
   await env.DB.prepare("UPDATE email_deliveries SET state='failed',error=?,updated_at=? WHERE id=? AND state='sending'").bind(reason,Date.now(),deliveryId).run()
   throw new Error(reason)
  }
  return notificationFetch(request,init)
 }
}
