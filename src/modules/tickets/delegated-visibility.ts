import {customerMailboxHistorySql} from '../move-in/mailbox-privacy'
import {realContactSql} from '../customers/no-requester'

const absentCompany=`NOT EXISTS(SELECT 1 FROM contact_companies WHERE project_id=c.project_id AND contact_id=c.contact_id)`
const systemRequester=`EXISTS(SELECT 1 FROM contacts ct WHERE ct.project_id=c.project_id AND ct.id=c.contact_id AND NOT ${realContactSql('ct')}
 AND ct.email IS NULL AND ct.external_id IS NULL AND ct.is_verified=0 AND json_extract(ct.metadata_json,'$.provided_email') IS NULL)
 AND NOT EXISTS(SELECT 1 FROM portal_identities WHERE project_id=c.project_id AND contact_id=c.contact_id)
 AND NOT EXISTS(SELECT 1 FROM move_in_contact_keys WHERE project_id=c.project_id AND contact_id=c.contact_id AND email_digest IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM sessions WHERE project_id=c.project_id AND role='contact' AND contact_id=c.contact_id)
 AND NOT EXISTS(SELECT 1 FROM conversation_participants WHERE conversation_id=c.id)
 AND ${absentCompany}`

// Portal sessions also authenticate the contact conversation API. Its detail
// and list include priority. An email channel alone never establishes privacy.
export const priorityCustodySql=`CASE WHEN NOT (${customerMailboxHistorySql()}) THEN 'mailbox-history'
 WHEN ${systemRequester} THEN 'no-requester'
 WHEN ${absentCompany} THEN 'requester' ELSE 'shared' END`
