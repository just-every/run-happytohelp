import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {appearanceSettings} from '../../modules/management/appearance-settings'
import {moneyIn} from '../../modules/conversations/money/ticket'
import {starterTool,type StarterWrite} from './starter-help'

/** The workspace's public face, written through the same validation as Settings → Appearance:
 * brand name and colour, welcome message and the public support details. Everything else in
 * Settings (mail, availability switches, domains, security) stays with people. */
const text=(max:number)=>({type:'string' as const,maxLength:max})
const input={brand_name:text(300),welcome_message:text(1000),support_phone:text(40),support_address:text(300),support_hours:text(10000),
 support_email:text(254),support_website:text(2000),primary_color:text(7)}

const settingsUpdate:StarterWrite={
 name:'settings.update',title:'Update the workspace brand and public support details',
 description:'Set the brand name, brand colour (#RRGGBB), chat welcome message and public support phone, address, hours, email or website through the same checks as Settings. Send only the fields to change; an empty string resets a field. It sends nothing and changes no mail, availability or security setting. A welcome message about money is refused: a person sets it in Settings.',
 kind:'settings',clauses:['IDENTITY-001','ACCESS-001'],
 input,required:[],
 output:{settings:{type:'object',properties:{updated:{type:'array',items:{type:'string'}}},required:['updated'],additionalProperties:false}},
 async plan(_env,_ctx,args){return {permission:'settings.manage',name:'Workspace brand and public details',items:Object.entries(args).filter(([key])=>key in input).map(([key,value])=>`${key}: ${String(value)||'(reset)'}`)}},
 async write(env:Env,actor,args,authority:NativeAgentAuthority){
  const patch=appearanceSettings(Object.fromEntries(Object.entries(args).filter(([key])=>key in input)))
  if(!Object.keys(patch).length)throw new HTTPException(400,{message:'Send at least one setting'})
  // Every visitor reads the welcome, and nobody reads it first.
  const welcome=typeof patch.welcome_message==='string'?(await moneyIn(env,actor.projectId,null,patch.welcome_message)).reading:null
  if(welcome?.gives)throw new HTTPException(400,{message:`welcome_message: words that give, refuse or change no money, and name no price that is not published. Nothing was saved, because ${welcome.why}. A person can set this one in Settings`})
  const {sql,params,operationId}=authority[nativeAgentAuthority]
  const row=await env.DB.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(actor.projectId).first<{settings_json:string}>()
  const snapshot=row?.settings_json??'{}',old=JSON.parse(snapshot)
  // A colour the owner or manager now chooses is no longer the one setup picked by default.
  const value={...old,...patch,...('primary_color' in patch&&old.derived?{derived:{...old.derived,colour:false}}:{})}
  // The settings write depends on its native receipt, which exists only if the sponsor's authority and the exact
  // settings snapshot still hold in this transaction.
  const guard={sql:`EXISTS(${sql}) AND coalesce((SELECT settings_json FROM project_settings WHERE project_id=?),'{}')=?`,params:[...params,actor.projectId,snapshot]}
  const [receipt,saved]=await env.DB.batch([
   agentOperation(env,authority,'settings',actor.projectId,guard,{fields:Object.keys(patch)}),
   env.DB.prepare('INSERT INTO project_settings(project_id,settings_json,updated_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM h2h_agent_operations WHERE id=? AND project_id=?) ON CONFLICT(project_id) DO UPDATE SET settings_json=excluded.settings_json,updated_at=excluded.updated_at').bind(actor.projectId,JSON.stringify(value),Date.now(),operationId,actor.projectId),
  ])
  if(!receipt.meta.changes||!saved.meta.changes)throw new HTTPException(409,{message:'Workspace settings or your permissions changed. Read them again and retry.'})
  return {id:actor.projectId,result:{settings:{updated:Object.keys(patch)}}}
 },
}

export const settingsUpdateTools=(env:Env)=>[starterTool(env,settingsUpdate)]
