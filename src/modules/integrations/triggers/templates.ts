import {renderPlaceholders} from '../../macros/placeholders'
import {HTTPException} from 'hono/http-exception'
export type CustomerEvent='request_received'|'ticket_solved'
/** A default promises a time only where the business set one: `expected_reply` is the sentence with that time, or nothing. */
export const defaultTriggers=[
 {event:'request_received' as const,channel:'*',brand_id:'*',enabled:1,subject:'Request {{ticket.id}} received',body:'Hi {{requester.name | there}},\n\nWe received your request {{ticket.id}}. {{expected_reply | We will get back to you.}}\n\n{{brand.name}}',expected_reply_time:''},
 {event:'ticket_solved' as const,channel:'*',brand_id:'*',enabled:1,subject:'Request {{ticket.id}} solved',body:'Hi {{requester.name | there}},\n\nYour request {{ticket.id}} has been solved. Reply if you need more help.\n\n{{brand.name}}',expected_reply_time:''},
]
/** The macro renderer and its fallback syntax are shared across both surfaces. */
export function renderNotificationTemplate(template:string,values:Record<string,unknown>){
 const {text,unresolved}=renderPlaceholders(template,values)
 if(unresolved.length||text.includes('{{')||text.includes('}}'))throw new HTTPException(400,{message:`Missing notification template values: ${unresolved.join(', ')||'invalid placeholder'}`})
 return text
}
