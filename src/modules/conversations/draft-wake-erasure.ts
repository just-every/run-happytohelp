import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'

// A retired handle stays recognizable so it cannot become an unbound job.
// Erasure removes both the original handle and its link to the conversation.
export async function contactDraftWakes(env:Env,projectId:string,contactId:string){
 const keys=(await env.DB.prepare(`SELECT w.wake_key FROM h2h_draft_work_wakes w
  JOIN conversations c ON c.id=w.conversation_id WHERE c.project_id=? AND c.contact_id=?`)
  .bind(projectId,contactId).all<{wake_key:string}>()).results.map(row=>row.wake_key)
 const digests=await Promise.all(keys.map(async key=>[key,await hashToken(key)]))
 return {keys,retire:env.DB.prepare(`UPDATE h2h_draft_work_wakes SET wake_key=value->>1,
  current=0,grant_id=NULL,conversation_id=NULL FROM json_each(?) WHERE wake_key=value->>0`)
  .bind(JSON.stringify(digests))}
}
