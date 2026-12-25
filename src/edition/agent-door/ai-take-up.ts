import {HTTPException} from 'hono/http-exception'
import type {Env,Job} from '../../platform/env'
import {replyMode,stopped} from '../../modules/ai-support/reply-mode'
import {takeUpDrafts,takeUpWaiting,type TakeUp} from '../../modules/ai-support/take-up'
import {takeUpAiMail} from '../../modules/integrations/notifications'
import {saveSettings} from '../../modules/management/settings-save'
import {takeUpTriage} from '../../modules/triage/worker'
import {workflowEnvironment,workflowNow} from '../../modules/workflows/clock'

export const TAKE_UP_JOB='ai.takeup'
const giveUpMs=60*60*1000
export const sendTakeUp=(env:Env,projectId:string,after?:string,failed?:boolean)=>env.JOBS.send({type:TAKE_UP_JOB,id:projectId,projectId,after,failed})

/** After Resume: what a Stop or Pause of the agents held goes on where it is still current, and the assistant takes up
 * every customer who still waits, a page per job. Another stop or another mode ends it. A page that failed in part is
 * gone through again with the next minute, for an hour. */
export async function takeUp(raw:Env,job:Job){
 const projectId=job.projectId,env=await workflowEnvironment(raw)
 const settings=JSON.parse(await env.DB.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(projectId).first<string>('settings_json')??'{}')
 const due=settings.ai_reply_takeup as TakeUp|undefined,mode=replyMode(settings)
 if(!due||stopped(settings))return
 if(!job.after&&mode!=='off'){
  if(mode==='auto')await takeUpAiMail(env,projectId,due.at)
  await takeUpTriage(env,projectId,due.at)
  await takeUpDrafts(env,due,projectId)
 }
 const {next,failed}=await takeUpWaiting(env,projectId,mode,due,String(job.after??'')),any=failed||job.failed===true
 if(next)return sendTakeUp(env,projectId,next,any)
 if(any&&workflowNow(env)-due.resumed<giveUpMs)return
 // Every change of the settings ends the answers that are being written, so this one waits until there are none. The clock comes back.
 await saveSettings(env,projectId,old=>old.ai_reply_takeup?.resumed===due.resumed?{ai_reply_takeup:undefined}:{},()=>[],
  {sql:"NOT EXISTS(SELECT 1 FROM ai_generations WHERE project_id=? AND state IN ('queued','running'))",params:[projectId]}).catch(error=>{if(!(error instanceof HTTPException))throw error})
}
