import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../../platform/env'
import {contactWritableSql} from '../../../platform/contact-state'
import type {SqlGuard} from '../../../platform/integration-authority'
import {emailAddress} from '../../integrations/inbound-routing'
import {identityDigest} from '../../move-in/identities'
import {doNotWriteAtSql,doNotWriteSql,type DoNotWrite} from '../do-not-write'
import {optOutActions,ownTool,type OptOut,type Scope} from './model'

export interface Wish {address:string;scope:Scope;asked_at:string;source:{tool:string;reference:string};change?:'set'|'taken_back'}
export const outcomes={
 held:'The person is now marked here as not to be written to.',
 already_held:'The person was already marked here. This wish is noted beside that mark.',
 noted:'A newsletter wish, kept as a note on the contact. It holds nothing back here.',
 known:'This wish was brought before. Nothing changed.',
 taken_back_here:'This wish was brought before and the mark was taken back here since. Nothing changed, so the person can be written to here.',
 not_here:'A newsletter wish for an address nobody here has. No contact was made for it: nothing here sends newsletters.',
 erased:'This person was erased here, or is being erased, so their address is not stored again. If they write here again, bring the wish again.',
 own:'This wish came from HappyToHelp. Nothing changed.',
 taken_back_elsewhere:'Another tool took its mark back. A mark here is only taken back here, with happytohelp.people.do_not_write. Nothing changed.',
 unreadable:'The address or the date cannot be read, or the date is in the future. This wish was not kept. Correct it and bring it again, with a day such as 2026-03-31 or a time with its zone.',
} as const
export type Outcome=keyof typeof outcomes
export interface Brought {index:number;outcome:Outcome;id?:string}

interface Row {address:string;id:string;opt_outs:string|null;marked_at:number;writable:number;chosen:number}
/** `chosen`: the address is only the one picked for this contact's mail, not the contact's own. */
interface Known {contact:string|null;chosen:boolean;writable:boolean;opt_outs:string|null;entries:OptOut[];marked:boolean;erased:boolean}
interface Kept extends Known {created?:string;added:OptOut[];mark?:DoNotWrite}

const hasAddress=(address:string)=>`(lower(ct.email)=${address} OR lower(trim(json_extract(ct.metadata_json,'$.provided_email')))=${address})`
/** What the desk knows about each address. */
async function known(env:Env,projectId:string,addresses:string[]):Promise<Map<string,Known>>{
 const digests=addresses.map(address=>({address,digest:identityDigest(projectId,'email',address)}))
 const people=(chosen:0|1,match:string)=>`SELECT asked.value address,ct.id id,ct.created_at created_at,json_extract(ct.metadata_json,'$.opt_outs') opt_outs,${doNotWriteAtSql('ct')} marked_at,${contactWritableSql('ct')} writable,${chosen} chosen
  FROM json_each(?1) asked CROSS JOIN contacts ct ON ct.project_id=?2 AND ${match}=asked.value`
 const [found,erased]=await env.DB.batch([
  env.DB.prepare(`${people(0,'lower(ct.email)')} UNION ALL ${people(1,"lower(trim(json_extract(ct.metadata_json,'$.provided_email')))")} AND lower(coalesce(ct.email,''))<>asked.value
   ORDER BY chosen,writable DESC,created_at,id`).bind(JSON.stringify(addresses),projectId),
  env.DB.prepare(`SELECT json_extract(k.value,'$.address') address FROM json_each(?1) k WHERE EXISTS(SELECT 1 FROM api_erased_keys f WHERE f.project_id=?2 AND f.digest=json_extract(k.value,'$.digest'))
   OR EXISTS(SELECT 1 FROM move_in_erased_identities f WHERE f.project_id=?2 AND f.digest=json_extract(k.value,'$.digest'))`).bind(JSON.stringify(digests),projectId),
 ])
 const gone=new Set((erased.results as {address:string}[]).map(row=>row.address))
 return new Map(addresses.map(address=>{
  // Two contacts can share an address. The mark reaches both, and the earliest keeps the wish.
  const rows=(found.results as Row[]).filter(row=>row.address===address),[first]=rows
  return [address,{contact:first?.id??null,chosen:!!first?.chosen,writable:!!first?.writable,opt_outs:first?.opt_outs??null,erased:!first&&gone.has(address),
   entries:rows.flatMap(row=>JSON.parse(row.opt_outs??'[]') as OptOut[]),marked:!!first&&first.marked_at>0}]
 }))
}
/** The places in this list that name somebody who was erased here. */
export async function erasedWishes(env:Env,projectId:string,wishes:readonly Wish[]):Promise<number[]>{
 const state=await known(env,projectId,wishAddresses(wishes))
 return wishes.flatMap((wish,index)=>{const address=emailAddress(wish.address);return address&&state.get(address)!.erased?index:[]})
}

/** A day, or a time with its zone. Anything else would be a guess. */
const written=/^\d{4}-\d\d-\d\d(T\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d))?$/i
const read=(wish:Wish,now:number)=>{
 const address=emailAddress(wish.address),asked=written.test(wish.asked_at)?Date.parse(wish.asked_at):NaN
 return address&&asked>0&&asked<=now+86400000?{address,asked}:null
}
export const wishAddresses=(wishes:readonly Wish[])=>[...new Set(wishes.flatMap(wish=>emailAddress(wish?.address)??[]))]

/** Decide every wish before anything is written. A wide wish for an unknown address makes the contact
 * that a newsletter wish in the same list then finds, whatever their order. */
function plan(state:Map<string,Known>,wishes:readonly Wish[],now:number,by:DoNotWrite['by']){
 const people=new Map<string,Kept>([...state].map(([address,person])=>[address,{...person,added:[]}])),results:Brought[]=[]
 const decide=(wish:Wish):{outcome:Outcome;id?:string}=>{
  if(wish.source.tool===ownTool)return {outcome:'own'}
  if(wish.change==='taken_back')return {outcome:'taken_back_elsewhere'}
  const said=read(wish,now)
  if(!said)return {outcome:'unreadable'}
  const person=people.get(said.address)!,{tool,reference}=wish.source,scope=wish.scope
  if(person.erased||person.contact&&!person.writable)return {outcome:'erased'}
  if(person.contact&&[...person.entries,...person.added].some(entry=>entry.tool===tool&&entry.reference===reference&&entry.scope===scope&&entry.asked_at>=said.asked))
   return {outcome:scope==='everything'&&!person.marked?'taken_back_here':'known',id:person.contact}
  if(!person.contact&&scope==='newsletter')return {outcome:'not_here'}
  // The mark reaches everybody with this address from a contact whose own address it is.
  if(!person.contact||person.chosen&&scope==='everything')
   Object.assign(person,{contact:person.created=crypto.randomUUID(),chosen:false,writable:true,opt_outs:null,marked:false})
  const id=person.contact!
  const entry:OptOut={id:crypto.randomUUID(),tool,reference,scope,asked_at:said.asked,at:now}
  person.added.push(entry)
  if(scope==='newsletter')return {outcome:'noted',id}
  if(person.marked)return {outcome:'already_held',id}
  person.marked=true
  person.mark={at:now,by,opt_out:entry.id,tool,reference,asked_at:said.asked}
  return {outcome:'held',id}
 }
 for(const scope of ['everything','newsletter'])wishes.forEach((wish,index)=>{if(wish.scope===scope)results[index]={index,...decide(wish)}})
 return {people,results}
}

const actionOf=(person:Kept,entry:OptOut)=>entry.scope==='newsletter'?optOutActions.newsletter:person.mark?.opt_out===entry.id?optOutActions.set:optOutActions.noted

/** Bring wishes from other tools in one transaction. `receipt` records the call and its answer in the same write. */
export async function bringOptOuts(env:Env,actor:Actor,wishes:readonly Wish[],by:DoNotWrite['by'],guard:SqlGuard,receipt:(results:Brought[])=>D1PreparedStatement):Promise<Brought[]>{
 const {projectId}=actor
 for(let attempt=0;attempt<3;attempt++){
  const now=Date.now(),state=await known(env,projectId,wishAddresses(wishes)),{people,results}=plan(state,wishes,now,by)
  const changed=[...people].filter(([,person])=>person.added.length)
  const rows=JSON.stringify(changed.map(([address,person])=>({address,id:person.contact,created:person.created?1:0,before:person.opt_outs,marked:state.get(address)!.marked?1:0,
   opt_outs:[...JSON.parse(person.opt_outs??'[]') as OptOut[],...person.added],mark:person.mark??null})))
  const events=JSON.stringify(changed.flatMap(([,person])=>person.added.map(entry=>({id:crypto.randomUUID(),action:actionOf(person,entry),contact:person.contact,
   detail:JSON.stringify({opt_out:entry.id,tool:entry.tool,by:by.type})}))))
  const metadata=(from:string)=>`json_set(${from},'$.opt_outs',json_extract(w.value,'$.opt_outs'))`
  const withMark=(from:string)=>`CASE WHEN json_extract(w.value,'$.mark') IS NULL THEN ${metadata(from)} ELSE json_set(${metadata(from)},'$.do_not_write',json_extract(w.value,'$.mark')) END`
  try{
   await env.DB.batch([
    env.DB.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT 0 WHERE NOT EXISTS(${guard.sql})`).bind(...guard.params),
    // Another change to one of these people since they were read decides everything again.
    env.DB.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT 0 WHERE EXISTS(SELECT 1 FROM json_each(?1) w WHERE CASE WHEN json_extract(w.value,'$.created')=1
     THEN EXISTS(SELECT 1 FROM contacts ct WHERE ct.project_id=?2 AND lower(ct.email)=json_extract(w.value,'$.address'))
     ELSE NOT EXISTS(SELECT 1 FROM contacts ct WHERE +ct.project_id=?2 AND ct.id=json_extract(w.value,'$.id') AND ${hasAddress("json_extract(w.value,'$.address')")} AND ${contactWritableSql('ct')}
      AND json_extract(ct.metadata_json,'$.opt_outs') IS json_extract(w.value,'$.before') AND (${doNotWriteSql('ct')})=json_extract(w.value,'$.marked')) END)`).bind(rows,projectId),
    // The + keeps this on the primary key. Otherwise it reads every contact once for each wish.
    env.DB.prepare(`UPDATE contacts SET metadata_json=${withMark("coalesce(contacts.metadata_json,'{}')")} FROM json_each(?1) w
     WHERE +contacts.project_id=?2 AND contacts.id=json_extract(w.value,'$.id') AND json_extract(w.value,'$.created')=0`).bind(rows,projectId),
    // An address another tool passed on: no first message goes to it before its owner has written here.
    env.DB.prepare(`INSERT INTO contacts(id,project_id,email,metadata_json,created_at) SELECT json_extract(w.value,'$.id'),?2,json_extract(w.value,'$.address'),${withMark("json_object('api_asserted_by',json_extract(w.value,'$.opt_outs[0].tool'))")},?3
     FROM json_each(?1) w WHERE json_extract(w.value,'$.created')=1`).bind(rows,projectId,now),
    env.DB.prepare(`INSERT INTO audit_events(id,project_id,at,category,action,outcome,actor_type,actor_id,source,target_type,target_id,purpose,detail_json)
     SELECT json_extract(e.value,'$.id'),?2,?3,'data',json_extract(e.value,'$.action'),'succeeded','user',?4,'api','contact',json_extract(e.value,'$.contact'),NULL,json_extract(e.value,'$.detail') FROM json_each(?1) e`)
     .bind(events,projectId,now,actor.id),
    receipt(results),
   ])
   return results
  }catch(error){if(!String(error).includes('IMPORT_ATOMIC_GUARD'))throw error}
 }
 throw new HTTPException(409,{message:'These people or your access changed. Try again.'})
}
