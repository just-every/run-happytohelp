import {HTTPException} from 'hono/http-exception'
import {mayReplySql} from '../../modules/access/reply-sql'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {workspaceFactorMetSql} from '../../modules/identity/two-factor/workspace-policy'
import {reconcileReplyEmail} from '../../modules/integrations/reconcile-reply-email'
import {agentAccessGuard} from '../../platform/agent-authority'
import type {Env} from '../../platform/env'
import type {EffectFence} from '../../vendor/agent-base/modules/agent-door/effect-types'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {targetId} from './input'
import {actorFor} from './read'

const name='happytohelp.conversations.reconcile_email'
const title='Reconcile an existing reply’s email status'
const permission='conversations.reply'
const scopedReplySql=`SELECT 1 FROM conversations c
 JOIN h2h_business_project link ON link.singleton=1 AND link.project_id=c.project_id
 JOIN memberships member ON member.project_id=c.project_id AND member.user_id=?
 JOIN messages reply ON reply.project_id=c.project_id AND reply.conversation_id=c.id
 WHERE c.project_id=? AND c.id=? AND reply.id=? AND reply.erased_at IS NULL AND reply.actor_role NOT IN ('contact','system')
 AND (member.role='owner' OR ${mayReplySql('member')}) AND ${workspaceFactorMetSql('c.project_id','member.user_id')}
 AND ${ticketScopeSql('member.user_id')} AND ${contactAvailableSql()}`

export function reconcileEmailTool(env:Env):ToolDefinition{
 async function scopedReply(args:Record<string,unknown>,ctx:ToolContext){
  if(ctx.door!=='mcp'||!ctx.consent)throw new ToolRefusal('insufficient_scope')
  const actor=await actorFor(env,ctx,permission)
  const conversationId=String(args.id),messageId=String(args.message_id)
  const params=[actor.id,actor.projectId,conversationId,messageId]
  if(!await env.DB.prepare(scopedReplySql).bind(...params).first())throw new ToolRefusal('not_found')
  return {actor,conversationId,messageId,params}
 }

 async function run(args:Record<string,unknown>,ctx:ToolContext,fence?:EffectFence){
  const {actor,conversationId,messageId,params}=await scopedReply(args,ctx)
  const native=await agentAccessGuard(env,actor,ctx,name,permission,'signed-business')
  const guard={sql:`EXISTS(${native.sql}) AND EXISTS(${scopedReplySql})${fence?` AND (${fence.sql})`:''}`,
   params:[...native.params,...params,...fence?.values??[]]}
  try{
   const result=await reconcileReplyEmail(env,{projectId:actor.projectId,conversationId,messageId,actorId:actor.id,source:'api',guard})
   return {result}
  }catch(error){
   const codes:Record<number,string>={403:'permission_denied',404:'not_found',409:'native_evidence_changed'}
   if(error instanceof HTTPException&&codes[error.status])throw new ToolRefusal(codes[error.status])
   throw error
  }
 }

 return {
  name,scope:name,title,description:'Check trusted provider evidence and reconcile the recorded email status of an existing reply without sending email.',readOnly:false,
  inputSchema:{type:'object',properties:{id:targetId,message_id:targetId},required:['id','message_id'],additionalProperties:false},
  outputSchema:{type:'object',properties:{state:{type:'string'},detail:{type:'string'}},required:['state','detail'],additionalProperties:false},
  classes:['standard'],clauses:['CONVERSATION-001','MAIL-001','SURFACE-001','SURFACE-002'],
  async classify(args,ctx){
   await scopedReply(args,ctx)
   return [{class:'standard',facts:{measure:1}}]
  },
  async target(args,ctx){
   const {conversationId}=await scopedReply(args,ctx)
   return {kind:'conversation',id:conversationId}
  },
  summary(args){return {target:{id:String(args.id),name:'Support ticket'},items:[title,`Reply ${args.message_id}`]}},
  run,
  effectPolicy:{
   surfaces:[name],
   async prepare(args,ctx){
    const {actor,conversationId,messageId}=await scopedReply(args,ctx)
    return {surfaceId:name,surface:'business-tool',operation:'ordinary',complete:true,
     effects:[{kind:'internal',write:'reconcile-reply-email-status'}],
     evidence:{project:actor.projectId,ticket:conversationId,message:messageId}}
   },
   execute:run,
  },
 }
}
