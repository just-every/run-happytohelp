import {DeskError} from './contract'
import {deskFetch} from './desk-fetch'
import {zendeskOrigin} from './zendesk'

export const ZENDESK_CALLBACK='/api/outside-desk/zendesk/callback'
/** Search takes only the general `read`. The one thing written is a ticket: a note or an answer on it. */
export const ZENDESK_SCOPES='read tickets:write'
/** The longest a public client may ask for: 48 hours for the key, 90 days for its renewal. */
const lifetimes={expires_in:172800,refresh_token_expires_in:7776000}
export interface TokenGrant {access_token:string;refresh_token?:string;expires_in?:number;refresh_token_expires_in?:number;scope?:string}

export function zendeskConsentUrl(account:string,clientId:string,redirectUri:string,state:string,challenge:string){
 return zendeskOrigin(account)+'/oauth/authorizations/new?'+new URLSearchParams({response_type:'code',client_id:clientId,redirect_uri:redirectUri,scope:ZENDESK_SCOPES,state,code_challenge:challenge,code_challenge_method:'S256'})
}
async function token(account:string,body:Record<string,unknown>):Promise<TokenGrant>{
 const {status,data}=await deskFetch(zendeskOrigin(account),'/oauth/tokens',null,{method:'POST',body:{...body,...lifetimes,scope:ZENDESK_SCOPES}})
 if(status>=500)throw new DeskError('desk_unreachable',status)
 if(status<200||status>299||typeof data?.access_token!=='string')throw new DeskError('desk_reconnect',status)
 return data
}
/** A public client with PKCE: the verifier proves the request and no client secret exists. */
export const exchangeZendeskCode=(account:string,clientId:string,code:string,redirectUri:string,verifier:string)=>
 token(account,{grant_type:'authorization_code',code,client_id:clientId,redirect_uri:redirectUri,code_verifier:verifier})
export const renewZendesk=(account:string,clientId:string,refresh:string)=>token(account,{grant_type:'refresh_token',refresh_token:refresh,client_id:clientId})
/** What Zendesk answered to taking the key back. */
export async function revokeZendesk(account:string,access:string):Promise<'revoked'|'refused'|'unreachable'>{
 try{
  const {status}=await deskFetch(zendeskOrigin(account),'/api/v2/oauth/tokens/current.json','Bearer '+access,{method:'DELETE'})
  return status>=200&&status<300?'revoked':'refused'
 }catch(error){
  if(!(error instanceof DeskError))throw error
  // An answer of 401 means that the key no longer works.
  return error.code==='desk_reconnect'?'revoked':error.code==='desk_unreachable'?'unreachable':'refused'
 }
}
