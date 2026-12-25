import type {Env} from '../../platform/env'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {mailboxNow} from '../../modules/integrations/mailboxes/follow/now'
import {otherDeskSql,otherDeskView} from '../../modules/move-in/other-desk'
import {answeredBefore} from '../../modules/conversations/specialist-context'
import {actorFor} from './read'

export const answeredBeforeSchema={type:'array',description:'Only on a ticket that waits in a mailbox people still answer from: up to three other tickets on which the team answered something like it, best match first. Words are compared, not meaning. Read them with happytohelp.conversations.read before you write, follow what the team said there, and never tell this customer about another. followed_mailboxes in happytohelp.conversations.list says whether answered mail is brought in at all.',
 items:{type:'object',properties:{id:{type:'string'},answered_at:{type:'string'}},required:['id','answered_at'],additionalProperties:false}} as const

/** Inside a ticket that came from another product: where else its customer may be served, before anybody answers. */
export async function withOtherDesk<T extends {ticket:object}>(env:Env,ctx:ToolContext,ticketId:string,read:T){
 const actor=await actorFor(env,ctx),{projectId}=actor
 const row=await env.DB.prepare(`SELECT c.status_category status,${otherDeskSql} desk FROM conversations c WHERE c.id=? AND c.project_id=?`).bind(ticketId,projectId).first<{status:string;desk:string|null}>()
 const other_desk=otherDeskView(row?.desk,row?.status??'')
 // A connected application sees only the tickets it was given, so it is not pointed to others.
 const answered_before=other_desk?.source==='mailbox'&&other_desk.status==='open'&&!ctx.clientId?.startsWith('edition:')?await answeredBefore(env,actor,ticketId):[]
 return other_desk?{...read,ticket:{...read.ticket,other_desk,...(answered_before.length?{answered_before}:{})}}:read
}

/** Saves a draft or a private note. On a ticket from a mailbox that people answer from, its exchange is read there once more
 * first, so that nothing is written beside an answer which the last look did not see. */
export async function besideMailbox<T extends object>(env:Env,projectId:string,ticketId:string,save:()=>Promise<T>):Promise<T&{mailbox_note?:string}>{
 const now=await mailboxNow(env,projectId,ticketId)
 if(now==='moved')throw new ToolRefusal('revision_conflict',undefined,{reason:'In the mailbox somebody wrote to or answered this customer, or put the mail away, since HappyToHelp last read it. Nothing was saved. HappyToHelp brings it in within about two minutes. Then read the ticket again, and if the customer still waits, decide afresh.'})
 const saved=await save()
 return now==='unread'?{...saved,mailbox_note:'It is saved. The mailbox did not answer just now, so HappyToHelp could not see whether a colleague has answered there meanwhile. Say so to whoever sends it.'}:saved
}
