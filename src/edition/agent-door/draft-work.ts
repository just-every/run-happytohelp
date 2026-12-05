import type {Env} from '../../platform/env'
import type {ResourceDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {observeDraft} from '../../modules/conversations/draft-work'
import {draftJobTool} from '../delegation/draft-job'
import {draftJobGrant} from './local-credentials'
import {actorFor} from './read'

export function draftWorkResource(env:Env):ResourceDefinition{
 return {
  uriTemplate:'happytohelp://draft-jobs/next',name:'Pending unsent reply work',scope:draftJobTool,
  mimeType:'application/json',classes:['standard'],classify:()=>[{class:'standard',facts:{measure:1}}],
  async read(_uri,ctx){
   if(!ctx.operationId)return null
   const actor=await actorFor(env,ctx,'conversations.reply')
   const grant=await draftJobGrant(env,{...ctx,door:'mcp'},actor.projectId)
   // Base reads once for classification and again after admission. The second
   // projection is only valid under its admitted policy document and revision.
   const sql=`WITH job_access AS MATERIALIZED (${grant.sql})
    SELECT 1 FROM job_access,agent_door_state s WHERE s.id=1 AND s.local_paused=0
    AND (s.envelope IS NULL OR (json_extract(s.envelope,'$.paused')=0 AND
     json_extract(s.envelope,'$.exp')*1000>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)))
    AND NOT EXISTS(SELECT 1 FROM agent_door_agents WHERE id=? AND revoked=1)
    AND NOT EXISTS(SELECT 1 FROM json_each(s.envelope,'$.revoked.agents') WHERE value=?)
    AND NOT EXISTS(SELECT 1 FROM agent_door_audit a WHERE a.id=? AND
     (json_extract(a.row,'$.revision') IS NOT coalesce(json_extract(s.envelope,'$.revision'),s.local_revision) OR
      json_extract(a.evidence,'$.document') IS NOT coalesce(json_extract(s.envelope,'$.document'),json(s.local_document))))`
   const params=[...grant.params,ctx.agent.id,ctx.agent.id,ctx.operationId]
   return {json:await observeDraft(env,actor,{sql,params},ctx.clientId!.slice(8))}
  },
 }
}
