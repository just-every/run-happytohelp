import type {D1Sql} from '../import-kit/src/d1/types'
import type {NativeValue} from './readers/normalise'

/** A vendor address cannot acquire a second membership through an existing account. */
export function staffEmailAvailable(userAlias:string,emailSql:string){
 return `NOT EXISTS(SELECT 1 FROM users ${userAlias} WHERE lower(${userAlias}.email)=lower(${emailSql}))`
}

export function newStaffGuard(project:string,value:NativeValue):D1Sql {
 const user=value.tables.users[0]
 const groups=value.tables.ticket_group_members.map(row=>row.group_id)
 const role=value.tables.project_roles[0]
 return {
  sql:`INSERT INTO ik_d1_assertions(ok) SELECT CASE WHEN
   ${staffEmailAvailable('existing','?1')}
   AND NOT EXISTS(SELECT 1 FROM identity_tokens WHERE project_id=?2 AND kind='invite'
    AND lower(email)=lower(?1) AND consumed_at IS NULL AND expires_at>CAST(unixepoch('subsec')*1000 AS INTEGER))
   AND NOT EXISTS(SELECT 1 FROM project_roles WHERE project_id=?2 AND name=?4)
   AND NOT EXISTS(SELECT 1 FROM json_each(?3) incoming WHERE NOT EXISTS(
    SELECT 1 FROM ticket_groups native WHERE native.project_id=?2 AND native.id=incoming.value))
   THEN 1 ELSE 0 END`,
  params:[user.email,project,JSON.stringify(groups),role?.name??null]
 }
}

/** Current use of an imported member belongs to the installation, not the import. */
export function importedStaffInUse(target:string,project:string,ownedConversation:string){
 return `EXISTS(SELECT 1 FROM memberships access WHERE access.user_id=${target} AND access.project_id<>${project})
  OR EXISTS(SELECT 1 FROM credentials credential WHERE credential.user_id=${target})
  OR EXISTS(SELECT 1 FROM sessions session WHERE session.actor_id=${target})
  OR EXISTS(SELECT 1 FROM magic_signins link WHERE link.user_id=${target})
  OR EXISTS(SELECT 1 FROM identity_tokens token WHERE token.user_id=${target})
  OR EXISTS(SELECT 1 FROM member_roles role WHERE role.role_key=${target} AND role.user_id<>${target})
  OR EXISTS(SELECT 1 FROM conversations c WHERE c.project_id=${project} AND c.assigned_to=${target} AND NOT ${ownedConversation})
  OR EXISTS(SELECT 1 FROM messages message WHERE message.project_id=${project} AND message.actor_role IN ('owner','admin','operator') AND message.actor_id=${target})
  OR EXISTS(SELECT 1 FROM conversation_notes note JOIN conversations c ON c.id=note.conversation_id WHERE c.project_id=${project} AND note.user_id=${target})`
}
