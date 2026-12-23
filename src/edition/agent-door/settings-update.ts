import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {appearanceSettings} from '../../modules/management/appearance-settings'
import {moneySaid} from './money-look'
import {decidePublicWords,publicMoneyInput} from './public-words'
import {starterTool,type StarterWrite} from './starter-help'

/** The workspace's public face, written through the same validation as Settings → Appearance:
 * brand name and colour, welcome message and the public support details. Everything else in
 * Settings (mail, availability switches, domains, security) stays with people. */
const text=(max:number)=>({type:'string' as const,maxLength:max})
const fields={brand_name:text(300),welcome_message:text(1000),support_phone:text(40),support_address:text(300),support_hours:text(10000),
 support_email:text(254),support_website:text(2000),primary_color:text(7)}
const given=(args:Record<string,unknown>)=>Object.entries(args).filter(([key])=>Object.hasOwn(fields,key))

const settingsUpdate:StarterWrite={
 name:'settings.update',title:'Update the workspace brand and public support details',
 description:'Set the brand name, brand colour (#RRGGBB), chat welcome message and public support phone, address, hours, email or website through the same checks as Settings. Send only the fields to change; an empty string resets a field. It sends nothing and changes no mail, availability or security setting. With a welcome message, say in money what it does about money: one that decides something about money is set by a person in Settings.',
 kind:'settings',clauses:['IDENTITY-001','ACCESS-001'],
 input:{...fields,...publicMoneyInput},required:[],
 output:{settings:{type:'object',properties:{updated:{type:'array',items:{type:'string'}}},required:['updated'],additionalProperties:false}},
 async plan(_env,_ctx,args){return {permission:'settings.manage',name:'Workspace brand and public details',items:given(args).map(([key,value])=>`${key}: ${String(value)||'(reset)'}`)}},
 // Every visitor reads the welcome, and nobody reads it first.
 amend:(env,ctx,actor,args)=>decidePublicWords(env,'happytohelp.settings.update',args,ctx,actor.projectId,['welcome_message']),
 async write(env:Env,actor,args,authority:NativeAgentAuthority){
  const patch=appearanceSettings(Object.fromEntries(given(args)))
  if(!Object.keys(patch).length)throw new HTTPException(400,{message:'Send at least one setting'})
  const {sql,params,operationId,ctx}=authority[nativeAgentAuthority]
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
   ...moneySaid(env,ctx,args,{projectId:actor.projectId,tool:'happytohelp.settings.update',target:{type:'project',id:actor.projectId}},{sql:'EXISTS(SELECT 1 FROM h2h_agent_operations WHERE id=?)',params:[operationId]}),
  ])
  if(!receipt.meta.changes||!saved.meta.changes)throw new HTTPException(409,{message:'Workspace settings or your permissions changed. Read them again and retry.'})
  return {id:actor.projectId,result:{settings:{updated:Object.keys(patch)}}}
 },
}

export const settingsUpdateTools=(env:Env)=>[starterTool(env,settingsUpdate)]
