import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {decide} from '../../vendor/agent-base/modules/agent-door/policy/decide'
import {CATALOGUE_V2} from '../../vendor/agent-base/modules/agent-door/policy/catalogue'
import type {PolicyDocument} from '../../vendor/agent-base/modules/agent-door/policy/document'
import {replyMode,type BusinessRule} from '../../modules/ai-support/reply-mode'
import {replyModeChange,withReplyModeSince} from '../../modules/management/reply-mode-change'
import {saveSettings} from '../../modules/management/settings-save'
import {turnedOff,type AutomaticMessage} from '../../modules/management/automatic-messages/state'
import {workflowNow} from '../../modules/workflows/clock'
import {linkedProject,nativeProjectPerson} from './people'

/** What a signed policy says of an ordinary message to a known customer, the question an agent's reply is asked too:
 * it asks first, it allows none, or it lets them go. The assistant is no agent of the Business, so a rule for one named
 * agent does not name it, and nobody counts its messages, so a number a day frees nothing. */
export function customerRule(document:PolicyDocument|null):BusinessRule|null{
 const cls=document?.catalogue===CATALOGUE_V2?'customer-send' as const:'external' as const
 const said=[0,Infinity].map(used=>decide({document,revision:null,usageToday:()=>used,
  call:{seed:'happytohelp',specialist:null,agent:'',classes:[{class:cls,facts:{measure:1,counterparty:'known'}}]}}).result)
 return said.includes('blocked')?'blocked':said.includes('approval')?'approval':null
}

/** The company's rule on messages to customers as it stands for this workspace: the one its Business signed, or without a
 * Business the one its owner set under Agents. */
export async function companyRule(env:Env,projectId:string):Promise<BusinessRule|null>{
 const row=await env.DB.prepare(`SELECT s.local_document,json_extract(p.settings_json,'$.ai_reply_rule.rule') rule FROM h2h_business_project b
  LEFT JOIN agent_door_state s ON s.id=1 LEFT JOIN project_settings p ON p.project_id=b.project_id WHERE b.singleton=1 AND b.project_id=?`).bind(projectId).first<{local_document:string|null;rule:BusinessRule|null}>()
 if(!row)return null
 return env.RER_OWNER_CLAIM_ISSUER?row.rule:row.local_document?customerRule(JSON.parse(row.local_document)):null
}

interface Standing{envelope:string;project_id:string;settings_json:string|null}
/** The Business's rule reaches the assistant through the one mode every automatic path already reads. A rule that begins
 * turns auto into draft; the end of the rule gives auto back, unless somebody chose a mode here meanwhile. In between
 * nothing is written, so a later choice of the owner stands until his rule changes. Without a Business nothing happens.
 * It runs when a policy is delivered, and each minute (`standing`) for a store that was updated or linked with a rule
 * already there. Where that rule asks before customer messages, its owner had chosen before this version could follow him:
 * the away message and the rating request in chat go off then, once. A rule delivered from now on turns neither off;
 * the owner is asked instead. `automatic_messages.business_rule` says that this is settled, whatever anybody turns on later. */
export async function followBusinessRule(env:Env,standing=false):Promise<void>{
 for(let attempt=0;attempt<17;attempt++){
  const row=await env.DB.prepare(`SELECT s.envelope,b.project_id,p.settings_json FROM agent_door_state s JOIN h2h_business_project b ON b.singleton=1
   LEFT JOIN project_settings p ON p.project_id=b.project_id WHERE s.id=1 AND s.envelope IS NOT NULL`).first<Standing>()
  if(!row)return
  const policy=JSON.parse(row.envelope),settings=JSON.parse(row.settings_json??'{}')
  if(!env.RER_OWNER_CLAIM_ISSUER||policy.iss!==env.RER_OWNER_CLAIM_ISSUER||policy.sub!==env.RER_OWNER_CLAIM_INSTALLATION_ID)return
  const rule=customerRule(policy.document),known:BusinessRule|null=settings.ai_reply_rule?.rule??null
  const settle=rule==='approval'&&!settings.automatic_messages?.business_rule
  if(rule===known&&!settle)return
  const off=settle&&(standing||rule===known)?await neverChosen(env,row.project_id,settings):[]
  const quiet=turnedOff(env,{projectId:row.project_id,actorId:null,source:'rer'},off)
  // An update can find a rule that already stood when its owner chose a mode here. That choice is the later word.
  const chosen=rule&&!known&&replyMode(settings)==='auto'&&settings.ai_reply_mode_since>=(policy.adopted_at+1)*1000&&await ownerChose(env,row.project_id)
  const follow=(old:any)=>{
   if(rule===known)return {}
   const mode=replyMode(old),held=old.ai_reply_rule?.held===true
   if(!rule)return {ai_reply_rule:undefined,...(held&&mode==='draft'?{ai_reply_mode:'auto'}:{})}
   const holds=mode==='auto'&&!chosen
   return {ai_reply_rule:{rule,held:holds||held&&mode==='draft'},...(holds?{ai_reply_mode:'draft'}:{})}
  }
  try{
   await saveSettings(env,row.project_id,old=>({...withReplyModeSince(old,follow(old),workflowNow(env)),...quiet.patch,
     ...(settle?{automatic_messages:{...old.automatic_messages,business_rule:{at:Date.now(),off}}}:{})}),
    (old,value,guard)=>[...replyModeChange(env.DB,{projectId:row.project_id,actorId:null,source:'rer'},replyMode(old),replyMode(value),guard),...quiet.statements(guard)],
    // Both what was decided and what it was decided from: a newer policy or choice is read again.
    {sql:"EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND envelope=?) AND COALESCE((SELECT settings_json FROM project_settings WHERE project_id=?),'{}')=?",params:[row.envelope,row.project_id,row.settings_json??'{}']})
   return
  }catch(error){if(!(error instanceof HTTPException))throw error}
 }
 throw new Error('AI replies could not follow the Business policy')
}

async function ownerChose(env:Env,projectId:string){
 const last=await env.DB.prepare("SELECT actor_id FROM audit_events WHERE project_id=? AND action='ai.reply_mode_changed' ORDER BY at DESC,rowid DESC LIMIT 1").bind(projectId).first<{actor_id:string|null}>()
 return !!last?.actor_id&&last.actor_id===(await linkedProject(env))?.owner_user_id
}

/** Which of the two are on only because they start on. Turning one on again is the owner's own yes to it, whenever it was:
 * a policy's date says nothing here, as every revision moves it. In a workspace that started off, whatever is on was
 * turned on by a person. The rating's event also records other survey settings, so it counts only after an off. */
async function neverChosen(env:Env,projectId:string,settings:any):Promise<AutomaticMessage[]>{
 const on=[...(settings.away_reply_enabled!==false?['away_reply' as const]:[]),...(settings.csat_widget_enabled!==false?['chat_rating' as const]:[])]
 if(!on.length||settings.automatic_messages?.start==='off')return []
 const owner=(await linkedProject(env))?.owner_user_id
 const {results}=await env.DB.prepare(`SELECT action,actor_id,coalesce(json_extract(detail_json,'$.message'),'chat_rating') message,coalesce(json_extract(detail_json,'$.on'),json_extract(detail_json,'$.widgetEnabled')) turned FROM audit_events
  WHERE project_id=? AND (action='csat.settings.updated' OR action='automatic_messages.changed' AND json_extract(detail_json,'$.message') IN ('away_reply','chat_rating')) ORDER BY at DESC,rowid DESC LIMIT 200`).bind(projectId).all<{action:string;actor_id:string|null;message:string;turned:number|null}>()
 return on.filter(id=>{
  const said=results.filter(row=>row.message===id),last=said[0]
  return !(last?.turned&&owner&&last.actor_id===owner&&(last.action==='automatic_messages.changed'||said.some(row=>row.turned===0)))
 })
}

/** Only the owner's own word outweighs his Business's rule, from a sign-in that shows it is he, as for an approval. */
export async function speaksForBusiness(env:Env,projectId:string,userId:string){
 const link=await linkedProject(env)
 return link?.project_id===projectId&&link.owner_user_id===userId&&!!await nativeProjectPerson(env,userId,false)
}
