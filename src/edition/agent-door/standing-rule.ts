import type {Env} from '../../platform/env'
import {readAutomaticMessages,type AutomaticMessage} from '../../modules/management/automatic-messages/state'
import {linkedProject} from './people'

/** An update can find a rule that already asks before customer messages: its owner chose to be asked first before this
 * version could follow him. That workspace gets the quiet a new one starts with, once. Every message HappyToHelp sends
 * by itself goes off, except one its owner turned on himself. `automatic_messages.business_rule` says that this is
 * settled, whatever anybody turns on later. A rule that comes from now on settles it with nothing turned off. */
export const settled=(settings:any)=>!!settings.automatic_messages?.business_rule
export const settledNow=(settings:any,off:AutomaticMessage[])=>({automatic_messages:{...settings.automatic_messages,business_rule:{at:Date.now(),off}}})

/** Those that are on although the owner never turned them on. All but the survey start on, so saving other rating
 * settings or new words for an email is no yes to one, and neither is what an admin turned on. In a workspace that
 * started off, whatever is on was turned on by a person. A policy's date says nothing here, as every revision moves it. */
export async function neverChosen(env:Env,projectId:string,settings:any):Promise<AutomaticMessage[]>{
 if(settings.automatic_messages?.start==='off')return []
 const [{messages},link,{results}]=await Promise.all([readAutomaticMessages(env,projectId),linkedProject(env),
  env.DB.prepare(`SELECT action,actor_id,detail_json FROM audit_events WHERE project_id=? AND action IN ('automatic_messages.changed','csat.settings.updated') ORDER BY at,rowid`)
   .bind(projectId).all<{action:string;actor_id:string|null;detail_json:string}>()])
 return messages.filter(message=>message.on).map(message=>message.id).filter(id=>{
  let on=id!=='survey',chosen=false
  for(const row of results){
   const detail=JSON.parse(row.detail_json),named=row.action==='automatic_messages.changed'
   const now=named?detail.message===id?detail.on:undefined:id==='chat_rating'?detail.widgetEnabled:id==='survey'?detail.enabled:undefined
   if(typeof now!=='boolean')continue
   chosen=now&&(chosen||(named||!on)&&!!row.actor_id&&row.actor_id===link?.owner_user_id)
   on=now
  }
  return !chosen
 })
}
