import {realContactSql} from '../../modules/customers/no-requester'
import {mailboxOwnerSql} from '../../modules/integrations/inbound-authority'
import {customerMailboxHistorySql} from '../../modules/move-in/mailbox-privacy'
import {livePortalContact} from '../../modules/portal/identity'

export interface ReplyReader {
 id:string
 channel:'portal'|'widget'
 label:string
}

// Match the requester and enabled company membership doors in portalTicketScope.
// A portal identity may read as soon as it signs in, even with no current session.
const companyMembers=`SELECT member.contact_id FROM contact_companies requester
 JOIN companies account ON account.id=requester.company_id AND account.project_id=requester.project_id
 JOIN contact_companies member ON member.company_id=account.id AND member.project_id=account.project_id
 WHERE requester.contact_id=c.contact_id AND requester.project_id=c.project_id
 AND account.portal_company_view=1 AND account.merged_into IS NULL`
/** Whether a person reads their tickets at this one address alone. An address that a visitor only typed proves nothing about who reads
 * the chat, a changed one is not where their portal opens, and people of the same company may read there too. */
export const readsAloneSql=`SELECT 1 FROM (SELECT ct.id contact_id,ct.project_id FROM contacts ct WHERE ct.id=? AND ct.project_id=? AND lower(ct.email)=? AND ${mailboxOwnerSql('ct')}) c
 WHERE NOT EXISTS(SELECT 1 FROM portal_identities identity WHERE identity.project_id=c.project_id
  AND (identity.contact_id=c.contact_id AND lower(identity.email)<>? OR identity.contact_id<>c.contact_id AND identity.contact_id IN (${companyMembers})))`
// A follow-up is a native ticket, so customers read it even when the closed ticket was a team-only mailbox import.
export const replyReadersSql=(followUp=false)=>{
 const eligible=`c.id=? AND c.project_id=? AND ct.project_id=c.project_id
 AND ${realContactSql('ct')} AND ${livePortalContact()}${followUp?'':` AND ${customerMailboxHistorySql()}`}`
 return `SELECT ct.id AS id,'portal' AS channel,identity.email AS label FROM conversations c
 JOIN contacts ct ON ct.id IN (SELECT c.contact_id UNION ${companyMembers})
 JOIN portal_identities identity ON identity.contact_id=ct.id AND identity.project_id=ct.project_id
 WHERE ${eligible}
 -- The widget transcript follows the requester, including email-origin tickets.
 UNION ALL SELECT ct.id AS id,'widget' AS channel,coalesce(nullif(trim(ct.name),''),'Customer') AS label
 FROM conversations c JOIN contacts ct ON ct.id=c.contact_id
 WHERE ${eligible} ORDER BY channel,id`
}

/** Where mail to the people of this ticket goes. An address changed after the reply was prepared would leave the reply on the ticket
 * and its mail unsent, so the write asks once more. */
export const replyAddressesSql=`SELECT json_group_array(json_array(id,email,preferred,source)) addresses FROM (SELECT ct.id,ct.email,
 json_extract(ct.metadata_json,'$.provided_email') preferred,json_extract(ct.metadata_json,'$.provided_email_source') source
 FROM conversations c JOIN contacts ct ON ct.id IN (SELECT c.contact_id UNION SELECT cp.contact_id FROM conversation_participants cp WHERE cp.conversation_id=c.id)
 WHERE c.id=? AND c.project_id=? ORDER BY ct.id)`

export const replyReadersParams=(id:string,projectId:string)=>[id,projectId,id,projectId]
export const replyReadersGuard=(readers:readonly ReplyReader[],followUp=false)=>({
 sql:`(SELECT json_group_array(json_array(id,channel)) FROM (${replyReadersSql(followUp)}))=?`,
 value:JSON.stringify(readers.map(({id,channel})=>[id,channel])),
})
