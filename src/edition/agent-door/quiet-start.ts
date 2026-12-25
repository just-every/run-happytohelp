import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import type {PolicyDocument} from '../../vendor/agent-base/modules/agent-door/policy/document'
import {customerRule,followBusinessRule,followLimits} from './ai-rule'
import {asksOnly} from '../../platform/business-ask'
import {neverChosen,settled,settledNow} from './standing-rule'
import {quietStart} from '../../modules/management/automatic-messages/start'
import {turnedOff} from '../../modules/management/automatic-messages/state'
import {saveSettings} from '../../modules/management/settings-save'

/** A company that asks before customer messages gets a new installation that sends none by itself. The rule is the one
 * its Business signed, or on an installation without a Business the one its owner set under Agents. A new installation
 * paired to a Business starts so whatever the rule says. */
export async function startUnderCompanyRule(env:Env):Promise<void>{
 const row=await env.DB.prepare('SELECT s.envelope,s.local_document,b.project_id FROM agent_door_state s JOIN h2h_business_project b ON b.singleton=1 WHERE s.id=1')
  .first<{envelope:string|null;local_document:string|null;project_id:string}>()
 if(!row)return
 let document:PolicyDocument|null=null
 if(env.RER_OWNER_CLAIM_ISSUER){
  const policy=row.envelope?JSON.parse(row.envelope):null
  if(policy?.iss!==env.RER_OWNER_CLAIM_ISSUER||policy?.sub!==env.RER_OWNER_CLAIM_INSTALLATION_ID)return
  document=policy.document
 }else if(row.local_document)document=JSON.parse(row.local_document)
 if(!document)return
 if(customerRule(document))await env.DB.batch(quietStart(env,row.project_id,env.RER_OWNER_CLAIM_ISSUER?'business_rule':'company_rule'))
 // A first deploy without the Business's grant names no Business, so that installation is seen here first: nobody has written yet.
 else if(env.RER_OWNER_CLAIM_ISSUER&&env.RER_DEMO!=='1'&&!await env.DB.prepare('SELECT 1 FROM conversations WHERE project_id=? LIMIT 1').bind(row.project_id).first())
  await env.DB.batch(quietStart(env,row.project_id,'new_business'))
}

/** The company's rule as it reaches this workspace. `standing`: it may have been here before this version, so the
 * messages HappyToHelp sends by itself go off with it once. Whatever changes the rule settles the one that stood first. */
export async function followCompanyRule(env:Env,standing=false):Promise<void>{
 if(env.RER_OWNER_CLAIM_ISSUER)return followBusinessRule(env,standing)
 if(asksOnly(env))await followLimits(env)
 return followLocalRule(env,standing)
}

/** Without a Business there is only that to settle: the assistant's mode is the owner's own here. */
async function followLocalRule(env:Env,standing:boolean):Promise<void>{
 for(let attempt=0;attempt<17;attempt++){
  const row=await env.DB.prepare(`SELECT s.local_document,b.project_id,p.settings_json FROM agent_door_state s JOIN h2h_business_project b ON b.singleton=1
   LEFT JOIN project_settings p ON p.project_id=b.project_id WHERE s.id=1 AND s.local_document IS NOT NULL`).first<{local_document:string;project_id:string;settings_json:string|null}>()
  if(!row)return
  const settings=JSON.parse(row.settings_json??'{}')
  if(settled(settings)||customerRule(JSON.parse(row.local_document))!=='approval')return
  const off=standing?await neverChosen(env,row.project_id,settings):[],quiet=turnedOff(env,{projectId:row.project_id,actorId:null,source:'system'},off)
  try{
   await saveSettings(env,row.project_id,old=>({...quiet.patch,...settledNow(old,off)}),(_old,_value,guard)=>quiet.statements(guard),
    {sql:"EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND local_document=?) AND COALESCE((SELECT settings_json FROM project_settings WHERE project_id=?),'{}')=?",params:[row.local_document,row.project_id,row.settings_json??'{}']})
   return
  }catch(error){if(!(error instanceof HTTPException))throw error}
 }
 throw new Error('Automatic messages could not follow the company rule')
}
