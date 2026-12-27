import {companySql,displayName,senderNameSql,workspaceMailSql} from './workspace-sender'
import type {Env} from '../../platform/env'

/** Above every mail an agent wrote, unless a person approved it and chose other words for that. */
export const plainLine='This reply was written by an AI assistant.'
/** What a workspace chose for the mail its agents write (project_settings, `agent_mail`). `line` stands only on mail that
 * the person `by` approved, so mail nobody read never says that somebody did. `false` leaves the name or the line out of all
 * of them. */
export interface AgentMailChoice {name?:string|false;line?:string|false;by?:string}
interface Row {chosen:AgentMailChoice|null;by_name:string|null;company:string}

const wordsSql=`json_object('chosen',json_extract(s.settings_json,'$.agent_mail'),
  'by_name',(SELECT name FROM users WHERE id=json_extract(s.settings_json,'$.agent_mail.by')),
  'company',coalesce(nullif(trim(${senderNameSql}),''),${companySql}))`
export const agentMailSql=(project:string)=>`(SELECT ${wordsSql} ${workspaceMailSql} WHERE w.id=${project})`

/** The two lines on top. The name is the one the owner chose, or else the company's. It is never the name an agent signed in
 * under: that can be the name of a computer. */
export function agentMailWords(row:string|null|undefined,approvers:readonly string[]){
 const {chosen,company}=JSON.parse(row??'{}') as Partial<Row>
 return {name:chosen?.name===false?'':chosen?.name||company||'Support',line:chosen?.line===false?'':chosen?.line&&chosen.by&&approvers.includes(chosen.by)?chosen.line:plainLine}
}
// Read the sender and the lines above the reply together, even during a rename.
export async function agentMailSettings(env:Env,projectId:string){
 const row=await env.DB.prepare(`SELECT e.is_enabled,e.inbound_address,e.from_address,${senderNameSql} from_name,${wordsSql} words
  ${workspaceMailSql} WHERE w.id=?`).bind(projectId).first<{is_enabled:number|null;inbound_address:string|null;from_address:string|null;from_name:string|null;words:string}>()
 const {chosen,by_name,company}=JSON.parse(row?.words??'{}') as Partial<Row>
 const choice={name:chosen?.name??null,line:chosen?.line??null,by:chosen?.line&&chosen.by?{id:chosen.by,name:by_name||'the person who chose it'}:null,company:company||'Support',plain:plainLine}
 return {choice,is_enabled:row?.is_enabled??0,inbound_address:row?.inbound_address,from_address:row?.from_address||null,from_name:row?.from_name?displayName(row.from_name):null}
}
export async function agentMailChoice(env:Env,projectId:string){
 return (await agentMailSettings(env,projectId)).choice
}
