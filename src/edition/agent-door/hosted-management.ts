import type {Env} from '../../platform/env'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import {error,json} from '../../vendor/agent-base/modules/agent-door/errors'
import {hostedManagementSession} from './people'
import {hostedApprovals} from './hosted-approvals'
import {hostedGrantInventory,revokeHostedAgent} from './hosted-management-grants'
import {hostedAgentsPage} from './hosted-management-page'

export async function handleHostedManagement(env:Env,request:Request,options:AgentDoorOptions){
 const path=new URL(request.url).pathname
 const revoke=request.method==='POST'&&/^\/agents\/api\/agents\/(installer(?:%3a|:)[a-z0-9._-]+)\/revoke$/i.exec(path)
 const collection=request.method==='GET'&&['/agents','/agents/api/agents','/agents/api/approvals'].includes(path)
 if(!(revoke||collection)||!options.installer||!options.trust)return null
 const current=await hostedManagementSession(env,request)
 if(!current)return null
 const {person,projectId}=current
 if(revoke){
  if(request.headers.get('Origin')!==options.origin)return error('origin_refused',403)
  return revokeHostedAgent(env,request,person,projectId,decodeURIComponent(revoke[1]!))
 }
 if(path==='/agents/api/approvals')return json({approvals:await hostedApprovals(env,person.id,projectId,options)})
 const inventory=await hostedGrantInventory(env,person,projectId,options.installer)
 if(path==='/agents/api/agents')return json(inventory)
 return hostedAgentsPage(inventory.grants,await hostedApprovals(env,person.id,projectId,options),options)
}
