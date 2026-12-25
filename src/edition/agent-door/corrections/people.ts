import type {Env} from '../../../platform/env'
import {START_TOOL} from '../../../platform/agent-message-tools'
import type {SavedApproval} from '../../../vendor/agent-base/modules/agent-door/approvals'
import {ANSWER_TOOL} from '../outside-desk-names'

/** The contacts a first message names, by id or address. */
export const namedContacts=async(env:Env,projectId:string,people:unknown)=>!Array.isArray(people)?[]:(await env.DB.prepare('SELECT ct.id FROM contacts ct,json_each(?) named WHERE ct.project_id=? AND (ct.id=named.value OR lower(ct.email)=lower(trim(named.value)))').bind(JSON.stringify(people),projectId).all<{id:string}>()).results.map(({id})=>id)
/** Whom a saved request writes to, as corrections name people: a contact here, and the desk's own mark of a customer there. */
export async function peopleOf(env:Env,projectId:string,{tool,args}:Pick<SavedApproval,'tool'|'args'>):Promise<string[]>{
 if(tool===START_TOOL)return namedContacts(env,projectId,args.people)
 const found=await env.DB.prepare(tool===ANSWER_TOOL?'SELECT customer_hash id FROM outside_tickets WHERE id=? AND project_id=?':'SELECT contact_id id FROM conversations WHERE id=? AND project_id=?').bind(args.id,projectId).first<string>('id')
 return found?[found]:[]
}
