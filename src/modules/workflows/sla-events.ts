import type {Env} from '../../platform/env'
import type {SlaEvent} from './sla-clocks'
import {mergedQuestionsSql} from '../conversation-actions/merged-wait'

/** An answer from nobody: the workspace's own notices, context insights and automatic mail. Joins the authorship as `a`. */
export const machineMessageSql=(role:string)=>`(coalesce(a.source_kind,'') IN ('insight','automatic-email') OR coalesce(${role},'')='system')`
/** An answer a machine sent (admission.ts) starts, reopens and completes nothing. */
export const customerSlaMessageSql=(conversation='c')=>`EXISTS(SELECT 1 FROM messages customer_message LEFT JOIN message_authorship customer_authorship ON customer_authorship.message_id=customer_message.id WHERE customer_message.project_id=${conversation}.project_id AND customer_message.conversation_id=${conversation}.id AND customer_message.actor_role='contact' AND COALESCE(customer_authorship.source_kind,'') NOT IN ('insight','automatic-email'))`

export type SlaSources={journal:SlaEvent[];messages:any[];history:any[];merged:{asked_at:number;merged_at:number}[]}
/** The SLA evidence of many tickets in four statements. Messages and history count
 * only before a ticket's first journal event; after it the journal is authoritative. */
export async function slaEventSources(env:Env,tickets:{project_id:string;id:string}[],now:number){
 const keys=JSON.stringify(tickets.map(t=>[t.project_id,t.id])),inKeys=(alias:string)=>`(${alias}.project_id,${alias}.conversation_id) IN (SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?2))`
 const firstJournal=(alias:string,column:string)=>`${alias}.${column}<=COALESCE((SELECT min(first.at) FROM workflow_events first WHERE first.project_id=${alias}.project_id AND first.conversation_id=${alias}.conversation_id AND first.at<=?1),?1)`
 const [journal,messages,history,merged]=await Promise.all([
  env.DB.prepare(`SELECT e.conversation_id,e.id,e.at,e.kind,e.before_json,CASE WHEN ${machineMessageSql("json_extract(e.after_json,'$.actor_role')")} THEN json_set(e.after_json,'$.is_note',1) ELSE e.after_json END after_json FROM workflow_events e LEFT JOIN message_authorship a ON a.message_id=json_extract(e.after_json,'$.message_id') WHERE ${inKeys('e')} AND e.at<=?1 ORDER BY e.at,e.id`).bind(now,keys).all<SlaEvent&{conversation_id:string}>(),
  env.DB.prepare(`SELECT m.conversation_id,m.id,m.created_at,m.actor_role FROM messages m LEFT JOIN message_authorship a ON a.message_id=m.id WHERE ${inKeys('m')} AND ${firstJournal('m','created_at')} AND m.actor_role<>'system' AND COALESCE(a.source_kind,'') NOT IN ('insight','automatic-email') ORDER BY m.created_at,m.revision`).bind(now,keys).all<any>(),
  env.DB.prepare(`SELECT h.conversation_id,h.id,h.at,h.changes_json FROM ticket_history h WHERE ${inKeys('h')} AND ${firstJournal('h','at')} ORDER BY h.at,h.id`).bind(now,keys).all<any>(),
  env.DB.prepare(mergedQuestionsSql).bind(keys).all<SlaSources['merged'][number]&{conversation_id:string}>()
 ])
 const sources=new Map<string,SlaSources>(tickets.map(t=>[t.id,{journal:[],messages:[],history:[],merged:[]}]))
 for(const row of journal.results)sources.get(row.conversation_id)?.journal.push(row)
 for(const row of messages.results)sources.get(row.conversation_id)?.messages.push(row)
 for(const row of history.results)sources.get(row.conversation_id)?.history.push(row)
 for(const row of merged.results)sources.get(row.conversation_id)?.merged.push(row)
 return sources
}
/** Old tickets retain their real message and status boundaries. Once installed,
 * the journal is authoritative; duplicate message/history evidence is omitted. */
export function slaEvents(ticket:any,{journal,messages,history,merged}:SlaSources,now:number):SlaEvent[]{
 const events:SlaEvent[]=[],journalMessageIds=new Set<string>(),statusTimes=new Set<number>()
 for(const event of journal){
  const after=JSON.parse(event.after_json)
  if(after.message_id)journalMessageIds.add(after.message_id)
  if(JSON.parse(event.before_json??'{}').status_category!==after.status_category)statusTimes.add(event.at)
 }
 const firstJournal=journal.reduce((earliest,event)=>Math.min(earliest,event.at),Infinity)
 const oldHistory=history.filter(h=>h.at<=firstJournal&&!statusTimes.has(h.at)).map(h=>({...h,changes:JSON.parse(h.changes_json)})).filter(h=>h.changes.status_category&&h.changes.status_category.from!==h.changes.status_category.to)
 const initialStatus=oldHistory[0]?.changes.status_category.from??(journal.find(e=>e.kind==='created')?JSON.parse(journal.find(e=>e.kind==='created')!.after_json).status_category:'new')
 if(!journal.some(e=>e.kind==='created'))events.push({id:0,at:ticket.created_at,kind:'created',before_json:'{}',after_json:JSON.stringify({status_category:initialStatus})})
 // Negative IDs are local to replay. Reserve the first range for the
 // status chain through a tied reopen, followed by messages and later changes.
 const first=-messages.length-2*oldHistory.length-1
 let sequence=first+oldHistory.length
 for(const message of messages)if(!journalMessageIds.has(message.id)&&message.created_at<=firstJournal)events.push({id:sequence++,at:message.created_at,kind:message.actor_role==='contact'?'customer_reply':'operator_reply',before_json:'{}',after_json:JSON.stringify({message_id:message.id})})
 // Before the journal a public reply and its reopen were separate rows.
 // Apply the reopen before the tied messages, retaining their revision order.
 // Journal transitions at the boundary have already excluded their duplicates.
 const tied=new Set(events.filter(e=>e.kind==='operator_reply').map(e=>e.at))
 const through=new Map<number,number>()
 for(const [index,h] of oldHistory.entries()){
  const {from,to}=h.changes.status_category
  if(tied.has(h.at)&&['solved','closed'].includes(from)&&!['solved','closed'].includes(to))through.set(h.at,index)
 }
 for(const [index,h] of oldHistory.entries()){
  const {from,to}=h.changes.status_category
  events.push({id:index<=(through.get(h.at)??-1)?first+index:sequence++,at:h.at,kind:'changed',before_json:JSON.stringify({status_category:from}),after_json:JSON.stringify({status_category:to})})
 }
 const resolved=(e:SlaEvent)=>e.at===ticket.resolved_at&&['solved','closed'].includes(JSON.parse(e.after_json).status_category)
 if(ticket.resolved_at!=null&&ticket.resolved_at<=now&&!events.some(resolved)&&!journal.some(resolved))events.push({id:sequence++,at:ticket.resolved_at,kind:'changed',before_json:'{}',after_json:JSON.stringify({status_category:'solved'})})
 events.push(...journal.map(({conversation_id,...event}:any)=>event))
 // A merged question has waited since it was asked. An answer given here before the merge was not for it.
 for(const {asked_at,merged_at} of merged)if(merged_at<=now)events.push({id:0,at:Math.max(asked_at,ticket.created_at,...events.filter(event=>event.kind==='operator_reply'&&event.at<=merged_at).map(event=>event.at+1)),kind:'merged_question',before_json:'{}',after_json:'{}'})
 // Creation always precedes messages. Durable events retain journal order.
 return events.sort((a,b)=>a.at-b.at||(a.kind==='created'?-1:b.kind==='created'?1:a.id-b.id))
}
