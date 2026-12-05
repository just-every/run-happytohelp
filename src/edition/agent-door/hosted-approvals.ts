import type {Env} from '../../platform/env'
import {approvalView} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import {hostedOwnerScope} from './hosted-management-scope'

export const installerApprovalGrant=`json_extract(a.saved,'$.door')='mcp'
 AND json_extract(a.saved,'$.principal.source')='local'
 AND json_extract(a.saved,'$.principal.consent') IS NULL
 AND json_extract(a.saved,'$.principal.ownerSponsor') IS NULL
 AND json_extract(a.saved,'$.principal.clientId')='installer-grant:'||g.id
 AND json_extract(a.saved,'$.principal.person.id')=g.sponsor
 AND json_extract(a.saved,'$.principal.agent.id')=g.agent`

export async function hostedApprovals(env:Env,ownerId:string,projectId:string,options:AgentDoorOptions){
 const owner=hostedOwnerScope(env,ownerId,projectId)
 // The saved sponsor may read this approval under Base's visibility rule.
 // Bind that sponsor, the original grant target and current custody in one read.
 const rows=await env.DB.prepare(`SELECT a.* FROM agent_door_approvals a
  JOIN agent_door_installer_grants g ON ${installerApprovalGrant}
  WHERE g.sponsor=? AND g.project_id=? AND (${owner.sql}) ORDER BY a.rowid DESC LIMIT 200`)
  .bind(ownerId,projectId,...owner.params).all<Parameters<typeof approvalView>[1]>()
 const runtime={options,tools:options.tools,now:options.now??Date.now}
 return rows.results.map(row=>approvalView(runtime,row))
}
