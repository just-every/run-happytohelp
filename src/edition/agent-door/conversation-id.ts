import type {Actor,Env} from '../../platform/env'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {ticketReferenceMatch} from '../../modules/tickets/reference'

type Caller=Pick<ToolContext,'clientId'>
const where='Use id from a row of happytohelp.conversations.list. There q finds a ticket by its subject, email or requester_id by its customer, and source_ticket_id by its number in the product it came from'

/** The one ticket the caller can read that `given` names in another way: by the number people see, by its number in the
 * product it came from, or by one of its messages. Null when none or more than one does. */
async function named(env:Env,actor:Actor,given:string){
 const reference=ticketReferenceMatch(given,'c.id')
 const {results}=await env.DB.prepare(`SELECT c.id,found.how FROM (
   ${reference?`SELECT c.id,'number' how FROM conversations c WHERE ${reference.sql} UNION ALL `:''}SELECT conversation_id id,'source' how FROM move_in_conversations WHERE source_id=? AND project_id=?
   UNION ALL SELECT conversation_id,'message' FROM messages WHERE id=? AND project_id=?) found JOIN conversations c ON c.id=found.id
  WHERE c.project_id=? AND ${ticketScopeSql('?')} AND ${contactAvailableSql()} LIMIT 2`)
  .bind(...(reference?.params??[]),given.replace(/^#/,''),actor.projectId,given,actor.projectId,actor.projectId,actor.id).all<{id:string;how:'number'|'source'|'message'}>()
 return results.length===1?results[0]!:null
}
const is={number:'this is the number people see',source:'this is the ticket\'s number in the product it came from',message:'this is a message\'s id'}

/** The refusal of a call whose ticket id names no ticket the caller can read. It says the same for one that is hidden. */
export async function unknownConversation(env:Env,who:Caller,actor:Actor,given:string,argument='id'){
 // A connected application holds a list of its own tickets and learns of no other.
 if(who.clientId?.startsWith('edition:'))return new ToolRefusal('not_found')
 const ticket=await named(env,actor,given)
 return new ToolRefusal('not_found',undefined,ticket
  ?{reason:`${argument}: ${is[ticket.how]}, not the ticket's id. Its id is in conversation_id: call again with that`,conversation_id:ticket.id}
  :{reason:`${argument}: no ticket you can read has this id. ${where}`})
}
/** The same where a message of the ticket was named too, and it is the message that no longer fits. */
export async function unknownTurn(env:Env,who:Caller,actor:Actor,given:string,argument:string,why:string){
 const here=await env.DB.prepare(`SELECT 1 FROM conversations c WHERE c.id=? AND c.project_id=? AND ${ticketScopeSql('?')} AND ${contactAvailableSql()}`).bind(given,actor.projectId,actor.id).first()
 return here&&!who.clientId?.startsWith('edition:')?new ToolRefusal('not_found',undefined,{reason:`${argument}: ${why}`}):unknownConversation(env,who,actor,given)
}
