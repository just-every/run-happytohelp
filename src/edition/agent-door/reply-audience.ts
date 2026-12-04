import {realContactSql} from '../../modules/customers/no-requester'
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
const eligible=`c.id=? AND c.project_id=? AND ct.project_id=c.project_id
 AND ${realContactSql('ct')} AND ${livePortalContact()} AND ${customerMailboxHistorySql()}`
export const replyReadersSql=`SELECT ct.id AS id,'portal' AS channel,identity.email AS label FROM conversations c
 JOIN contacts ct ON ct.id IN (SELECT c.contact_id UNION ${companyMembers})
 JOIN portal_identities identity ON identity.contact_id=ct.id AND identity.project_id=ct.project_id
 WHERE ${eligible}
 -- The widget transcript follows the requester, including email-origin tickets.
 UNION ALL SELECT ct.id AS id,'widget' AS channel,coalesce(nullif(trim(ct.name),''),'Customer')||' ('||ct.id||')' AS label
 FROM conversations c JOIN contacts ct ON ct.id=c.contact_id
 WHERE ${eligible} ORDER BY channel,id`

export const replyReadersParams=(id:string,projectId:string)=>[id,projectId,id,projectId]
export const replyReadersGuard=(readers:readonly ReplyReader[])=>({
 sql:`(SELECT json_group_array(json_array(id,channel)) FROM (${replyReadersSql}))=?`,
 value:JSON.stringify(readers.map(({id,channel})=>[id,channel])),
})
