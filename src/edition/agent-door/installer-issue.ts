import type {Env} from '../../platform/env'
import {createAgentDoor,type AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import {installerAgentId} from '../../vendor/agent-base/modules/agent-door/installer-grants'
import {error} from '../../vendor/agent-base/modules/agent-door/errors'
import {installerAgentRevoked,installerOwner,installerSponsor} from './installer-owner'

interface IssueTarget {owner:string;project:string;agent:string;expires:number}

// Base calls sponsor only after authenticating this exact bounded request and validating
// its agent and time window. Use the same claims to restrict the subsequent D1 write.
async function issueTarget(request:Pick<Request,'json'>,owner:string,project:string):Promise<IssueTarget>{
 const body=await request.json() as {request:string}
 const payload=body.request.split('.')[1]!.replace(/-/g,'+').replace(/_/g,'/')
 const bytes=Uint8Array.from(atob(payload),character=>character.charCodeAt(0))
 const claims=JSON.parse(new TextDecoder().decode(bytes)) as {agent:{id:string};exp:number}
 return {owner,project,agent:installerAgentId(claims.agent.id),expires:claims.exp}
}

export async function handleInstallerIssue(env:Env,options:AgentDoorOptions,request:Request){
 if(!options.installer?.keys)return createAgentDoor(options).handle(request)
 const signedRequest=request.clone(),owner=installerOwner(env)
 let checked:IssueTarget|null=null
 const installer={...options.installer,async sponsor(){
  const sponsor=await installerSponsor(env)
  if(!sponsor)return null
  checked=await issueTarget(signedRequest.clone(),sponsor.person.id,sponsor.projectId)
  return sponsor.person
 }}
 // The existing assertion table rejects a zero. Successful checks write no rows.
 // D1 rolls the supersede, insertion and generated wakes back as one transaction.
 const db=new Proxy(options.db,{get(target,key){
  if(key==='batch')return async(statements:D1PreparedStatement[])=>{
   if(!checked)throw new Error('Missing installer issue target')
   const guard=target.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT 0 WHERE NOT EXISTS(
    SELECT 1 FROM (${owner.sql}) claimed WHERE claimed.id=? AND claimed.project_id=?
     AND NOT ${installerAgentRevoked('?')} AND ?>((julianday('now')-2440587.5)*86400))`)
    .bind(...owner.params,checked.owner,checked.project,checked.agent,checked.expires)
   return (await target.batch([guard,...statements,guard])).slice(1,-1)
  }
  const value=Reflect.get(target,key)
  return typeof value==='function'?value.bind(target):value
 }})
 try{return await createAgentDoor({...options,installer,db}).handle(request)}
 catch(cause){
  if(!checked||!(cause instanceof Error)||!cause.message.includes('IMPORT_ATOMIC_GUARD'))throw cause
  const target=checked as IssueTarget
  const revoked=await options.db.prepare(`SELECT 1 WHERE ${installerAgentRevoked('?')}`).bind(target.agent).first()
  if(revoked)return error('agent_revoked',403)
  return target.expires*1000<=Date.now()?error('grant_unauthenticated',401):error('sponsor_unavailable',503)
 }
}
