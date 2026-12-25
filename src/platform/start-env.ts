import type {Env} from './env'
import {asksOnly} from './business-ask'
import {underAccessSetting} from '../vendor/agent-base/modules/business-access/setting.mjs'
import {rerSelected} from '../modules/integrations/rer-mail-contract'

/** Deploy settings the Worker applies at start, for every handler. rer deploys them as declared (deploy.json).
 * - H2H_PUBLIC_ORIGIN, the custom address that replaces the origin rer binds as APP_ORIGIN for every link this
 *   Worker writes. rer still deploys, checks and claims the Worker on workers.dev.
 * - Base's mail names for an own provider (MAIL_PROVIDER=resend, sendgrid or cloudflare with MAIL_FROM and
 *   MAIL_API_KEY, which rer's deploy checks) stand in for HappyToHelp's EMAIL_* names when those are not set. */
export const startFault='H2H_PUBLIC_ORIGIN must be an exact HTTPS origin, without credentials, path, query or fragment. Fix it in the deploy settings and deploy again.'
const started=new WeakMap<object,Env|null>()
const set=(value:unknown):value is string=>typeof value==='string'&&value.trim()!==''
/** A Business that may only ask relays no mail here: a sign-in link it carries could be opened on the way. */
const relayOff={MAIL_MODE:'off',MAIL_PROVIDER:'none',MAIL_RELAY_URL:'',MAIL_API_KEY:''}
/** The names Run Edit Run's own hosting goes by here. They give it a part in recovery and in framing the pages, so they go too. */
const unmanaged=<E extends Env>(env:E):E=>Object.fromEntries(Object.entries(env).filter(([name])=>!['RER_INSTALLATION_ID','RER_MANAGEMENT_ORIGIN'].includes(name))) as E
const ownProviders=['resend','sendgrid','cloudflare']

function exactOrigin(value:string){
 let url:URL|undefined
 try{url=new URL(value)}catch{}
 return url&&url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&url.origin===value?url.origin:null
}

function ownMail(env:Env){
 const provider=String(env.MAIL_PROVIDER??'').trim().toLowerCase()
 if(env.MAIL_MODE&&env.MAIL_MODE!=='own'||!ownProviders.includes(provider))return {}
 const paired:Record<string,string>={}
 if(!set(env.EMAIL_PROVIDER))paired.EMAIL_PROVIDER=provider
 if(!set(env.EMAIL_FROM)&&set(env.MAIL_FROM))paired.EMAIL_FROM=env.MAIL_FROM
 if(!set(env.EMAIL_API_KEY)&&set(env.MAIL_API_KEY))paired.EMAIL_API_KEY=env.MAIL_API_KEY
 if(!set(env.EMAIL_ACCOUNT_ID)&&set(env.MAIL_ACCOUNT_ID))paired.EMAIL_ACCOUNT_ID=env.MAIL_ACCOUNT_ID
 return paired
}

/** The bindings with the start settings applied; null when H2H_PUBLIC_ORIGIN is present but not an exact HTTPS origin. */
export function startEnv<E extends Env>(env:E):E|null{
 if(started.has(env))return started.get(env) as E|null
 const bound=env
 env=underAccessSetting(env)
 if(asksOnly(env))env=unmanaged(env)
 const value=env.H2H_PUBLIC_ORIGIN,origin=set(value)?exactOrigin(value.trim()):undefined
 const mail=asksOnly(env)&&rerSelected(env)?relayOff:ownMail(env)
 const result=origin===null?null:origin||Object.keys(mail).length?{...env,...mail,...(origin?{APP_ORIGIN:origin}:{})}:env
 started.set(bound,result)
 return result
}

/** The same bindings for a page that reads them on its own, outside a handler: what the owner took away from the Business is not there. */
export const startedEnv=<E extends Env>(env:E):E=>startEnv(env)??env
