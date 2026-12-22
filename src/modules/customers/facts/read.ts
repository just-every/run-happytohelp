import type {Env} from '../../../platform/env'
import {contactWritableSql} from '../../../platform/contact-state'
import {mailboxProofSql} from '../../identity/mailbox'
import {doNotWriteSql} from '../do-not-write'
import {FACT_TYPE,ERASED_SUBJECT,factId,factPrefix,type Fact} from './model'

const address="substr(f.subject_id,9)"
const byAddress="f.subject_id GLOB 'address:*'"
const current=(ct:string)=>`${contactWritableSql(ct)} AND NOT EXISTS(SELECT 1 FROM mailbox_contact_aliases merged WHERE merged.project_id=${ct}.project_id AND merged.contact_id=${ct}.id)`
/** Whose fact this is: the customer somebody named, or the one whose proven mailbox is the address given. */
const customerSql=`CASE WHEN ${byAddress} THEN (SELECT ct.id FROM contacts ct WHERE ct.project_id=f.project_id AND lower(ct.email)=${address} AND ${address}<>''
  AND ${current('ct')} AND ${mailboxProofSql('ct')} ORDER BY ct.created_at,ct.id LIMIT 1)
 ELSE coalesce((SELECT merged.canonical_id FROM mailbox_contact_aliases merged WHERE merged.project_id=f.project_id AND merged.contact_id=f.subject_id),f.subject_id) END`
/** The subjects one customer's facts sit under. Binds project, contact, three times over. */
const subjectsSql=`SELECT ct.id FROM contacts ct WHERE ct.project_id=? AND ct.id=? AND ${contactWritableSql('ct')}
 UNION SELECT merged.contact_id FROM mailbox_contact_aliases merged WHERE merged.project_id=? AND merged.canonical_id=?
 UNION SELECT 'address:'||lower(ct.email) FROM contacts ct WHERE ct.project_id=? AND ct.id=? AND ct.email<>'' AND ${contactWritableSql('ct')} AND ${mailboxProofSql('ct')}`
const live=`f.type='${FACT_TYPE}' AND f.subject_id<>'${ERASED_SUBJECT}'`

interface Row {id:string;subject_id:string;payload:string;created_at:number}
const iso=(time:number)=>new Date(time).toISOString()
const DAY=86400000

/** A fact as a reader sees it: always with its source and how old the source's word is. */
export function factView(key:string,fact:Fact,saidAt:number,now:number){
 return {fact_id:factId(key,fact.version),kind:fact.kind,text:fact.text,amount:fact.amount,currency:fact.currency,happened_at:fact.happened_at,due:fact.due,
  source:fact.source,reference:fact.reference,link:fact.link,as_of:iso(fact.as_of),age_days:Math.max(0,Math.floor((now-fact.as_of)/DAY)),recorded_at:iso(saidAt),
  told:fact.told&&{at:iso(fact.told.at),message_id:fact.told.message_id}}
}
export type FactView=ReturnType<typeof factView>
const view=(projectId:string,row:Row,now:number)=>factView(row.id.slice(factPrefix(projectId).length),JSON.parse(row.payload) as Fact,row.created_at,now)

/** One customer's facts, the latest event first. */
export async function customerFacts(env:Env,projectId:string,contactId:string,limit:number,now=Date.now()){
 const ids=[projectId,contactId,projectId,contactId,projectId,contactId]
 const {results}=await env.DB.prepare(`SELECT f.id,f.subject_id,f.payload,f.created_at,count(*) OVER() total FROM context_tracked_events f
  WHERE f.project_id=? AND f.subject_id IN (${subjectsSql}) AND ${live} ORDER BY julianday(json_extract(f.payload,'$.happened_at')) DESC,f.id LIMIT ?`).bind(projectId,...ids,limit).all<Row&{total:number}>()
 return {facts:results.map(row=>view(projectId,row,now)),more:Math.max(0,(results[0]?.total??0)-results.length)}
}

/** Facts that name this customer's address while nothing proves the address is theirs. */
export async function waitingForAddress(env:Env,projectId:string,contactId:string,limit:number,now=Date.now()){
 const {results}=await env.DB.prepare(`SELECT f.id,f.subject_id,f.payload,f.created_at FROM contacts ct JOIN context_tracked_events f ON f.project_id=ct.project_id AND f.subject_id='address:'||lower(ct.email)
  WHERE ct.project_id=? AND ct.id=? AND ct.email<>'' AND ${contactWritableSql('ct')} AND NOT ${mailboxProofSql('ct')} AND ${live} AND ${customerSql} IS NULL
  ORDER BY f.id LIMIT ?`).bind(projectId,contactId,limit).all<Row>()
 return results.map(row=>view(projectId,row,now))
}

export type Waiting='no_address'|'no_customer'|'address_unproven'
export interface ListedFact {id:string;view:FactView;customer:{id:string;name:string|null;email:string|null;do_not_write:boolean}|null;waiting:Waiting|null;email:string|null
 conversation:{id:string;subject:string|null;status:string;revision:number;last_message_id:string|null}|null}
export interface FactFilter {show?:'untold'|'waiting'|'all';customer?:string;kind?:string;keys?:string[]}

/** Facts across the workspace. `conversationScope` limits the ticket named beside each one and binds one user id. */
export async function listFacts(env:Env,projectId:string,filter:FactFilter,{after='',limit,userId,conversationScope}:{after?:string;limit:number;userId:string;conversationScope:string},now=Date.now()):Promise<ListedFact[]>{
 const prefix=factPrefix(projectId),where:string[]=[],values:unknown[]=[]
 if(filter.keys){where.push('f.id IN (SELECT value FROM json_each(?))');values.push(JSON.stringify(filter.keys.map(key=>prefix+key)))}
 if(filter.kind!==undefined){where.push("json_extract(f.payload,'$.kind')=?");values.push(filter.kind)}
 if(filter.customer!==undefined){where.push(`f.subject_id IN (${subjectsSql})`);for(let i=0;i<3;i++)values.push(projectId,filter.customer)}
 if(filter.show==='untold')where.push("json_extract(f.payload,'$.told') IS NULL AND customer_id IS NOT NULL")
 if(filter.show==='waiting')where.push('customer_id IS NULL')
 const {results}=await env.DB.prepare(`SELECT f.*,ct.name customer_name,ct.email customer_email,CASE WHEN ct.id IS NOT NULL THEN ${doNotWriteSql('ct')} END do_not_write,
   EXISTS(SELECT 1 FROM contacts typed WHERE typed.project_id=f.project_id AND lower(typed.email)=${address} AND ${contactWritableSql('typed')}) typed,
   (SELECT json_object('id',c.id,'subject',c.subject,'status',c.status_category,'revision',c.revision,'last_message_id',c.last_message_id) FROM conversations c
    WHERE c.project_id=f.project_id AND c.contact_id=ct.id AND ${conversationScope} ORDER BY c.updated_at DESC,c.id LIMIT 1) conversation
  FROM (SELECT f.id,f.project_id,f.subject_id,f.payload,f.created_at,${customerSql} customer_id FROM context_tracked_events f WHERE f.id>? AND f.id<? AND f.project_id=? AND ${live}) f
  LEFT JOIN contacts ct ON ct.project_id=f.project_id AND ct.id=f.customer_id WHERE ${['(ct.id IS NULL OR '+contactWritableSql('ct')+')',...where].join(' AND ')} ORDER BY f.id LIMIT ?`)
  .bind(userId,after||prefix,prefix+'~',projectId,...values,limit).all<Row&{customer_id:string|null;customer_name:string|null;customer_email:string|null;do_not_write:number;typed:number;conversation:string|null}>()
 return results.map(row=>({id:row.id,view:view(projectId,row,now),email:(JSON.parse(row.payload) as Fact).email,
  customer:row.customer_id?{id:row.customer_id,name:row.customer_name,email:row.customer_email,do_not_write:row.do_not_write===1}:null,
  waiting:row.customer_id?null:row.subject_id==='address:'?'no_address':row.typed?'address_unproven':'no_customer',
  conversation:row.conversation?JSON.parse(row.conversation):null}))
}

/** The customers of exact facts, for a message that tells them. */
export async function factOwners(env:Env,projectId:string,keys:string[]){
 const prefix=factPrefix(projectId)
 const {results}=await env.DB.prepare(`SELECT f.id,f.payload,${customerSql} customer_id FROM context_tracked_events f WHERE f.id IN (SELECT value FROM json_each(?)) AND f.project_id=? AND ${live}`)
  .bind(JSON.stringify(keys.map(key=>prefix+key)),projectId).all<{id:string;payload:string;customer_id:string|null}>()
 return new Map(results.map(row=>[row.id.slice(prefix.length),{fact:JSON.parse(row.payload) as Fact,customer:row.customer_id}]))
}
