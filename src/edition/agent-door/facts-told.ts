import type {Env} from '../../platform/env'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {parseFactId} from '../../modules/customers/facts/model'
import {customerFacts,factOwners,waitingForAddress} from '../../modules/customers/facts/read'
import {readScope} from './facts-shape'
import {invalidArgument} from './refusals'
import {actorFor,redacted} from './read'

const shown=20
/** What other tools said about the ticket's customer, inside the ticket, for a grant that may read facts. */
export async function withCustomerFacts<T extends {ticket:object}>(env:Env,ctx:ToolContext,ticketId:string,read:T){
 if(ctx.clientId?.startsWith('edition:')||!ctx.scopes.includes(readScope))return read
 const {projectId}=await actorFor(env,ctx)
 const row=await env.DB.prepare('SELECT contact_id FROM conversations WHERE id=? AND project_id=?').bind(ticketId,projectId).first<{contact_id:string}>()
 if(!row)return read
 const [{facts,more},waiting]=await Promise.all([customerFacts(env,projectId,row.contact_id,shown,ctx.now()),waitingForAddress(env,projectId,row.contact_id,100,ctx.now())])
 return {...read,ticket:{...read.ticket,facts:redacted({items:facts,more,waiting:waiting.length})}}
}

/** How many of the facts a call names are still news to their customer. */
export async function untoldAmong(env:Env,projectId:string,tells:unknown){
 if(!Array.isArray(tells))return 0
 const keys=(tells as string[]).flatMap(id=>parseFactId(id)?.key??[])
 return [...(await factOwners(env,projectId,keys)).values()].filter(owner=>!owner.fact.told).length
}

export interface ToldFact {key:string;version:number;customer:string;words:string}
/** A fact's version only goes up, so a message written to tell an older one can never be sent. */
export const FACT_CHANGED='A fact in tells has changed. Read it again and check your text'
/** The facts a message says it tells. Each must stand as the agent read it and belong to somebody it goes to. */
export async function factsToTell(env:Env,projectId:string,tells:unknown,people:readonly string[]):Promise<ToldFact[]>{
 if(tells===undefined)return []
 const refs=(tells as string[]).map(id=>parseFactId(id)),keys=refs.flatMap(ref=>ref?.key??[])
 const [owners,aliases]=await Promise.all([factOwners(env,projectId,keys),
  env.DB.prepare('SELECT contact_id,canonical_id FROM mailbox_contact_aliases WHERE project_id=? AND contact_id IN (SELECT value FROM json_each(?))').bind(projectId,JSON.stringify(people)).all<{contact_id:string;canonical_id:string}>()])
 const same=new Map(people.map(id=>[aliases.results.find(row=>row.contact_id===id)?.canonical_id??id,id]))
 return refs.map(ref=>{
  const owner=ref&&owners.get(ref.key)
  if(!owner)throw new ToolRefusal('not_found',undefined,{reason:'A fact in tells is no longer here'})
  if(owner.fact.version!==ref.version)throw new ToolRefusal('revision_conflict',undefined,{reason:FACT_CHANGED})
  const customer=owner.customer&&same.get(owner.customer)
  if(!customer)throw invalidArgument('tells','facts about somebody this message goes to. happytohelp.conversations.read shows them for a ticket')
  const {kind,text,amount,currency,source}=owner.fact
  return {...ref,customer,words:`Marks as told: ${kind} from ${source}. ${text}${amount===null?'':` (${amount} ${currency})`}`}
 })
}
