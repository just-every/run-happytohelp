import type {Env} from '../../platform/env'
import {startEnv} from '../../platform/start-env'
import {emailConfigured} from './email-config'
import {ownerRelayMail,relayConfigured} from './rer-relay-mail'
import {ownerOnlyMail} from './rer-mail-contract'

/** Email is off by MAIL_MODE=off alone: a provider with its sender and key is here and would send without it. Off stays off.
 * This only finds the mode that would turn it on, so that whoever looks for the reason does not have to search for it. */
export function heldOffMode(env:Env):'rer'|'own'|null{
 if(env.MAIL_MODE!=='off')return null
 const mode=env.MAIL_PROVIDER==='rer'?'rer':'own',on=startEnv<Env>({...env,MAIL_MODE:mode})
 if(!on)return null
 const sends=ownerRelayMail(on)?relayConfigured(on):emailConfigured(ownerOnlyMail(on)?{...on,MAIL_RECIPIENTS:undefined}:on)
 return sends?mode:null
}
/** The same in words, with the one command, or null when email is off for any other reason or on. */
export function heldOff(env:Env){
 const mode=heldOffMode(env)
 return mode&&`An email provider is set up, but MAIL_MODE=off keeps email off, so nothing is sent. To turn it on, run “rer deploy --environment production --set-secret MAIL_MODE=${mode}” in the folder HappyToHelp was deployed from.`
}
