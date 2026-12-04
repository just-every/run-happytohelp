import type {Actor,Env} from '../../platform/env'
import {stageEmailMessageOptions} from '../integrations/email-command-options'
import {publishResolution} from '../outcomes/state'
import {admitMessage,type MessageInput} from './admission'

export async function sendConversationMessage(
 env:Env, actor:Actor, conversation:{id:string;mailbox_id?:string|null},
 body:Omit<MessageInput,'actor'|'projectId'|'conversationId'>&{cc?:unknown;bcc?:unknown;mailboxId?:string;fromAddress?:string},
){
 await stageEmailMessageOptions(env,actor,conversation,body)
 return admitMessage(env,{...body,actor,projectId:actor.projectId,conversationId:conversation.id,generationId:undefined})
}

export function broadcastConversationMessage(env:Env,projectId:string,conversationId:string){
 return Promise.all([
  publishResolution(env,projectId,conversationId),
  ...[conversationId,`project:${projectId}`].map(key=>env.CONVERSATIONS.get(env.CONVERSATIONS.idFromName(key)).fetch('https://conversation.internal/broadcast',{method:'POST'})),
 ])
}
