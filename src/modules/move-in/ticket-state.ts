import type {NativeValue} from './readers/normalise'

/** A deleted Zendesk ticket (marking one as spam deletes it too) is finished there, and nobody waits in it. */
const states:Record<string,Record<string,string>>={
 mailbox:{closed:'closed',open:'open',solved:'solved'},
 zendesk:{new:'new',open:'open',pending:'pending',hold:'on_hold',solved:'solved',closed:'closed',deleted:'solved'},
 freshdesk:{open:'open',pending:'pending',resolved:'solved',closed:'closed',spam:'solved',deleted:'solved'},
 helpscout:{active:'open',pending:'pending',closed:'solved',spam:'solved'},
 intercom:{open:'open',snoozed:'on_hold',closed:'solved'},
}
/** Freshdesk lets a company name statuses of its own, such as "Waiting for parts". Only Resolved and
 * Closed finish a ticket there, so somebody still waits in one of these. */
export const sourceCategory=(vendor:string,state:string):string|undefined=>states[vendor]?.[state]??(vendor==='freshdesk'&&state.startsWith('custom_status:')?'open':undefined)

/** Source lifecycle categories are explicit. Help Scout and Intercom use Closed
 * for a reopenable resolution, so they map to Solved. Zendesk/Freshdesk also
 * distinguish a final Closed state, which must retain native follow-up behavior. */
export function completeImportedTicket(value:NativeValue){
 const source=value.tables.move_in_conversations?.[0]
 for(const row of value.tables.conversations??[]){
  row.subject??=source?.subject??''
  if(value.source.ticket_fields===1){row.priority??='normal';row.submitter_id??=row.contact_id;row.submitter_type??='contact'}
  if(!source)throw Error('imported_ticket_source_required')
  const category=source.vendor==='freshdesk'&&source.source_state==='spam'?(row.resolved_at===null?'open':'solved'):sourceCategory(source.vendor,source.source_state)
  if(!category&&row.status_category==null)throw Error('imported_ticket_state_unsupported')
  row.status_id??=category;row.status_category??=category
  const channels:Record<string,string>={email:'email',outbound_email:'email',web:'widget',chat:'widget',messenger:'widget',beaconchat:'widget',phone:'phone',voice:'phone',portal:'portal',feedback_widget:'widget',unknown:'unknown'}
  row.channel??=channels[source.source_channel]??'unknown'
 }
 return value
}
