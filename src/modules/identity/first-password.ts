import type {Env} from '../../platform/env'
import {OWNER_KEY_GRANT} from '../operator-auth/owner-signin-grant.mjs'
import {claimedInstallation} from '../../edition/agent-door/trust'
import {newLink} from '../../platform/mail-off-sign-in'
import {signinMailReaches} from './two-factor/email-step-up'
import {STEP_UP_MS} from './two-factor/state'

/** Where no Business deployed this and no mail reaches the owner, only the one-time link of whoever holds the deployment lets the owner
 * in. It sets their first password and proves nothing else: with that password they then confirm it is them everywhere.
 * `now`: this very sign-in began with such a link, less than a step-up ago. `again`: a new link is needed. Null: another way is there,
 * or the owner has shown before who they are, by a password, a mailed link or a second factor. Custody never replaces that. */
export type FirstPassword='now'|'again'|null
export async function firstPassword(env:Env,actor:{id:string;role:string},signedInAt:number|null|undefined):Promise<FirstPassword>{
 if(actor.role!=='owner'||env.H2H_LOCAL==='true'||env.RER_DEMO==='1'||claimedInstallation(env)||env.RER_INSTALLATION_ID||env.RER_BUSINESS_TRUST)return null
 const at=signedInAt&&Date.now()-signedInAt<STEP_UP_MS?signedInAt:null
 // Both kinds of link are spent at the very time that the session names as its sign-in.
 const row=await env.DB.prepare(`SELECT u.email,EXISTS(SELECT 1 FROM oa_owner_signins g WHERE g.operator_id=u.id AND g.consumed_at=?1 AND g.id NOT LIKE '${OWNER_KEY_GRANT}%' AND g.id NOT LIKE 'owner-key:%')
   OR EXISTS(SELECT 1 FROM magic_signins t WHERE t.user_id=u.id AND t.consumed_at=?1) let_in FROM users u WHERE u.id=?2
  AND NOT EXISTS(SELECT 1 FROM credentials WHERE user_id=u.id) AND NOT EXISTS(SELECT 1 FROM session_factors WHERE user_id=u.id)
  AND NOT EXISTS(SELECT 1 FROM user_factors WHERE user_id=u.id AND confirmed_at IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM bs_settings WHERE owner_id IS NOT NULL)`)
  .bind(at,actor.id).first<{email:string;let_in:number}>()
 return !row||await signinMailReaches(env,row.email)?null:row.let_in?'now':'again'
}
/** Where it is set. */
export const SECURITY_PAGE='/users/profile#security'
export const firstPasswordNeeded=(state:'now'|'again')=>`Set a password first, under Profile → Security. HappyToHelp sends no mail here, so your password is how you confirm it is you.${state==='again'?' '+newLink:''}`
