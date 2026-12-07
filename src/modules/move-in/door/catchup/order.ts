import {verifyJws} from '../../../../vendor/agent-base/modules/agent-door/credentials'
import {canonical} from '../../../../vendor/agent-base/modules/agent-door/policy/document'
import {ToolRefusal,type Trust} from '../../../../vendor/agent-base/modules/agent-door/index'
import {sha256} from '../../../import-kit/src/provenance/identity'

/** The Business access-token scope for one owner-approved Zendesk catch-up.
 * The scope alone grants nothing: every call must also present, through the
 * token's consent, the digest of a stored work order signed by the same ring. */
export const catchupScope='happytohelp.import.zendesk-catchup'
export const orderType='rer-import-order+jwt'
export const orderOperation='zendesk-catchup/1'
const maxLifetime=7*24*3600,hex=/^[a-f0-9]{64}$/,label=/^[a-z0-9][a-z0-9-]{0,31}$/

/** The order a Business owner approved, as PR's consent predicate hashes it. */
export interface CatchupOrder {
 business:string;owner:string;executor:string;installation:string;origin:string;generation:string
 worker:string;signedSource:string;project:string;sponsor:string;reviewer:string
 reviews:Record<string,{run:string;digest:string}>
 sourceDigest:string;policy:{revision:number;seq:number;digest:string};expires:string
}
export interface VerifiedOrder {order:CatchupOrder;digest:string;jti:string;expires:number;jws:string}

const id=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=256&&value.trim()===value&&!/[\x00-\x1f\x7f]/.test(value)
const count=(value:unknown):value is number=>Number.isSafeInteger(value)&&(value as number)>=0
const exact=(value:unknown,keys:string[])=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key))

/** The digest PR's consent predicate computes over the same order object. */
export const orderDigest=(order:CatchupOrder)=>sha256(canonical({operation:orderOperation,order}))

function shape(order:any):order is CatchupOrder{
 if(!exact(order,['business','owner','executor','installation','origin','generation','worker','signedSource','project','sponsor','reviewer','reviews','sourceDigest','policy','expires']))return false
 if(!['business','owner','executor','installation','origin','generation','worker','signedSource','project','sponsor','reviewer'].every(key=>id(order[key])))return false
 const reviews=Object.entries(order.reviews??{})
 if(!exact(order.reviews,Object.keys(order.reviews??{}))||!reviews.length||reviews.length>16)return false
 if(reviews.some(([name,review])=>!label.test(name)||!exact(review,['run','digest'])||!id((review as any).run)||!hex.test((review as any).digest)))return false
 if(new Set(reviews.map(([,review])=>(review as any).run)).size!==reviews.length)return false
 if(!hex.test(order.sourceDigest)||!exact(order.policy,['revision','seq','digest'])||!count(order.policy.revision)||!order.policy.revision||!count(order.policy.seq)||!hex.test(order.policy.digest))return false
 return typeof order.expires==='string'&&Number.isFinite(Date.parse(order.expires))&&new Date(order.expires).toISOString()===order.expires
}

/** Verify a compact `rer-import-order+jwt` under the installation's Business
 * ring. The envelope binds issuer, app origin, installation and lifetime; the
 * order inside is exactly the object the owner's decision was bound to. */
export async function verifyOrder(trust:Trust,jws:unknown,now:number):Promise<VerifiedOrder>{
 const invalid=()=>new ToolRefusal('order_invalid')
 if(typeof jws!=='string'||jws.length>16384)throw invalid()
 const claims=await verifyJws(jws,orderType,trust.publicKeys) as any
 if(!claims||!exact(claims,['v','iss','aud','sub','jti','iat','exp','operation','order'])||claims.v!==1||claims.operation!==orderOperation
  ||claims.iss!==trust.issuer||claims.aud!==trust.appOrigin||claims.sub!==trust.installationId||!id(claims.jti)
  ||!Number.isSafeInteger(claims.iat)||!Number.isSafeInteger(claims.exp)||claims.iat>now+30||claims.exp<=claims.iat||claims.exp-claims.iat>maxLifetime
  ||!shape(claims.order)||Date.parse(claims.order.expires)!==claims.exp*1000
  ||claims.order.installation!==trust.installationId||claims.order.origin!==trust.appOrigin||claims.order.sponsor!==claims.order.reviewer)throw invalid()
 if(claims.exp<=now)throw new ToolRefusal('order_expired')
 return {order:claims.order,digest:orderDigest(claims.order),jti:claims.jti,expires:claims.exp,jws}
}
