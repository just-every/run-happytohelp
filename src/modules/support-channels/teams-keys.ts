import {providerJson} from './network'

/** Bot Framework signing keys, cached per isolate for an hour (at most 50 kept). Concurrent refreshes share one
 * fetch, and a token naming a key the cache lacks refreshes it at most once every five minutes, so unsigned or
 * forged tokens cannot turn each request into a remote key fetch. */
const keysUrl='https://login.botframework.com/v1/.well-known/keys',lifetime=60*60*1000,unknownKeyInterval=5*60*1000
let cache:{keys:any[];fetchedAt:number}|null=null,refreshing:Promise<void>|null=null

function refresh(){
 refreshing??=(async()=>{
  try{const jwks=await providerJson(keysUrl);cache={keys:(Array.isArray(jwks.keys)?jwks.keys:[]).filter((k:any)=>k&&k.kty==='RSA'&&typeof k.kid==='string'&&(!k.use||k.use==='sig')).slice(0,50),fetchedAt:Date.now()}}
  finally{refreshing=null}
 })()
 return refreshing
}
export async function teamsSigningKey(kid:string){
 const now=Date.now(),find=()=>cache?.keys.find(k=>k.kid===kid)
 if(!cache||now-cache.fetchedAt>=lifetime)await refresh()
 else if(!find()&&now-cache.fetchedAt>=unknownKeyInterval)await refresh()
 return find()
}
