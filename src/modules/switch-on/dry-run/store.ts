import type {Env} from '../../../platform/env'
import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../../platform/agent-authority'
import {givenCases,replayCases,type GivenEvent,type Period,type Verdict} from './cases'
import type {Filing} from './filing-ticket'
import {leaves,newSeconds,oldSeconds,type Report} from './report'

export const dryRunTool='happytohelp.switch_on.dry_run'
/** Where a run and its cases are read. A run is kept as the agent's own recorded operation, which no live page counts. */
export const dryRunPath=(projectId:string,runId:string)=>`/projects/${encodeURIComponent(projectId)}/switch-on?run=${encodeURIComponent(runId)}`

/** `filings` stay as they were on that day: the rules they came from can change afterwards. They hold ids and moments, no words. */
interface Saved {report:Report;verdicts:Verdict[];events:GivenEvent[];filings:Filing[];period:Period}
export async function saveRun(env:Env,authority:NativeAgentAuthority,{report,verdicts,events,filings,period}:Saved){
 const {sql,params,operationId}=authority[nativeAgentAuthority]
 const saved=await agentOperation(env,authority,'dry_run',operationId,{sql:`EXISTS(${sql})`,params},
  {report:JSON.stringify(report),period:JSON.stringify(period),verdicts:JSON.stringify(verdicts),events:JSON.stringify(events),filings:JSON.stringify(filings)}).run()
 return saved.meta.changes>0
}

export async function listRuns(env:Env,projectId:string){
 const {results}=await env.DB.prepare(`SELECT id,at,json_extract(json_extract(result_json,'$.report'),'$.headline') headline,json_extract(json_extract(result_json,'$.report'),'$.period') period
  FROM h2h_agent_operations WHERE project_id=? AND target_type='dry_run' AND tool=? ORDER BY at DESC LIMIT 5`).bind(projectId,dryRunTool).all<{id:string;at:number;headline:string;period:string}>()
 return results.map(({period,...run})=>({...run,period:JSON.parse(period) as Report['period']}))
}

/** A run as it was, with its cases read again from the replay, so an erased customer is gone from it too. */
export async function readRun(env:Env,projectId:string,userId:string,runId:string){
 const row=await env.DB.prepare(`SELECT at,result_json FROM h2h_agent_operations WHERE id=? AND project_id=? AND target_type='dry_run' AND tool=?`)
  .bind(runId,projectId,dryRunTool).first<{at:number;result_json:string}>()
 if(!row)return null
 const saved=JSON.parse(row.result_json) as Record<keyof Saved,string>,report=JSON.parse(saved.report) as Report,period=JSON.parse(saved.period) as Period
 const [replay,given]=await Promise.all([replayCases(env,projectId,userId,period,JSON.parse(saved.verdicts) as Verdict[]),givenCases(env,projectId,period,JSON.parse(saved.events) as GivenEvent[],new Map((JSON.parse(saved.filings) as Filing[]).map(filing=>[filing.id,filing])))])
 const cases=[...(replay.cases??[]).filter(item=>item.better||item.recorded_at!<=row.at),...given]
  .sort((a,b)=>b.at-a.at)
  .map(item=>({...item,leaves:leaves(item,report.live),old_seconds:oldSeconds(item),new_seconds:newSeconds(item),changed:item.recorded_at!==null&&item.recorded_at>row.at}))
 return {report,cases}
}

/** Runs that hold an old service's own words. HappyToHelp cannot tell whose they are, so erasing anybody clears them all;
 * what was judged about the erased customer's imported messages goes with them. */
export const runsWithGivenWords=async(env:Env,projectId:string)=>(await env.DB.prepare(`SELECT id FROM h2h_agent_operations WHERE project_id=? AND target_type='dry_run' AND tool=? AND json_extract(result_json,'$.events')<>'[]'`)
 .bind(projectId,dryRunTool).all<{id:string}>()).results.map(row=>row.id)
export const eraseFromRuns=(env:Env,projectId:string,contactId:string)=>env.DB.prepare(`UPDATE h2h_agent_operations SET result_json=json_set(result_json,'$.events','[]','$.filings','[]','$.verdicts',
  (SELECT json_group_array(json(v.value))||'' FROM json_each(json_extract(result_json,'$.verdicts')) v
   WHERE json_extract(v.value,'$.conversation_id') NOT IN (SELECT id FROM conversations WHERE project_id=?1 AND contact_id=?2)))
 WHERE project_id=?1 AND target_type='dry_run' AND tool=?3`).bind(projectId,contactId,dryRunTool)
