import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {hasEnded,untilColumn} from '../../vendor/agent-base/modules/agent-door/standing-end'
import type {ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {asksOwner} from './ask-owner'
import {readsAloneSql} from './reply-audience'
import {invalidArgument} from './refusals'

/** A lasting yes to the mails that one address alone receives. The owner reads the address on the request he says yes to, and that
 * request names it afterwards. Who receives a mail is never taken from the agent: it is read from the mail itself (`noteOnly`). */
const prefix='happytohelp.mail.address.'
export const isAddress=(surface:unknown):surface is string=>typeof surface==='string'&&surface.startsWith(prefix)&&/^[0-9a-f]{64}$/.test(surface.slice(prefix.length))
export const addressId=async(projectId:string,address:string)=>prefix+await hashToken(JSON.stringify([projectId,address.toLowerCase()]))

export const ADDRESS_YES='Your yes sends this mail and lets your manager write to the one address named here without asking you, until the end date shown with it. A mail that anybody else gets too, also as a copy or in the portal, still asks you, and so does every mail to another address. Files follow your choice under Agent policy. You can take your yes back at any time.'
export const addressEnds={days:90,choices:[30,90,365]} as const
export const askForAddressInput={ask_for_address:{type:'boolean',description:'true asks the owner, with this mail, for a lasting yes to the one address it goes to: later mails to that address alone, replies and new ones, then go out without asking, until the end date he chooses or until he takes it back. Use it when he says that mails to somebody he names may go by themselves, such as a supplier. Do not offer it again after a no. A mail with any other reader or recipient still asks, and so do decisions and new sums outside the owner’s separate money rules. For files see replies.files. happytohelp.integrations.read lists these addresses under replies. Under a yes that already covers this mail it changes nothing.'}} as const

/** The one address a prepared mail goes to, or null when anybody else reads it as well. */
const only=new WeakMap<Record<string,unknown>,string|null>()
export const noteOnly=(args:Record<string,unknown>,address:string|null)=>{only.set(args,address)}
export const onlyOf=(args:Record<string,unknown>)=>only.get(args)??null
export async function onlyAddress(env:Env,projectId:string,recipients:readonly {id:string;email:string}[],readers:readonly {id:string}[]=[]){
 const [one]=recipients
 if(!one||recipients.length!==1||readers.some(reader=>reader.id!==one.id))return null
 const address=one.email.toLowerCase()
 return await env.DB.prepare(readsAloneSql).bind(one.id,projectId,address,address).first()?address:null
}
/** What the owner reads of it on the request itself. */
export function addressItems(tool:string,args:Record<string,unknown>,address:string|null){
 if(args.ask_for_address!==true)return []
 if(!address)throw invalidArgument('ask_for_address','only with a mail that one address alone gets: no copy to anybody, nobody else who reads it in the portal, and not an address that was only typed into a chat or a form')
 if(args.ask_for_kind===true)throw invalidArgument('ask_for_address','not together with ask_for_kind. Ask for one of them')
 return asksOwner(tool,args)?[]:[`Your manager asks whether later mails to ${address} may go without asking you.`]
}

/** The mail tool of one request, told which address its lasting yes is for. `once`: his yes is to these words alone. */
export const forAddress=(tool:ToolDefinition,surface:string,once=false):ToolDefinition=>({...tool,standing:{words:{[surface]:ADDRESS_YES},ends:addressEnds,...(once?{once:true as const}:{}),
 kind:(_args,_ctx,classes)=>classes.some(item=>item.class==='external')?surface:null}})

export interface AddressYes {id:string;surface:string;address:string|null;until:string|null}
/** The lasting yeses to an address among `ids`, or those that hold now. The name is gone once the person was erased, and then none counts. */
export async function addressYeses(env:Env,ids?:readonly string[]):Promise<AddressYes[]>{
 const {results}=await env.DB.prepare(`SELECT s.id,s.surface,${untilColumn},(SELECT lower(json_extract(yes.saved,'$.summary.recipients[0]')) FROM agent_door_approvals yes
   WHERE yes.id=s.granted_by_approval AND json_extract(yes.saved,'$.tombstone') IS NULL) address
  FROM agent_door_standing_approvals s WHERE s.surface GLOB '${prefix}*' AND ${ids?'s.id IN (SELECT value FROM json_each(?))':'s.revoked_at IS NULL'} ORDER BY s.granted_at DESC`)
  .bind(...ids?[JSON.stringify(ids)]:[]).all<AddressYes>()
 return ids?results:results.filter(row=>!hasEnded(row,Date.now()))
}
export const addressesHere=async(env:Env)=>(await addressYeses(env)).flatMap(row=>row.address?[{address:row.address,...(row.until?{until:row.until}:{})}]:[])
