import type {Env} from '../../../platform/env'
import type {SavedApproval} from '../../../vendor/agent-base/modules/agent-door/approvals'
import {changedDrafts} from './drafts'
import {refusedAnswers} from './refused'
import {marker,sentenceWith,stands} from './words'

/** One correction of the owner or a teammate: as it was made, or what an agent kept from it. */
export interface Correction {
 id:string;at:number;by:'owner'|'teammate'
 /** no: a refused text with a reason. own_words: a person answered in words of their own. changed: a person changed a draft. learned: an agent kept it. */
 how:'no'|'own_words'|'changed'|'learned'
 place:'here'|'desk';ticket:string|null;number:string|null
 wrote:string|null;note:string|null;sent:string|null
 /** What the agent kept from it, in one line. */
 says:string|null
 /** The exact words that were corrected. */
 wrong:string[]
 /** Older answers that the agent said mean the same: ids of messages here, numbers of tickets in the other desk. */
 older:string[]
 /** For these people alone. */
 only:boolean;people:string[]
 /** Whether its words may not go out again without a person's yes. */
 stops:boolean
 saved?:SavedApproval
}
interface KeptRow {id:string;source:string|null;place:'here'|'desk';ticket_id:string|null;number:string|null;customer:string|null;contact:string|null;only_here:number;made_by:'owner'|'teammate';made_at:number;says:string;instead_json:string;older_json:string;ended:string|null}

/** Everything that was corrected and still counts, the newest first. What an agent kept takes the place of the correction it came from. */
export async function corrections(env:Env,projectId:string,origin:string):Promise<Correction[]>{
 const [{results},refused,changed]=await Promise.all([
  env.DB.prepare('SELECT k.*,(SELECT contact_id FROM conversations WHERE id=k.ticket_id AND project_id=k.project_id) contact FROM owner_corrections k WHERE k.project_id=?').bind(projectId).all<KeptRow>(),
  refusedAnswers(env,projectId,origin),changedDrafts(env,projectId)])
 const settled=new Set(results.map(row=>row.source))
 const kept=results.filter(row=>!row.ended).map((row):Correction=>({id:row.id,at:row.made_at,by:row.made_by,how:'learned',place:row.place,ticket:row.ticket_id,number:row.number,wrote:null,note:null,sent:null,says:row.says,
  wrong:JSON.parse(row.instead_json),older:JSON.parse(row.older_json),only:row.only_here===1,people:[row.contact??row.customer].filter(id=>id!==null),stops:true}))
 // One answer by hand can follow a refused request and a draft on the same ticket. It is one correction.
 const refusedOn=new Set(refused.map(item=>item.ticket))
 return [...kept,...refused.filter(item=>!settled.has(item.id)),...changed.filter(item=>!settled.has(item.id)&&!refusedOn.has(item.ticket))].sort((a,b)=>b.at-a.at)
}
/** Whether it counts for a text to these people. */
export const countsFor=(item:Correction,people:readonly string[])=>!item.only||item.people.some(id=>people.includes(id))

export interface Found {item:Correction;words:string}
/** The first corrected words that stand in a text to these people. A refused text that nobody settled yet can hold sentences that were never
 * wrong: one that a person sent or approved since goes again. What an agent kept as wrong stays so until the owner corrects it anew or removes
 * the line, for a yes to one marked request is for that customer alone. */
export async function correctedIn(env:Env,projectId:string,list:readonly Correction[],text:string,people:readonly string[]):Promise<Found|null>{
 for(const item of list){
  if(!item.stops||!countsFor(item,people))continue
  for(const words of item.wrong)if(stands(text,words)&&(item.how==='learned'||!await sentSince(env,projectId,sentenceWith(text,words),item.at)))return {item,words}
 }
 return null
}
async function sentSince(env:Env,projectId:string,sentence:string,at:number){
 const word=marker(sentence)
 const [written,approved]=await env.DB.batch<{content:string}>([
  env.DB.prepare(`SELECT m.content FROM messages m WHERE m.project_id=? AND m.created_at>? AND instr(m.content,?)>0 AND m.actor_role IN ('owner','admin','operator') AND m.erased_at IS NULL
   AND NOT EXISTS(SELECT 1 FROM message_authorship a WHERE a.message_id=m.id AND a.project_id=m.project_id AND a.source_kind='business-agent') ORDER BY m.created_at DESC LIMIT 100`).bind(projectId,at,word),
  env.DB.prepare(`SELECT json_extract(saved,'$.args.content') content FROM agent_door_approvals WHERE state='executed' AND json_extract(saved,'$.tombstone') IS NULL AND json_type(saved,'$.args.ask_owner') IS NULL AND json_extract(approvals,'$[#-1].at')>? AND instr(json_extract(saved,'$.args.content'),?)>0 ORDER BY rowid DESC LIMIT 100`).bind(new Date(at).toISOString(),word),
 ])
 return [...written!.results,...approved!.results].some(row=>row.content&&stands(row.content,sentence))
}
