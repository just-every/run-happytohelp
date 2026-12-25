import {HTTPException} from 'hono/http-exception'
import type {AuditSource} from '../audit/record'
import {auditStatement} from '../audit/record'
import {chosenMode,stopped,type AiReplyMode} from '../ai-support/reply-mode'
import type {Env} from '../../platform/env'
import {workflowNow} from '../workflows/clock'
import {saveSettings,type SettingsGuard} from './settings-save'
import {turnedOff,type AutomaticMessage} from './automatic-messages/state'

/** A mode change also records when it happened (`ai_reply_mode_since`, the message clock), so automatic
 * replies answer only visitor turns written after the latest switch: a turn from a draft or off period is
 * never answered later. Saving without a change keeps both keys as they are. While agents are stopped or paused
 * the choice waits beside the off that stands, and comes with Resume, for turns written since the stop. */
export function withReplyModeSince(old:any,patch:Record<string,unknown>,now:number){
 if(!('ai_reply_mode' in patch))return patch
 const held=stopped(old),{ai_reply_mode:mode,...rest}=patch,changed=mode!==chosenMode(old).mode
 if(held&&held.by!=='detached')return changed?{...rest,ai_reply_stopped:{...held,mode,since:held.at}}:rest
 return changed?{...patch,ai_reply_mode_since:now}:patch
}

/** Nothing the Business or the Agents page does ends a Stop that detached this installation. A mode that somebody
 * chooses here afterwards does, off included. `past`: the last policy signed until then, since a later pause holds anew. */
const startsAgain=(old:any,patch:Record<string,unknown>,past:number)=>'ai_reply_mode' in patch&&stopped(old)?.by==='detached'?{...patch,ai_reply_stopped:{ended:true,past}}:patch

/** Whoever chooses another mode after Resume ends what is still being taken up: only turns written from then on count. */
const endsTakeUp=(patch:Record<string,unknown>)=>'ai_reply_mode_since' in patch?{...patch,ai_reply_takeup:undefined}:patch

/** A mode somebody chooses here. The latest word counts, so the owner may choose auto after his Business began to ask;
 * nobody else outweighs its rule. Whatever is chosen is then no longer the rule's to give back. */
function chosenHere(old:any,patch:Record<string,unknown>,speaksForBusiness:boolean){
 const rule=old.ai_reply_rule
 if(!rule||!('ai_reply_mode' in patch))return patch
 if(patch.ai_reply_mode==='auto'&&chosenMode(old).mode!=='auto'&&!speaksForBusiness)throw new HTTPException(403,{message:`Your Business ${rule.rule==='blocked'?'does not allow customer messages':'asks before customer messages'}, so only its owner can let AI answer by itself: by changing that rule in the Business, or by choosing this while signed in here with a password or passkey`})
 return {...patch,ai_reply_rule:{...rule,held:false}}
}

/** Batched with the settings write that changes a workspace's AI reply mode: one security-log
 * event, and every queued or running generation the new mode refuses becomes cancelled (terminal:
 * never claimed, never re-sent by recovery, never admitted), so a later switch back releases nothing.
 * No `actorId`: the Business's rule changed it, and no person did. */
export function replyModeChange(db:D1Database,input:{projectId:string;actorId:string|null;source:AuditSource},from:AiReplyMode,to:AiReplyMode,guard?:SettingsGuard):D1PreparedStatement[]{
 if(from===to)return []
 return [
  auditStatement(db,{projectId:input.projectId,category:'data',action:'ai.reply_mode_changed',actor:input.actorId?{type:'user',id:input.actorId}:{type:'system'},source:input.source,target:{type:'project',id:input.projectId},detail:{from,to}},Date.now(),guard),
  ...(to==='auto'?[]:[endRefusedWork(db,input.projectId,to,`AI reply mode changed to ${to}`,guard)]),
 ]
}

/** Ends the queued and running work that `mode` refuses, with the reason. */
export const endRefusedWork=(db:D1Database,projectId:string,mode:'draft'|'off',why:string,guard?:SettingsGuard)=>db.prepare(`UPDATE ai_generations SET state='cancelled',error=?,updated_at=? WHERE project_id=? AND state IN ('queued','running') AND (kind='reply' OR ?)${guard?` AND ${guard.sql}`:''}`)
 .bind(why,new Date().toISOString(),projectId,mode==='off'?1:0,...(guard?.params??[]))

/** The one way Settings → AI is saved, by a person or by an agent for one. An agent's save commits only under the
 * authority it was admitted with, and leaves its native receipt in the same transaction. `speaksForBusiness`: this is
 * the Business owner's own word, or somebody he lets decide said yes to it. `turnOff`: automatic messages to customers
 * that whoever chooses the mode turns off in the same step. */
export async function saveAiSettings(env:Env,input:{projectId:string;actorId:string;source:AuditSource;speaksForBusiness:boolean;turnOff?:readonly AutomaticMessage[]},patch:Record<string,unknown>,
 agent?:SettingsGuard&{receipt(value:any,guard:SettingsGuard):D1PreparedStatement}){
 const off=turnedOff(env,input,input.turnOff??[]),past=await env.DB.prepare("SELECT json_extract(envelope,'$.seq') seq FROM agent_door_state WHERE id=1").first<number>('seq')??-1
 return saveSettings(env,input.projectId,old=>({...startsAgain(old,endsTakeUp(withReplyModeSince(old,chosenHere(old,patch,input.speaksForBusiness),workflowNow(env))),past),...off.patch}),(old,value,guard)=>[
  ...(agent?[agent.receipt(value,guard)]:[]),...replyModeChange(env.DB,input,chosenMode(old).mode,chosenMode(value).mode,guard),...off.statements(guard),
 ],agent)
}
