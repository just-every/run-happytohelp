import {agentErasureStatements,checkAgentArtifacts,operatorPolicyRefs} from '../../vendor/agent-base/modules/agent-door/index.ts'
import type {Env} from '../../platform/env'
import {contactAgentArtifacts,memberAgentArtifacts} from './artifacts.ts'
/**
 * The agent door keeps its own copies of people and customer records: native attribution
 * (h2h_agent_operations) and Base's agents, audit, events, approvals, reviews and saved
 * outcomes (vendor ADOPTING.md, "Client custody boundary"). Native erasure rewrites those
 * copies in its own atomic batch. Ids, tools, targets, times, classes and decisions remain.
 */

/** The name member erasure gives the anonymized account (management/member-erasure.ts). */
export const formerTeammate='Former teammate'

// The door serves one linked workspace, so another workspace's erasure never reaches its stores.
export async function contactDoorErasure(env:Env,projectId:string,contactId:string,now:number,emails:readonly string[]){
 await checkAgentArtifacts(env.DB,contactAgentArtifacts)
 if(!await env.DB.prepare('SELECT 1 FROM h2h_business_project WHERE singleton=1 AND project_id=?').bind(projectId).first())return []
 const contact=await env.DB.prepare('SELECT email,external_id FROM contacts WHERE project_id=? AND id=?').bind(projectId,contactId).first<{email:string|null;external_id:string|null}>()
 const conversations=(await env.DB.prepare('SELECT id FROM conversations WHERE project_id=? AND contact_id=?').bind(projectId,contactId).all<{id:string}>()).results
 const operations=(await env.DB.prepare("SELECT id FROM h2h_agent_operations WHERE project_id=? AND target_type='conversation' AND target_id IN (SELECT id FROM conversations WHERE project_id=? AND contact_id=?)").bind(projectId,projectId,contactId).all<{id:string}>()).results
 const values=[contactId,...new Set([...emails,...(contact?.email?[contact.email]:[])]),...(contact?.external_id?[{sourceUserId:contact.external_id}]:[]),...conversations.map(row=>row.id),...operations.map(row=>row.id)]
 const erasureId=crypto.randomUUID()
 const statements=await agentErasureStatements({db:env.DB,map:contactAgentArtifacts,subject:{values:JSON.stringify(values)},secret:String(env.INTEGRATION_ENCRYPTION_KEY??''),
  tombstone:{erasure_id:erasureId,at:new Date(now).toISOString()},
  // The outer native erasure already checkpoints and invalidates transfers once.
  checkpoint:async()=>[]})
 // Native held work still closes as refused; its content and replay handle are tombstones.
 return [
  ...statements,
  env.DB.prepare("UPDATE agent_door_approvals SET state='refused' WHERE state='held' AND json_extract(saved,'$.tombstone.erasure_id')=?").bind(erasureId),
  // Use the original admitted recipients, including people since removed
  // from the thread. A reply with a removed fingerprint cannot dispatch again.
  env.DB.prepare(`UPDATE h2h_agent_operations SET result_json=json_remove(result_json,
    '$.notification_recipient_digest','$.notification_recipient_ids','$.notification_subject_digest')
   WHERE project_id=?1 AND tool='happytohelp.conversations.reply'
    AND json_extract(result_json,'$.notification_recipient_digest') IS NOT NULL
    AND (target_id IN (SELECT id FROM conversations WHERE project_id=?1 AND contact_id=?2)
     OR EXISTS(SELECT 1 FROM json_each(result_json,'$.notification_recipient_ids') WHERE value IN (
      SELECT ?2 UNION SELECT contact_id FROM mailbox_contact_aliases WHERE project_id=?1 AND canonical_id=?2))
     OR json_type(result_json,'$.notification_recipient_ids') IS NULL)`).bind(projectId,contactId),
 ]
}

const quoted=(value:string)=>JSON.stringify(value)
const escapeRegExp=(value:string)=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
type Value={value:string|null;id?:string|null}

/**
 * Every copy of an erased teammate's name and email in the door stores becomes the
 * anonymized account's. An agent the teammate sponsored keeps its id; its display name
 * loses only an embedded copy of the teammate's name. Run before the account is anonymized.
 */
export async function memberDoorErasure(env:Env,userId:string,now:number,erasureId:string):Promise<D1PreparedStatement[]>{
 const db=env.DB
 const member=await db.prepare('SELECT email FROM users WHERE id=?').bind(userId).first<{email:string}>()
 const operations=(await db.prepare('SELECT id FROM h2h_agent_operations WHERE sponsor_id=?').bind(userId).all<{id:string}>()).results
 const tombstones=await agentErasureStatements({db,map:memberAgentArtifacts,subject:{values:JSON.stringify([userId,member?.email,...operations.map(row=>row.id)].filter(Boolean)),operatorPolicyRefs:JSON.stringify(await operatorPolicyRefs(db,userId))},secret:String(env.INTEGRATION_ENCRYPTION_KEY??''),
  tombstone:{erasure_id:erasureId,at:new Date(now).toISOString()},checkpoint:async()=>[]})
 // D1 limits compound SELECTs, so each copy is its own read.
 const read=async(queries:string[])=>(await db.batch<Value>(queries.map(sql=>db.prepare(sql).bind(userId)))).flatMap(result=>result.results)
 const [names,emails,agents]=await Promise.all([
  read([`SELECT name value FROM users WHERE id=?1`,`SELECT sponsor_name value FROM h2h_agent_operations WHERE sponsor_id=?1`,
   `SELECT json_extract(a.value,'$.name') value FROM h2h_agent_operations o,json_each(o.approvers_json) a WHERE json_extract(a.value,'$.id')=?1`,
   `SELECT sponsor_name value FROM agent_door_agents WHERE sponsor=?1`,`SELECT json_extract(row,'$.sponsor.name') value FROM agent_door_audit WHERE json_extract(row,'$.sponsor.id')=?1`,
   `SELECT json_extract(event,'$.actor.for.name') value FROM agent_door_events WHERE json_extract(event,'$.actor.for.id')=?1`,
   `SELECT json_extract(event,'$.actor.person.name') value FROM agent_door_events WHERE json_extract(event,'$.actor.person.id')=?1`,
   `SELECT json_extract(saved,'$.principal.person.name') value FROM agent_door_approvals WHERE json_extract(saved,'$.principal.person.id')=?1`,
   `SELECT json_extract(m.value,'$.name') value FROM agent_door_approvals p,json_each(p.approvals) m WHERE json_extract(m.value,'$.person')=?1`,
   `SELECT json_extract(saved,'$.principal.person.name') value FROM agent_door_reviews WHERE json_extract(saved,'$.principal.person.id')=?1`]),
  read([`SELECT email value FROM users WHERE id=?1`,
   ...['agent_door_approvals','agent_door_reviews'].map(table=>`SELECT json_extract(saved,'$.principal.person.email') value FROM ${table} WHERE json_extract(saved,'$.principal.person.id')=?1`)]),
  read([`SELECT id,name value FROM agent_door_agents WHERE sponsor=?1`,`SELECT agent_id id,agent_name value FROM h2h_agent_operations WHERE sponsor_id=?1`,
   `SELECT json_extract(row,'$.agent.id') id,json_extract(row,'$.agent.name') value FROM agent_door_audit WHERE json_extract(row,'$.sponsor.id')=?1`,
   `SELECT json_extract(event,'$.actor.agent.id') id,json_extract(event,'$.actor.agent.name') value FROM agent_door_events WHERE json_extract(event,'$.actor.for.id')=?1`,
   ...['agent_door_approvals','agent_door_reviews'].map(table=>`SELECT json_extract(saved,'$.principal.agent.id') id,json_extract(saved,'$.principal.agent.name') value FROM ${table} WHERE json_extract(saved,'$.principal.person.id')=?1`)]),
 ])
 const known=[...new Set(names.map(row=>row.value).filter((value):value is string=>!!value?.trim()&&value!==formerTeammate))]
 const addresses=[...new Set(emails.map(row=>row.value).filter((value):value is string=>!!value?.trim()&&value!=='erased:'+userId))]
 // The teammate's names and first names, longest first, as whole words.
 const words=[...new Set(known.flatMap(name=>[name.trim(),name.trim().split(/\s+/)[0]!]).filter(word=>word.length>1))].sort((a,b)=>b.length-a.length)
 const embedded=words.length?new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map(escapeRegExp).join('|')})(?![\\p{L}\\p{N}])`,'giu'):null
 const renamed=[...new Map(agents.flatMap(({id,value})=>{
  if(!id||!value||!embedded)return []
  const to=value.replace(embedded,formerTeammate)
  return to===value?[]:[[id+'\n'+value,{id,from:value,to}] as const]
 })).values()]
 const statement=(sql:string,...values:unknown[])=>db.prepare(sql).bind(userId,formerTeammate,...values)
 // Saved native outputs embed attribution without ids (ticket history, activity rows):
 // replace whole JSON strings and "<agent> for <person>" labels before keyed rewrites.
 const text=(table:string,column:string,from:string,to:string)=>statement(`UPDATE ${table} SET ${column}=replace(${column},?3,?4) WHERE instr(${column},?3)>0`,from,to)
 const outputs=(from:string,to:string)=>[text('agent_door_calls','outcome',from,to),text('agent_door_approvals','result',from,to)]
 const label=(agent:string)=>`${agent}||' for '||?2`
 return [
  ...tombstones,
  ...known.flatMap(name=>[
   ...outputs(quoted(name),quoted(formerTeammate)),
   ...outputs(' for '+quoted(name).slice(1),' for '+quoted(formerTeammate).slice(1)),
   ...['agent_door_approvals','agent_door_reviews'].map(table=>text(table,'saved',quoted('Assign to '+name),quoted('Assign to '+formerTeammate))),
  ]),
  ...addresses.flatMap(address=>outputs(quoted(address),quoted('erased:'+userId))),
  ...renamed.flatMap(({from,to})=>[...outputs(quoted(from),quoted(to)),...outputs(quoted(from).slice(0,-1)+' for ',quoted(to).slice(0,-1)+' for ')]),
  statement('UPDATE h2h_agent_operations SET sponsor_name=?2 WHERE sponsor_id=?1'),
  statement(`UPDATE h2h_agent_operations SET approvers_json=(SELECT json_group_array(CASE WHEN json_extract(a.value,'$.id')=?1 THEN json_set(a.value,'$.name',?2) ELSE json(a.value) END) FROM json_each(h2h_agent_operations.approvers_json) a)
   WHERE EXISTS(SELECT 1 FROM json_each(h2h_agent_operations.approvers_json) WHERE json_extract(value,'$.id')=?1)`),
  statement('UPDATE agent_door_agents SET sponsor_name=?2 WHERE sponsor=?1'),
  statement(`UPDATE agent_door_events SET event=json_set(event,'$.actor.for.name',?2,'$.actor.label',${label("json_extract(event,'$.actor.agent.name')")}) WHERE json_extract(event,'$.actor.for.id')=?1`),
  statement(`UPDATE agent_door_events SET event=json_set(event,'$.actor.person.name',?2) WHERE json_extract(event,'$.actor.person.id')=?1`),
  statement(`UPDATE agent_door_audit SET row=json_set(row,'$.sponsor.name',?2,'$.label',${label("json_extract(row,'$.agent.name')")}) WHERE json_extract(row,'$.sponsor.id')=?1`),
  statement(`UPDATE agent_door_approvals SET saved=json_set(saved,'$.principal.person.name',?2,'$.principal.person.email','erased:'||?1) WHERE json_extract(saved,'$.principal.person.id')=?1`),
  statement(`UPDATE agent_door_approvals SET approvals=(SELECT json_group_array(CASE WHEN json_extract(m.value,'$.person')=?1 THEN json_set(m.value,'$.name',?2) ELSE json(m.value) END) FROM json_each(agent_door_approvals.approvals) m)
   WHERE EXISTS(SELECT 1 FROM json_each(agent_door_approvals.approvals) WHERE json_extract(value,'$.person')=?1)`),
  statement(`UPDATE agent_door_reviews SET saved=json_set(saved,'$.principal.person.name',?2,'$.principal.person.email','erased:'||?1) WHERE json_extract(saved,'$.principal.person.id')=?1`),
  ...[['agent_door_approvals','result'],['agent_door_calls','outcome']].map(([table,column])=>statement(`UPDATE ${table} SET ${column}=json_set(${column},'$.receipt.prepared_by.for.name',?2,'$.receipt.prepared_by.label',${label(`json_extract(${column},'$.receipt.prepared_by.agent.name')`)}) WHERE json_extract(${column},'$.receipt.prepared_by.for.id')=?1`)),
  ...renamed.flatMap(({id,from,to})=>[
   statement('UPDATE h2h_agent_operations SET agent_name=?4 WHERE sponsor_id=?1 AND agent_id=?3 AND agent_name=?5',id,to,from),
   statement('UPDATE agent_door_agents SET name=?4 WHERE sponsor=?1 AND id=?3 AND name=?5',id,to,from),
   statement(`UPDATE agent_door_events SET event=json_set(event,'$.actor.agent.name',?4,'$.actor.label',?4||' for '||?2) WHERE json_extract(event,'$.actor.for.id')=?1 AND json_extract(event,'$.actor.agent.id')=?3 AND json_extract(event,'$.actor.agent.name')=?5`,id,to,from),
   statement(`UPDATE agent_door_audit SET row=json_set(row,'$.agent.name',?4,'$.label',?4||' for '||?2) WHERE json_extract(row,'$.sponsor.id')=?1 AND json_extract(row,'$.agent.id')=?3 AND json_extract(row,'$.agent.name')=?5`,id,to,from),
   ...['agent_door_approvals','agent_door_reviews'].map(table=>statement(`UPDATE ${table} SET saved=json_set(saved,'$.principal.agent.name',?4) WHERE json_extract(saved,'$.principal.person.id')=?1 AND json_extract(saved,'$.principal.agent.id')=?3 AND json_extract(saved,'$.principal.agent.name')=?5`,id,to,from)),
  ]),
 ]
}
