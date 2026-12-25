import {now} from './contracts';
// Authority withdrawal is not confirmed process termination: queued work never started and is cancelled, while
// started work becomes terminal 'revoked' with the local outcome explicitly unconfirmed. Only the device itself may report 'cancelled'.
export const DEVICE_SCOPE='SELECT id FROM local_devices WHERE id=? OR (grant_id IS NOT NULL AND grant_id=?)';
export const GRANT_SCOPE='SELECT id FROM local_devices WHERE grant_id=?';
export function revokedDeviceJobs(db:D1Database,scope:string,params:any[]){const stamp=now();return [db.prepare("UPDATE local_jobs SET status='cancelled',cancel_requested=1,completed_at=? WHERE device_id IN ("+scope+") AND status='queued'").bind(stamp,...params),db.prepare("UPDATE local_jobs SET status='revoked',cancel_requested=1,delivery_state='authority_revoked',completed_at=? WHERE device_id IN ("+scope+") AND status IN ('running','needs_input')").bind(stamp,...params)];}
