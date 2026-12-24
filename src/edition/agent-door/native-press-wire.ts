import {verifyJws} from '../../vendor/agent-base/modules/agent-door/credentials'
import {digest} from '../../vendor/agent-base/modules/agent-door/execution'
import {json} from '../../vendor/agent-base/modules/agent-door/errors'
import {NATIVE_APPROVAL_READ_PATH} from '../../vendor/agent-base/modules/agent-door/native-approval-wire'
import {pullBody} from '../../vendor/agent-base/modules/agent-door/relay'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {PRESS_PATH} from './path'

export const PRESS_HEADER='Rer-Native-Approval-Press'
export const BATCH_HEADER='Rer-Native-Approval-Batch'

export interface PrivatePull {
 v:1; iss:string; aud:string; sub:string; business:string; manager:string; owner:string
 approval:string; decision:string; jti:string; iat:number; exp:number; press:true
}
export interface OwnerPress extends Omit<PrivatePull,'press'> {
 native_owner:string; tool:string; rule:string; summary_sha256:string; effect:string
 version:string; standing:boolean; answer:'yes'|'no'; note?:string
}
export interface PressContent {
 action:string
 allows?:string
 notices?:string[]
 /** An earlier yes to this same request carried nothing out. The Business then preselects no answer. Left out otherwise. */
 returned?:true
 preview:{kind:'article';title:string;summary:string;markdown:string}
  | {kind:'reply';to:string[];subject:string;text:string}
  | {kind:'other';title:string;lines:string[]}
}
/** What a request offered before the owner's yes to another one, `grant`, let its kind go. A Business that sent that yes in the same form
 * finds the exact offer he read there, and passes his answer to this one on. */
export interface PriorOffer {grant:string;version:string;allows:string;notices?:string[]}
export type PressStatus='executed'|'rejected'|'executing'|'uncertain'|'failed'|'changed'|'withdrawn'|'expired'|'blocked'|'already_executed'|'already_rejected'

const words=(v:unknown):v is string=>typeof v==='string'&&!!v.trim()
const hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const common=['v','iss','aud','sub','business','manager','owner','approval','decision','jti','iat','exp']
const details=['native_owner','tool','rule','summary_sha256','effect','version','standing','answer']

/** A thousand characters of feedback can take more room than a pull. Bound the stream before parsing. */
async function signedBody(request:Request){
 const reader=request.body?.getReader()
 if(!reader)return null
 const bytes=new Uint8Array(16_384)
 let size=0
 try{
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   if(size+value.byteLength>bytes.length){await reader.cancel();return null}
   bytes.set(value,size);size+=value.byteLength
  }
  const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)))
  return body&&Object.keys(body).join()==='signed'&&words(body.signed)?body.signed as string:null
 }catch{return null}finally{reader.releaseLock()}
}

/** A signed read is a different purpose from an answer. Neither a bearer nor content negotiation alone
 * can turn an ordinary read into an owner read. Both are addressed to this installation only. */
export function verifyPress(rt:Runtime,request:Request,mode:'read'):Promise<PrivatePull|null>
export function verifyPress(rt:Runtime,request:Request,mode:'press'):Promise<OwnerPress|null>
export async function verifyPress(rt:Runtime,request:Request,mode:'read'|'press'){
 const {origin,trust}=rt.options,read=mode==='read'
 if(!trust||request.method!=='POST'||request.headers.has('authorization')||request.headers.has('cookie')||
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||
    !origin.startsWith('https://')||origin!==trust.appOrigin||request.url!==origin+(read?NATIVE_APPROVAL_READ_PATH:PRESS_PATH)||
    read&&request.headers.get(PRESS_HEADER)!=='v1')return null
 const token=await (read?pullBody(request):signedBody(request))
 const c=token&&await verifyJws(token,read?'rer-native-approval-read+jwt':'rer-native-approval-press+jwt',trust.publicKeys)
 if(!c)return null
 const note=Object.hasOwn(c,'note')
 const keys=read?[...common,'press']:[...common,...details,...note?['note']:[]]
 const now=rt.now()/1000
 if(Object.keys(c).length!==keys.length||!keys.every(key=>Object.hasOwn(c,key))||
    c.v!==1||c.iss!==trust.issuer||c.aud!==origin||c.sub!==trust.installationId||
    ![c.iss,c.sub,c.business,c.manager,c.owner,c.approval,c.decision,c.jti].every(words)||
    typeof c.iat!=='number'||!Number.isSafeInteger(c.iat)||typeof c.exp!=='number'||!Number.isSafeInteger(c.exp)||
    !Number.isFinite(now)||c.iat>now||now>=c.exp||c.exp-c.iat>60)return null
 if(read)return c.press===true?c as unknown as PrivatePull:null
 if(![c.native_owner,c.tool,c.rule].every(words)||![c.summary_sha256,c.effect,c.version].every(hash)||
    typeof c.standing!=='boolean'||c.answer!=='yes'&&c.answer!=='no'||
    note&&(c.answer!=='no'||typeof c.note!=='string'||c.note.length>1000))return null
 return c as unknown as OwnerPress
}

type Subject=Pick<OwnerPress,'business'|'owner'|'native_owner'|'approval'|'decision'|'tool'|'rule'|'summary_sha256'|'effect'|'standing'>&{installation:string;actor:string}
export function sameRequest(c:OwnerPress,p:Subject){
 return c.sub===p.installation&&c.manager===p.actor&&c.business===p.business&&c.owner===p.owner&&c.native_owner===p.native_owner&&
  c.approval===p.approval&&c.decision===p.decision&&c.tool===p.tool&&c.rule===p.rule&&c.summary_sha256===p.summary_sha256&&c.effect===p.effect
}

/** Only stable fields enter the version. In particular no pull nonce, observation time or localized rendering. */
export async function reviewedPress(content:PressContent,binding:unknown){
 return {...content,version:await digest({content,binding})}
}

/** Never echo the signed token, note, arguments or any private result. */
export function pressResult({jti,approval,decision,answer}:OwnerPress,status:PressStatus,standing=false){
 return json({v:1,jti,approval,decision,answer,status,standing})
}
