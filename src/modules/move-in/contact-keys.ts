import type {Env} from '../../platform/env'
import type {Run} from './types'
import {guarded} from './context'
import {identityDigest} from './identities'
export const emailKey=(project:string,email:string)=>identityDigest(project,'email',email.trim().toLowerCase())
/** SQL cannot reproduce JavaScript Unicode lowercasing/trimming. Native writes
 * invalidate this small index; reconcile at most 100 entries at a time.
 * No prior workspace inventory is accumulated in the planner. */
async function unkeyed(db:Pick<D1Database,'prepare'>,project:string){
 const {results}=await db.prepare('SELECT k.contact_id,c.email FROM move_in_contact_keys k JOIN contacts c ON c.id=k.contact_id AND c.project_id=k.project_id WHERE k.project_id=? AND k.email_digest IS NULL ORDER BY k.contact_id LIMIT 101').bind(project).all<{contact_id:string;email:string}>()
 return {more:results.length>100,updates:results.slice(0,100).map(row=>db.prepare('UPDATE move_in_contact_keys SET email_digest=? WHERE project_id=? AND contact_id=? AND EXISTS(SELECT 1 FROM contacts WHERE id=? AND project_id=? AND email IS ?)').bind(emailKey(project,row.email),project,row.contact_id,row.contact_id,project,row.email))}
}
export async function reconcileContactKeys(env:Env,run:Run){
 const {updates}=await unkeyed(env.DB,run.project_id)
 if(!updates.length)return true
 await guarded(env,run,updates)
 return false
}
/** The same for one call that plans or applies a file. False when more than one turn's worth is left. */
export async function fillContactKeys(db:Pick<D1Database,'prepare'|'batch'>,project:string){
 const {more,updates}=await unkeyed(db,project)
 if(updates.length)await db.batch(updates)
 return !more
}
export const contactKeysClear=(project:string)=>({sql:'NOT EXISTS(SELECT 1 FROM move_in_contact_keys WHERE project_id=? AND email_digest IS NULL)',params:[project]})
