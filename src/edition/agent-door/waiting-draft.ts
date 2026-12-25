import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {actorFor} from './read'

export const waitingDraftSchema={type:'object',description:'Present when an unsent reply draft is saved on this ticket for the person you work for: when it was saved, and what to do. A reply from here deletes it, and a private note leaves it.',
 properties:{saved_at:{type:'integer',description:'Unix milliseconds.'},next:{type:'string'}},required:['saved_at','next'],additionalProperties:false} as const
const next='An unsent reply is saved here. Read it with happytohelp.drafts.read before you write: your reply on this ticket deletes it. A private note leaves it. Send it if it still fits the ticket, or write a better one.'

/** Names the saved draft inside the ticket. Its words stay behind happytohelp.drafts.read. Connected applications do not get it. */
export async function withWaitingDraft<T extends {ticket:object}>(env:Env,ctx:ToolContext,ticketId:string,read:T){
 if(ctx.clientId?.startsWith('edition:'))return read
 const actor=await actorFor(env,ctx)
 const draft=await env.DB.prepare('SELECT updated_at saved_at FROM macro_drafts WHERE project_id=? AND conversation_id=? AND actor_id=?').bind(actor.projectId,ticketId,actor.id).first<{saved_at:number}>()
 return draft?{...read,ticket:{...read.ticket,draft_waiting:{saved_at:draft.saved_at,next}}}:read
}
