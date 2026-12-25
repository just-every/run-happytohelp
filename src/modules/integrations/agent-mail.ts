import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {emailConfigured} from './email-config'
import {renderAgentDraft} from './email-content'
import {previewReplyAddress} from './email-reply-address'
import {mailAsItLeaves,type MailAsItLeaves} from './email-sender'
import {nativeThreadSubject} from './email-threading-keys'
import {withChatReplyNotice} from './reply-notice'

/** The subject of a mail whose reader may not see the ticket's own (email-preparation.ts). */
export const plainSubject='Reply to your support conversation'
export interface AgentMailDraft {
 projectId:string
 /** Whose signature it carries: the person the agent works for. */
 actorId:string
 /** Null while the ticket is opened by the yes. */
 conversationId:string|null
 /** Where its files wait. */
 filesOf?:string
 mailboxId:string|null
 subject:string
 content:string
 mediaIds?:readonly string[]
 /** What its agent handed over for it (modules/agent-files). */
 fileIds?:readonly string[]
 recipients:readonly {email:string;typed?:boolean}[]
}
export interface AgentMail {mail:MailAsItLeaves;to:string[]}

/** The mails an agent's message makes, each as its reader gets it once `approvers` said yes: by the functions that send it
 * (notifications.ts), over what is saved now. `off` says why none can leave. */
export async function agentMails(env:Env,draft:AgentMailDraft,approvers:readonly string[]):Promise<{mails:AgentMail[];off?:undefined}|{mails:[];off:string}>{
 if(!draft.recipients.length)return {mails:[]}
 const {projectId,conversationId}=draft
 const settings=await env.DB.prepare('SELECT inbound_address,is_enabled FROM email_settings WHERE project_id=?').bind(projectId).first<{inbound_address:string|null;is_enabled:number}>()
 if(!emailConfigured(env)||settings?.is_enabled===0)return {mails:[],off:'Outgoing email is off'}
 try{
  const {attachments:_,omitted:__,...body}=await renderAgentDraft(env,{projectId,conversationId:conversationId??draft.filesOf??'',content:draft.content,mediaIds:draft.mediaIds??[],fileIds:draft.fileIds??[]},approvers)
  const made=new Map<string,AgentMail>()
  for(const {email,typed} of draft.recipients){
   const answerable=!!settings&&!!await previewReplyAddress(env,settings.inbound_address,projectId,conversationId??'',email),key=`${answerable} ${!!typed}`,same=made.get(key)
   if(same){same.to.push(email);continue}
   const words=answerable?body:await withChatReplyNotice(env,projectId,body)
   made.set(key,{to:[email],mail:await mailAsItLeaves(env,{...words,to:email,projectId,mailboxId:draft.mailboxId??undefined,agentId:draft.actorId,idempotencyKey:'',
    subject:nativeThreadSubject(typed?plainSubject:draft.subject||plainSubject,conversationId??'the-new-ticket')})})
  }
  return {mails:[...made.values()]}
 }catch(error){
  if(error instanceof HTTPException)return {mails:[],off:error.message}
  throw error
 }
}
