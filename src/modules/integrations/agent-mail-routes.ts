import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv} from '../../platform/env'
import {auditStatement,requestSource} from '../audit/record'
import {scope,text} from '../management/common'
import {agentMailChoice,type AgentMailChoice} from './agent-mail-words'

export const agentMailRoutes=new Hono<AppEnv>()
/** One plain line. Nothing in it may hide or turn round what the customer or the person who approves reads. */
function line(value:unknown,max:number,what:string){
 if(value===false)return false
 const words=text(value??'',max)
 if(words&&(!/[\p{L}\p{N}]/u.test(words)||/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(words)))throw new HTTPException(400,{message:`Write the ${what} as one plain line of text`})
 return words
}
agentMailRoutes.get('/projects/:projectId/email-settings/agent-mail',async c=>{
 const actor=await scope(c,true)
 return c.json({data:await agentMailChoice(c.env,actor.projectId),you:{id:actor.id}})
})
agentMailRoutes.put('/projects/:projectId/email-settings/agent-mail',async c=>{
 const actor=await scope(c,true),body=await c.req.json(),now=Date.now()
 const name=line(body.name,100,'name'),words=line(body.line,200,'line'),old=await agentMailChoice(c.env,actor.projectId)
 // The line speaks for one person: whoever wrote it, until somebody writes another.
 const by=words&&words===old.line&&old.by?old.by.id:actor.id
 const choice:AgentMailChoice={...(name===''?{}:{name}),...(words===''?{}:words?{line:words,by}:{line:words})}
 await c.env.DB.batch([
  c.env.DB.prepare(`INSERT INTO project_settings(project_id,settings_json,updated_at) VALUES(?1,json_object('agent_mail',json(?2)),?3)
   ON CONFLICT(project_id) DO UPDATE SET settings_json=json_set(settings_json,'$.agent_mail',json(?2)),updated_at=?3`).bind(actor.projectId,JSON.stringify(choice),now),
  auditStatement(c.env.DB,{projectId:actor.projectId,category:'integration',action:'email.agent_mail_changed',actor:{type:'user',id:actor.id},source:requestSource(c),target:{type:'project',id:actor.projectId}})])
 return c.json({data:await agentMailChoice(c.env,actor.projectId),you:{id:actor.id}})
})
