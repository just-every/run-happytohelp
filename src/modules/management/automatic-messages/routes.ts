import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv,Env} from '../../../platform/env'
import {companyRule} from '../../../edition/agent-door/ai-rule'
import {auditStatement,requestSource} from '../../audit/record'
import {defaultTriggers} from '../../integrations/triggers/templates'
import {saveSurveySettings} from '../../outcomes/survey-routes'
import {readSurveySettings} from '../../outcomes/survey-store'
import {scope} from '../common'
import {saveSettings} from '../settings-save'
import {answeredHere,automaticMessageIds as messages,readAutomaticMessages,turnedOff} from './state'

export const automaticMessages=new Hono<AppEnv>()
const path='/projects/:projectId/automatic-messages'
const read=async(env:Env,projectId:string)=>readAutomaticMessages(env,projectId,await companyRule(env,projectId))

automaticMessages.get(path,async c=>{
 const actor=await scope(c,true)
 c.header('Cache-Control','no-store')
 return c.json({data:await read(c.env,actor.projectId)})
})
automaticMessages.put(path,async c=>{
 const actor=await scope(c,true),body=await c.req.json()
 // The answer to "you chose to be asked first, and these still go out": those named go off together, the rest is kept.
 if(Array.isArray(body?.turn_off)){
  const ids=messages.filter(id=>body.turn_off.includes(id))
  if(ids.length!==body.turn_off.length)throw new HTTPException(400,{message:'Choose which automatic messages to turn off'})
  const rule=await companyRule(c.env,actor.projectId),off=turnedOff(c.env,{projectId:actor.projectId,actorId:actor.id,source:requestSource(c)},ids)
  await saveSettings(c.env,actor.projectId,old=>({...off.patch,...answeredHere(old,rule)}),(_old,_value,guard)=>off.statements(guard))
  return c.json({data:await read(c.env,actor.projectId)})
 }
 const message=messages.find(id=>id===body?.id),on=body?.on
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
