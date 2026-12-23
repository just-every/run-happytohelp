import type {Env} from '../../platform/env'
import type {PolicyDocument} from '../../vendor/agent-base/modules/agent-door/policy/document'
import {customerRule} from './ai-rule'
import {quietStart} from '../../modules/management/automatic-messages/start'

/** A company that asks before customer messages gets a new installation that sends none by itself. The rule is the one
 * its Business signed, or on an installation without a Business the one its owner set under Agents. */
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
 if(document&&customerRule(document))await env.DB.batch(quietStart(env,row.project_id,env.RER_OWNER_CLAIM_ISSUER?'business_rule':'company_rule'))
}
