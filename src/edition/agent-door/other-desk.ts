import type {Env} from '../../platform/env'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {mailboxNow} from '../../modules/integrations/mailboxes/follow/now'
import {otherDeskSql,otherDeskView} from '../../modules/move-in/other-desk'
import {actorFor} from './read'

/** Inside a ticket that came from another product: where else its customer may be served, before anybody answers. */
export async function withOtherDesk<T extends {ticket:object}>(env:Env,ctx:ToolContext,ticketId:string,read:T){
 const {projectId}=await actorFor(env,ctx)
 const row=await env.DB.prepare(`SELECT c.status_category status,${otherDeskSql} desk FROM conversations c WHERE c.id=? AND c.project_id=?`).bind(ticketId,projectId).first<{status:string;desk:string|null}>()
 const other_desk=otherDeskView(row?.desk,row?.status??'')
 return other_desk?{...read,ticket:{...read.ticket,other_desk}}:read
}

/** Saves a draft or a private note. On a ticket from a mailbox that people answer from, its exchange is read there once more
 * first, so that nothing is written beside an answer which the last look did not see. */
export async function besideMailbox<T extends object>(env:Env,projectId:string,ticketId:string,save:()=>Promise<T>):Promise<T&{mailbox_note?:string}>{
 const now=await mailboxNow(env,projectId,ticketId)
 if(now==='moved')throw new ToolRefusal('revision_conflict',undefined,{reason:'In the mailbox somebody wrote to or answered this customer, or put the mail away, since HappyToHelp last read it. Nothing was saved. HappyToHelp brings it in within about two minutes. Then read the ticket again, and if the customer still waits, decide afresh.'})
 const saved=await save()
 return now==='unread'?{...saved,mailbox_note:'It is saved. The mailbox did not answer just now, so HappyToHelp could not see whether a colleague has answered there meanwhile. Say so to whoever sends it.'}:saved
}
