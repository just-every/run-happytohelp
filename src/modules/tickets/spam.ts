import {contactWritable} from '../../platform/contact-state'
import {isNoRequester} from '../customers/no-requester'
import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {memberAccess} from '../access/gate'
import {invalid} from './model'

/** Block the ticket's requester in the transaction that changes the ticket. Every
 * customer notice checks the block, so the change itself is never mailed to them.
 * A symbol, so no JSON change can ask for it. */
export const blockRequester=Symbol('block requester')

/** The workspace's own Solved status. Closed is final, and a wrong call must be undoable. */
export async function spamStatus(env:Env,projectId:string){
 const status=await env.DB.prepare("SELECT id FROM ticket_statuses WHERE project_id=? AND category='solved' AND active=1 ORDER BY is_default DESC,id<>'solved',id LIMIT 1").bind(projectId).first<{id:string}>()
 return status?.id??invalid('This workspace has no active Solved status')
}
export async function requireBlockable(env:Env,actor:Actor,contactId:string){
 if(!(await memberAccess(env.DB,actor.projectId,actor.id))?.permissions.has('contacts.manage'))throw new HTTPException(403,{message:'Your role does not allow contacts.manage'})
 const contact=await env.DB.prepare(`SELECT id,project_id,metadata_json FROM contacts WHERE project_id=? AND id=? AND ${contactWritable}`).bind(actor.projectId,contactId).first()
 if(!contact||isNoRequester(contact))invalid('This ticket has no customer to block')
}
/** The same state the Block contact action saves; an existing block keeps its time. */
export const blockStatement=(env:Env,projectId:string,contactId:string,now:number,guard:{sql:string;params:unknown[]})=>
 env.DB.prepare(`UPDATE contacts SET metadata_json=json_set(coalesce(metadata_json,'{}'),'$.blocked_at',
   CASE WHEN coalesce(json_extract(metadata_json,'$.is_blocked'),0)=1 THEN coalesce(json_extract(metadata_json,'$.blocked_at'),?) ELSE ? END,'$.is_blocked',json('true'))
  WHERE project_id=? AND id=? AND ${contactWritable} AND ${guard.sql}`).bind(now,now,projectId,contactId,...guard.params)
