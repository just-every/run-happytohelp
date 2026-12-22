import {messageToolsSql} from '../../platform/agent-message-tools'
import {realContactSql} from '../customers/no-requester'
import {livePortalContact} from '../portal/identity'
import {contactAvailableSql} from './contact-privacy'

// Never return the stored contact key. A verified mailbox alias may be
// retired, but its opaque ticket-local reference survives while its owner
// is live. An unrelated deleted contact cannot supply evidence.
// `match` selects origin rows o (and may check the live owner).
const contactRef=(ticket:string,project:string,match:string,index?:string)=>`(
 SELECT json_object('kind','contact','ref',o.ref)
 FROM ticket_contact_origins o${index?' INDEXED BY '+index:''}
 JOIN contacts original ON original.project_id=o.project_id AND original.id=o.contact_id
 LEFT JOIN mailbox_contact_aliases link ON link.project_id=o.project_id AND link.contact_id=o.contact_id
 JOIN contacts owner ON owner.project_id=o.project_id AND owner.id=coalesce(link.canonical_id,o.contact_id)
 WHERE o.project_id=${project} AND o.conversation_id=${ticket}
 AND ${match}
 AND ${realContactSql('original')} AND ${realContactSql('owner')} AND ${livePortalContact('owner')}
 AND (link.canonical_id IS NULL OR json_extract(original.metadata_json,'$.mailbox_canonical')=link.canonical_id)
 AND json_extract(original.metadata_json,'$.is_erasing') IS NOT 1
 AND json_extract(original.metadata_json,'$.is_erased') IS NOT 1
 AND NOT EXISTS(SELECT 1 FROM contact_erasures e WHERE e.project_id=o.project_id AND e.contact_id=original.id)
 ORDER BY o.message_id IS NULL DESC LIMIT 1)`

// Use the unique opening row for this ticket. Searching the message index
// for NULL walks every ticket opening in the workspace.
// A source export's requester may already have changed before import.
export const originalRequesterSql=`CASE WHEN ${contactAvailableSql()}
 AND NOT EXISTS(SELECT 1 FROM move_in_conversations i WHERE i.project_id=c.project_id AND i.conversation_id=c.id)
 AND NOT EXISTS(SELECT 1 FROM legacy_import_state i WHERE i.target_table='conversations' AND i.target_key=c.id)
 THEN ${contactRef('c.id','c.project_id','o.message_id IS NULL','ticket_opening_requester')} END`

// The same ticket-local reference for a recorded contact, for example the
// requester a publication recorded. Nothing outside this ticket is linked.
export const ticketContactRefSql=(ticket:string,project:string,contact:string)=>contactRef(ticket,project,`o.contact_id=${contact}`)

export const sponsoredOperationSql=`op.id=a.source_id AND op.project_id=a.project_id
 AND op.target_type='conversation' AND op.target_id=m.conversation_id AND op.tool IN ${messageToolsSql}
 AND json_extract(op.result_json,'$.message_id')=m.id`

// m is a public message selected under existing ticket authority. The
// sponsor is the native actor on a Business reply, never its writer.
export const authorSql=`CASE
 WHEN m.erased_at IS NOT NULL OR NOT EXISTS(SELECT 1 FROM conversations tc
  WHERE tc.id=m.conversation_id AND tc.project_id=m.project_id AND ${contactAvailableSql('tc')}) THEN NULL
 WHEN EXISTS(SELECT 1 FROM message_authorship a WHERE a.project_id=m.project_id
  AND a.message_id=m.id AND a.source_kind='legacy_import' AND a.kind='unknown') THEN NULL
 WHEN m.actor_role='contact' THEN ${contactRef('m.conversation_id','m.project_id','o.message_id=m.id AND owner.id=m.actor_id')}
 WHEN m.actor_role='ai' THEN json_object('kind','ai')
 WHEN m.actor_role='system' THEN json_object('kind','system')
 WHEN m.actor_role IN ('operator','admin','owner') THEN CASE
  WHEN EXISTS(SELECT 1 FROM message_authorship a WHERE a.message_id=m.id AND a.project_id=m.project_id
   AND a.source_kind='business-agent') THEN (SELECT json_object('kind','sponsored')
    FROM message_authorship a JOIN h2h_agent_operations op ON ${sponsoredOperationSql}
    WHERE a.message_id=m.id AND a.project_id=m.project_id)
  WHEN EXISTS(SELECT 1 FROM move_in_message_sources s WHERE s.message_id=m.id AND s.project_id=m.project_id)
   THEN (SELECT json_object('kind','imported_staff') FROM move_in_message_sources s
    WHERE s.message_id=m.id AND s.project_id=m.project_id AND json_valid(s.author_json)
    AND length(trim(json_extract(s.author_json,'$.id')))>0 AND json_extract(s.author_json,'$.role') IN ('owner','admin','operator','agent') AND json_extract(s.author_json,'$.unrecorded') IS NOT 1
    AND NOT EXISTS(SELECT 1 FROM move_in_conversations i WHERE i.project_id=m.project_id
     AND i.conversation_id=m.conversation_id AND i.vendor='mailbox'))
  WHEN EXISTS(SELECT 1 FROM message_authorship a WHERE a.message_id=m.id AND a.project_id=m.project_id
   AND a.source_kind='legacy_import') THEN json_object('kind','imported_staff')
  WHEN EXISTS(SELECT 1 FROM memberships staff WHERE staff.project_id=m.project_id AND staff.user_id=m.actor_id)
   THEN json_object('kind','staff')
 END END`

export const authorEvidence=(value:unknown)=>typeof value==='string'?JSON.parse(value):{kind:'unknown'}
