import type {Env} from '../../platform/env'

const refused="d.error='Recipient permanently rejected'"
/** Which of these people's addresses last bounced or were permanently refused. A later delivery to
 * the same address clears it. Found through the person's own recorded deliveries, whichever of
 * their contacts received them. */
export async function knownBadAddresses(env:Env,projectId:string,people:readonly {id:string;email:string}[]){
 if(!people.length)return new Set<string>()
 const {results}=await env.DB.prepare(`SELECT id FROM (SELECT json_extract(person.value,'$.id') id,
   (SELECT coalesce(event.state,'bounced') FROM contacts ct
    CROSS JOIN contacts twin ON twin.project_id=ct.project_id AND (twin.id=ct.id OR lower(twin.email)=lower(nullif(ct.email,'')))
    CROSS JOIN notification_delivery_contacts slot ON slot.project_id=twin.project_id AND slot.contact_id=twin.id
    CROSS JOIN email_deliveries d ON d.id=slot.delivery_id
    LEFT JOIN resend_reply_events event ON event.delivery_id=d.id
    WHERE ct.id=json_extract(person.value,'$.id') AND ct.project_id=?2
     AND lower(d.recipient)=json_extract(person.value,'$.email') AND (event.state IS NOT NULL OR ${refused})
    ORDER BY coalesce(event.occurred_at,d.updated_at) DESC,event.state LIMIT 1) outcome
  FROM json_each(?1) person) WHERE outcome='bounced'`).bind(JSON.stringify(people.map(({id,email})=>({id,email}))),projectId).all<{id:string}>()
 return new Set(results.map(row=>row.id))
}
