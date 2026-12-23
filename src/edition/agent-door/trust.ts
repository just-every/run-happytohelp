import type {Trust} from '../../vendor/agent-base/modules/agent-door/index.ts'
import type {Env} from '../../platform/env'

/** The verified owner-claim installation that installer and hosted-owner authority key on.
 * Managed hosting also sets RER_INSTALLATION_ID to it; a self-hosted rer deploy leaves that unset. */
export function claimedInstallation(env:Env):string|null{
 const id=env.RER_OWNER_CLAIM_INSTALLATION_ID
 return typeof id==='string'&&id&&(!env.RER_INSTALLATION_ID||env.RER_INSTALLATION_ID===id)?id:null
}

/** The installation that natively approved grants belong to. Managed hosting names it; an ordinary
 * `rer deploy` has no such name, so its own address stands in. Moving to another address ends its grants. */
export function grantInstallation(env:Env):string|null{
 if(typeof env.RER_INSTALLATION_ID==='string'&&env.RER_INSTALLATION_ID)return env.RER_INSTALLATION_ID
 return typeof env.APP_ORIGIN==='string'&&URL.canParse(env.APP_ORIGIN)?new URL(env.APP_ORIGIN).origin:null
}

export function isManagedInstallation(env:Env):boolean{
 return Boolean(env.RER_INSTALLATION_ID&&claimedInstallation(env))
}

export function installationTrust(env:Env,origin:string):Trust|null{
 const values=[env.RER_OWNER_CLAIM_ISSUER,env.RER_OWNER_CLAIM_INSTALLATION_ID,env.RER_OWNER_CLAIM_APP_ORIGIN,env.RER_OWNER_CLAIM_PUBLIC_KEYS]
 if(values.every(value=>value===undefined||value===''))return null
 if(env.RER_MANAGEMENT_ORIGIN&&env.RER_MANAGEMENT_ORIGIN!==env.RER_OWNER_CLAIM_ISSUER)throw new Error('Owner-claim issuer differs from installation issuer')
 if(values.some(value=>typeof value!=='string'||!value)||env.RER_OWNER_CLAIM_APP_ORIGIN!==origin||env.RER_INSTALLATION_ID&&env.RER_INSTALLATION_ID!==env.RER_OWNER_CLAIM_INSTALLATION_ID)throw new Error('Incomplete or conflicting owner-claim trust')
 return {issuer:String(env.RER_OWNER_CLAIM_ISSUER),installationId:String(env.RER_OWNER_CLAIM_INSTALLATION_ID),appOrigin:origin,publicKeys:JSON.parse(String(env.RER_OWNER_CLAIM_PUBLIC_KEYS))}
}
