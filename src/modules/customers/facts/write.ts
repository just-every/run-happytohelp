import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../../platform/env'
import {contactWritableSql} from '../../../platform/contact-state'
import {FACT_TYPE,ERASED_SUBJECT,addressSubject,factKey,factPrefix,isAddressSubject,plan,type Fact,type Outcome,type Stored} from './model'

type Guard={sql:string;params:unknown[]}
export type NewFact=Omit<Fact,'version'>&{customer:string|null}
export interface Recorded {key:string;outcome:Outcome}

/** Stops the whole write when the caller's access changed since it was checked. */
const requireAuthority=(env:Env,guard:Guard)=>env.DB.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT 0 WHERE NOT EXISTS(${guard.sql})`).bind(...guard.params)
async function commit(env:Env,statements:D1PreparedStatement[]){
 try{return await env.DB.batch(statements)}catch(error){
  if(String(error).includes('IMPORT_ATOMIC_GUARD'))throw new HTTPException(409,{message:'Your access changed. Reload before trying again.'})
  throw error
 }
}
const free=(subject:string)=>isAddressSubject(subject)
 ?{sql:"NOT EXISTS(SELECT 1 FROM contacts ct WHERE ct.project_id=? AND lower(ct.email)=? AND json_extract(ct.metadata_json,'$.is_erasing')=1)",of:(projectId:string)=>[projectId,subject.slice(addressSubject('').length)]}
 :{sql:`EXISTS(SELECT 1 FROM contacts ct WHERE ct.project_id=? AND ct.id=? AND ${contactWritableSql('ct')})`,of:(projectId:string)=>[projectId,subject]}

async function current(env:Env,projectId:string,keys:string[],customers:string[]){
 const prefix=factPrefix(projectId)
 const [rows,people]=await env.DB.batch<any>([
  env.DB.prepare('SELECT id,subject_id,payload FROM context_tracked_events WHERE id IN (SELECT value FROM json_each(?)) AND project_id=?').bind(JSON.stringify(keys.map(key=>prefix+key)),projectId),
  env.DB.prepare(`SELECT ct.id,coalesce((SELECT canonical_id FROM mailbox_contact_aliases merged WHERE merged.project_id=ct.project_id AND merged.contact_id=ct.id),ct.id) canonical
   FROM contacts ct WHERE ct.project_id=? AND ct.id IN (SELECT value FROM json_each(?)) AND ${contactWritableSql('ct')}`).bind(projectId,JSON.stringify(customers)),
 ])
 return {stored:new Map<string,Stored&{raw:string}>(rows.results.map((row:any)=>[row.id.slice(prefix.length),{subject:row.subject_id,raw:row.payload,fact:row.subject_id===ERASED_SUBJECT?null:JSON.parse(row.payload)}])),
  people:new Map<string,string>(people.results.map((row:any)=>[row.id,row.canonical]))}
}

/** Record facts. Each lands on the row of its source and reference, only over the version it was compared with. */
export async function recordFacts(env:Env,projectId:string,facts:NewFact[],{guard,after=[],now=Date.now()}:{guard:Guard;after?:D1PreparedStatement[];now?:number}):Promise<Recorded[]>{
 const keys=await Promise.all(facts.map(fact=>factKey(fact.source,fact.reference))),outcomes=new Array<Outcome>(facts.length)
 let open=facts.map((_,index)=>index)
 // Somebody else can write the same reference in between. That fact alone is compared again.
 for(let attempt=0;open.length;attempt++){
  if(attempt===4)throw new HTTPException(409,{message:'These facts are changing right now. Try again.'})
  const {stored,people}=await current(env,projectId,open.map(index=>keys[index]),open.flatMap(index=>facts[index].customer??[]))
  const writes:{index:number;statement:D1PreparedStatement}[]=[]
  for(const index of open){
   const {customer,...input}=facts[index],key=keys[index],id=factPrefix(projectId)+key,subject=customer===null?null:people.get(customer)
   if(subject===undefined){outcomes[index]='customer_unavailable';continue}
   const old=stored.get(key),{outcome,next}=plan(old,input,subject)
   outcomes[index]=outcome
   if(!next)continue
   const raw=JSON.stringify(next.fact),available=free(next.subject)
   writes.push({index,statement:env.DB.prepare(`INSERT INTO context_tracked_events(id,project_id,subject_id,local_id,type,payload,created_at) SELECT ?,?,?,?,?,?,? WHERE ${available.sql}
    ON CONFLICT(id) DO UPDATE SET subject_id=excluded.subject_id,payload=excluded.payload,created_at=excluded.created_at WHERE context_tracked_events.payload=? AND context_tracked_events.subject_id=?`)
    .bind(id,projectId,next.subject,id,FACT_TYPE,raw,now,...available.of(projectId),old?.raw??'',old?.subject??'')})
   stored.set(key,{...next,raw})
  }
  const statements=[...(writes.length||attempt===0?[requireAuthority(env,guard)]:[]),...writes.map(write=>write.statement),...(attempt===0?after:[])]
  if(!statements.length)break
  const done=await commit(env,statements)
  open=writes.filter((_,at)=>!done[at+1].meta.changes).map(write=>write.index)
 }
 return keys.map((key,index)=>({key,outcome:outcomes[index]}))
}

export type FactChange={told:boolean}|{customer:string|null}
/** Mark one fact as told or not, or say whose it is. Only the version the caller read is changed. */
export async function changeFact(env:Env,actor:Actor,ref:{key:string;version:number},change:FactChange,{guard,after=[],now=Date.now()}:{guard:Guard;after?:D1PreparedStatement[];now?:number}){
 const {stored,people}=await current(env,actor.projectId,[ref.key],'customer' in change&&change.customer?[change.customer]:[]),row=stored.get(ref.key)
 if(!row?.fact)throw new HTTPException(404,{message:'This fact is no longer here'})
 if(row.fact.version!==ref.version)throw new HTTPException(409,{message:'This fact changed. Read it again.'})
 let subject=row.subject
 const fact={...row.fact}
 if('told' in change)fact.told=change.told?fact.told??{at:now,message_id:null}:null
 else if(change.customer===null)subject=addressSubject(fact.email)
 else{
  const customer=people.get(change.customer)
  if(!customer)throw new HTTPException(404,{message:'This person is unavailable'})
  subject=customer
 }
 const available=free(subject)
 const [,result]=await commit(env,[requireAuthority(env,guard),
  env.DB.prepare(`UPDATE context_tracked_events SET subject_id=?,payload=? WHERE id=? AND project_id=? AND payload=? AND subject_id=? AND ${available.sql}`)
   .bind(subject,JSON.stringify(fact),factPrefix(actor.projectId)+ref.key,actor.projectId,row.raw,row.subject,...available.of(actor.projectId)),...after])
 if(!result.meta.changes)throw new HTTPException(409,{message:'This fact changed. Read it again.'})
}

/** Take out one wrong fact. The tool that said it can say it again. */
export async function removeFact(env:Env,projectId:string,key:string,{guard,after=[]}:{guard:Guard;after?:D1PreparedStatement[]}){
 const [,result]=await commit(env,[requireAuthority(env,guard),
  env.DB.prepare(`DELETE FROM context_tracked_events WHERE id=? AND project_id=? AND type=? AND subject_id<>?`).bind(factPrefix(projectId)+key,projectId,FACT_TYPE,ERASED_SUBJECT),...after])
 if(!result.meta.changes)throw new HTTPException(404,{message:'This fact is no longer here'})
}

/** Joins the commit of the message that tells them. A fact that changed meanwhile stays news, and one
 * already told keeps its first telling. */
export const tellStatements=(env:Env,projectId:string,facts:readonly {key:string;version:number}[],messageId:string,now=Date.now())=>facts.map(({key,version})=>
 env.DB.prepare(`UPDATE context_tracked_events SET payload=json_set(payload,'$.told',json(?)) WHERE id=? AND project_id=? AND type=? AND json_extract(payload,'$.version')=? AND json_extract(payload,'$.told') IS NULL AND EXISTS(SELECT 1 FROM messages WHERE id=?)`)
  .bind(JSON.stringify({at:now,message_id:messageId}),factPrefix(projectId)+key,projectId,FACT_TYPE,version,messageId))
