import type {Env} from '../../../platform/env'
import {contactWritableSql} from '../../../platform/contact-state'
import {mailboxProofSql} from '../../identity/mailbox'
import {ERASED_SUBJECT,FACT_TYPE} from './model'

/** Removes what tools said about this person: the facts matched to them, and those waiting under an address of
 * theirs unless that address is somebody else's proven one. Only the id of each stays, so the same reference
 * sent again after the erasure is refused instead of bringing the person back. */
export function factErasureStatements(env:Env,projectId:string,contactId:string,emails:string[]){
 return [env.DB.prepare(`UPDATE context_tracked_events SET subject_id='${ERASED_SUBJECT}',payload='{}',created_at=0 WHERE project_id=?1 AND type='${FACT_TYPE}' AND (
   subject_id IN (SELECT ?2 UNION SELECT contact_id FROM mailbox_contact_aliases WHERE project_id=?1 AND canonical_id=?2)
   OR subject_id IN (SELECT 'address:'||lower(trim(own.value)) FROM json_each(?3) own WHERE trim(own.value)<>'' AND NOT EXISTS(SELECT 1 FROM contacts other
    WHERE other.project_id=?1 AND lower(other.email)=lower(trim(own.value)) AND other.id<>?2 AND ${contactWritableSql('other')} AND ${mailboxProofSql('other')})))`)
  .bind(projectId,contactId,JSON.stringify(emails))]
}
