import type {Env} from '../../platform/env'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {personDoor} from '../../vendor/agent-base/modules/agent-door/person-doors'
import {openedFromBusiness} from '../../modules/identity/business-open.mjs'
import {error,json} from '../../vendor/agent-base/modules/agent-door/errors'
import {hostedManagementSession,unprovenOwner} from './people'
import {hostedGrantInventory,revokeHostedAgent} from './hosted-management-grants'

/** An owner whose sign-in does not prove that it is him may stop agents, never let them go on. Everyone else uses the door. */
async function pauseUnproven(env:Env,request:Request,options:AgentDoorOptions){
 const body=await (request.clone() as Request).json().catch(()=>null) as {paused?:unknown}|null
 if(body?.paused!==true||!await unprovenOwner(env,request)||await openedFromBusiness(env,request))return null
 if(request.headers.get('Origin')!==options.origin)return error('origin_refused',403)
 await options.db.prepare('INSERT INTO agent_door_state(id,local_paused) VALUES(1,1) ON CONFLICT(id) DO UPDATE SET local_paused=1').run()
 return json({paused:{local:true}})
}

/** He may stop a key he made as well: that only takes away. */
async function stopOwnKeyUnproven(env:Env,request:Request,options:AgentDoorOptions){
 const owner=await unprovenOwner(env,request)
 if(!owner)return null
 return personDoor({options:{...options,people:{...options.people,session:async()=>owner.person}} as Runtime['options'],tools:options.tools,now:options.now??Date.now},request)
}

export async function handleHostedManagement(env:Env,request:Request,options:AgentDoorOptions){
 const path=new URL(request.url).pathname
 if(request.method==='POST'&&path==='/agents/api/pause')return pauseUnproven(env,request,options)
 if(request.method==='POST'&&/^\/agents\/api\/agents\/own(?:%3a|:)[0-9a-f-]+\/revoke$/i.test(path))return stopOwnKeyUnproven(env,request,options)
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
