import type {Env} from '../../platform/env'
import type {PeopleAdapter,Principal} from '../../vendor/agent-base/modules/agent-door/index'
import {installerGrantAccess,isInstallerGrant} from './installer'
import {installerPerson} from './installer-owner'

export function approvalPeople(env:Env,people:PeopleAdapter,request:Request,approvalId:string):PeopleAdapter{
 return {...people,async person(id){
  // Base calls this lookup for both the saved sponsor and each approval mark.
  // Only an executing installer approval can use its persisted grant here.
  const saved=await env.DB.prepare(`SELECT json_extract(saved,'$.principal') AS principal
   FROM agent_door_approvals WHERE id=? AND state='executing' AND json_extract(saved,'$.door')='mcp'
   AND json_extract(saved,'$.principal.source')='local'`).bind(approvalId).first<string>('principal')
  const principal:Principal|null=saved?JSON.parse(saved):null
  if(!principal||!isInstallerGrant(principal.clientId))return people.person(id)
  const approver=await people.session(request)
  if(!approver?.active)return null
  if(id!==principal.person.id)return id===approver.id?approver:people.person(id)
  // Either declared job's live grant; each tool re-checks its own job when it runs.
  if(!await installerGrantAccess(env,principal))return null
  return id===approver.id?approver:installerPerson(env,id)
 }}
}
