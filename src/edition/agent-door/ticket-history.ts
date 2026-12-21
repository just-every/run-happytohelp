import type {Env} from '../../platform/env'
import {authorEvidence,originalRequesterSql} from '../../modules/conversations/author-read'
import {realContactSql} from '../../modules/customers/no-requester'
import {livePortalContact} from '../../modules/portal/identity'

// Ticket history can contain both sides of a mailbox merge. Do not expose
// a retired contact through an old change, even on a still-visible ticket.
export async function ticketHistory(env:Env,ticket:any){
 const ids=new Set<string>()
 function visit(update:(id:string)=>string|null){
  const field=(row:any,key:string)=>{if(typeof row?.[key]==='string')row[key]=update(row[key])}
  field(ticket,'contact_id')
  field(ticket,'requester_id')
  if(ticket.submitter_type==='contact')field(ticket,'submitter_id')
  for(const item of ticket.history){
   if(item.actor_type==='contact')field(item,'actor_id')
   for(const side of ['from','to']){
    field(item.changes.requester_id,side)
    if((item.changes.submitter_type?.[side]??ticket.submitter_type)==='contact')field(item.changes.submitter_id,side)
   }
  }
 }
 visit(id=>{ids.add(id);return id})
 const row=await env.DB.prepare(`SELECT ${originalRequesterSql} requester_json,
  (SELECT json_group_array(ct.id) FROM json_each(?) wanted CROSS JOIN contacts ct
   WHERE ct.id=wanted.value AND instr(ct.id,'@')=0 AND ct.project_id=c.project_id AND ${livePortalContact()} AND ${realContactSql('ct')}) visible
  FROM conversations c WHERE c.project_id=? AND c.id=?`).bind(JSON.stringify([...ids]),ticket.project_id,ticket.id)
  .first<{requester_json:string|null;visible:string}>()
 const visible=new Set<string>(JSON.parse(row?.visible??'[]'))
 visit(id=>visible.has(id)?id:null)
 ticket.original_requester=authorEvidence(row?.requester_json)
}
