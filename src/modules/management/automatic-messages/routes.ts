import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv,Env} from '../../../platform/env'
import {auditStatement,requestSource} from '../../audit/record'
import {defaultTriggers} from '../../integrations/triggers/templates'
import {saveSurveySettings} from '../../outcomes/survey-routes'
import {readSurveySettings} from '../../outcomes/survey-store'
import {scope} from '../common'
import {saveSettings} from '../settings-save'

export const automaticMessages=new Hono<AppEnv>()
const path='/projects/:projectId/automatic-messages'
const messages=['away_reply','request_received','ticket_solved','chat_rating','survey'] as const

/** What HappyToHelp sends a customer by itself, read from the settings that decide it. */
async function read(env:Env,projectId:string){
 const [row,saved,survey]=await Promise.all([
  env.DB.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(projectId).first<{settings_json:string}>(),
  env.DB.prepare('SELECT event,channel,brand_id,enabled FROM notification_triggers WHERE project_id=?').bind(projectId).all<{event:string;channel:string;brand_id:string;enabled:number}>(),
  readSurveySettings(env,projectId),
 ])
 const settings=JSON.parse(row?.settings_json||'{}')
 const notice=(event:string)=>{
  const rows=saved.results.filter(row=>row.event===event)
  // Without a saved default, every channel nobody wrote a template for uses the built-in one, which is on.
  const on=[...rows.map(row=>row.enabled===1),...(rows.some(row=>row.channel==='*'&&row.brand_id==='*')?[]:[true])]
  return {on:on.includes(true),partly:on.includes(true)&&on.includes(false)}
 }
 const state={away_reply:{on:settings.away_reply_enabled!==false},request_received:notice('request_received'),ticket_solved:notice('ticket_solved'),chat_rating:{on:survey.widgetEnabled},survey:{on:survey.enabled}}
 return {started_off:settings.automatic_messages?.start==='off',held:settings.automatic_notices?.held===true,messages:messages.map(id=>({id,...state[id]}))}
}

automaticMessages.get(path,async c=>{
 const actor=await scope(c,true)
 c.header('Cache-Control','no-store')
 return c.json({data:await read(c.env,actor.projectId)})
})
automaticMessages.put(path,async c=>{
 const actor=await scope(c,true),body=await c.req.json(),message=messages.find(id=>id===body?.id),on=body?.on
 if(!message||typeof on!=='boolean')throw new HTTPException(400,{message:'Choose an automatic message and whether it is on'})
 const record=(guard?:{sql:string;params:unknown[]})=>auditStatement(c.env.DB,{projectId:actor.projectId,category:'data',action:'automatic_messages.changed',actor:{type:'user',id:actor.id},source:requestSource(c),target:{type:'project',id:actor.projectId},detail:{message,on}},Date.now(),guard)
 if(message==='away_reply')await saveSettings(c.env,actor.projectId,{away_reply_enabled:on},(_old,_value,guard)=>[record(guard)])
 else if(message==='chat_rating'||message==='survey'){
  const current=await readSurveySettings(c.env,actor.projectId)
  await saveSurveySettings(c,actor,{...current,[message==='survey'?'enabled':'widgetEnabled']:on})
 }else{
  const event=defaultTriggers.find(row=>row.event===message)!,now=Date.now()
  await c.env.DB.batch([
   c.env.DB.prepare('INSERT OR IGNORE INTO notification_triggers(project_id,event,channel,brand_id,enabled,subject,body,expected_reply_time,updated_at) VALUES(?,?,?,?,?,?,?,?,?)')
    .bind(actor.projectId,event.event,event.channel,event.brand_id,on?1:0,event.subject,event.body,event.expected_reply_time,now),
   c.env.DB.prepare('UPDATE notification_triggers SET enabled=?,updated_at=? WHERE project_id=? AND event=?').bind(on?1:0,now,actor.projectId,event.event),
   record(),
  ])
 }
 return c.json({data:await read(c.env,actor.projectId)})
})
