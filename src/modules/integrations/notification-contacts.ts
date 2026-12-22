import {doNotWriteSql} from '../customers/do-not-write'
import {provenAddressSql} from './inbound-authority'
import {noticeParticipantSql} from './participant-proof'
import {consumedReplyGrantSql} from './notice-address-proof'

/** Shared by automatic notices and message relays. Merely naming a Cc address
 * does not prove it; an explicit operator preference proves only that preference. */
export const noticeParticipantProofSql=(ct:string,cp:string,conversation=`${cp}.conversation_id`)=>`(((${provenAddressSql(ct)} OR ${consumedReplyGrantSql(ct,conversation)}) AND ${noticeParticipantSql(ct,cp)})
 OR (json_extract(${ct}.metadata_json,'$.provided_email_source')='operator' AND nullif(trim(json_extract(${ct}.metadata_json,'$.provided_email')),'') IS NOT NULL))`

/** All current recipients, with automatic eligibility kept separate so a human
 * reply can still address every participant at their collected preference.
 * Recipients are found from the conversation itself: its own contact and its
 * participants are two arms of ids, and each contact is then read by its key.
 * The workspace filter is kept off the index (`+`), so a large imported
 * workspace is never searched contact by contact for one conversation. */
export const notificationContactsSql=contactsSql()
/** The same recipients as a follow-up of this ticket will find them. A reply address proves a mailbox only on the
 * ticket it was used on, so that proof does not carry into a ticket which does not exist yet. */
export const followupContactsSql=contactsSql("''")
function contactsSql(grantTicket='c.id'){return `SELECT ct.*,c.id conversation_id,c.project_id notification_project_id,
 CASE WHEN c.channel='widget' THEN c.contact_id END widget_contact_id,
 ${consumedReplyGrantSql('ct',grantTicket)} notice_grant_proven,${doNotWriteSql('ct')} do_not_write,
 (ct.id=c.contact_id OR (coalesce(json_extract(ct.metadata_json,'$.unverified_sender'),0)!=1
 AND EXISTS(SELECT 1 FROM conversation_participants cp WHERE cp.conversation_id=c.id AND cp.contact_id=ct.id AND ${noticeParticipantProofSql('ct','cp',grantTicket)}))) notice_eligible
 FROM conversations c CROSS JOIN contacts ct ON ct.id IN (SELECT c.contact_id UNION ALL SELECT cp.contact_id FROM conversation_participants cp WHERE cp.conversation_id=c.id)
 AND +ct.project_id=c.project_id`}
