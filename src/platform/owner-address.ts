import type {Env} from './env'

/** The owner's address is a deploy setting (H2H_SETUP_OWNER_EMAIL, else OWNER_EMAIL). Once this tool's owner has accepted a new owner of the
 * Business (edition/agent-door/business-owner.ts), the address of the one they accepted stands in its place, for every reader of the
 * setting. It counts only while that person is still the installation's owner. */
export async function withOwnerAddress<E extends Env>(env:E):Promise<E>{
 const accepted=await env.DB.prepare(`SELECT json_extract(held.settings_json,'$.accepted_owner.email') email FROM owner_setup setup
  JOIN h2h_business_project link ON link.singleton=1 AND link.owner_user_id=setup.claim_id JOIN project_settings held ON held.project_id=link.project_id
  WHERE setup.singleton=1 AND json_extract(held.settings_json,'$.accepted_owner.id')=setup.claim_id`).first<{email:string}>()
 return accepted?{...env,H2H_SETUP_OWNER_EMAIL:accepted.email}:env
}
/** The chat widget and the mail and messages that come in ask nothing about the owner. */
export const asksOwnerAddress=(path:string)=>!/^\/(?:api\/(?:identity\/widget|conversations|integrations\/email\/inbound)|widget)(?:\/|$)/.test(path)
