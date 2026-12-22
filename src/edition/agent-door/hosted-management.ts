import type {Env} from '../../platform/env'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import {error,json} from '../../vendor/agent-base/modules/agent-door/errors'
import {hostedManagementSession} from './people'
import {hostedGrantInventory,revokeHostedAgent} from './hosted-management-grants'

export async function handleHostedManagement(env:Env,request:Request,options:AgentDoorOptions){
 const path=new URL(request.url).pathname
 const revoke=request.method==='POST'&&/^\/agents\/api\/agents\/(installer(?:%3a|:)[a-z0-9._-]+)\/revoke$/i.exec(path)
 const agents=request.method==='GET'&&path==='/agents/api/agents'
 if(!(revoke||agents)||!options.installer||!options.trust)return null
 const current=await hostedManagementSession(env,request)
 if(!current)return null
 const {person,projectId}=current
 if(revoke){
  if(request.headers.get('Origin')!==options.origin)return error('origin_refused',403)
  return revokeHostedAgent(env,request,person,projectId,decodeURIComponent(revoke[1]!))
 }
 return json(await hostedGrantInventory(env,person,projectId,options.installer))
}
