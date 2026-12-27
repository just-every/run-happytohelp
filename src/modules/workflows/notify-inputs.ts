import {senderNameSql,workspaceMailSql} from '../integrations/workspace-sender'
import {notificationTicketSql} from '../integrations/triggers/eligibility'
import {notificationContactsSql} from '../integrations/notification-contacts'

// Read the template values, proven addresses (including additions to the group)
// and delivery configuration from one SQL snapshot. Its bytes are compared again
// by the write that admits the operation and each later delivery claim.
export const noticeInputsSql=`SELECT json_object(
 'id',t.id,'project_id',t.project_id,'contact_id',t.contact_id,'channel',t.channel,
 'brand_name',t.brand_name,'brand_id',t.brand_id,'subject',t.subject,'priority',t.priority,
 'status_category',t.status_category,'requester_name',t.requester_name,
 'contacts',json((SELECT json_group_array(json_object('id',id,'project_id',project_id,
  'email',email,'metadata_json',metadata_json,'is_verified',is_verified,'external_id',external_id,
  'notice_grant_proven',notice_grant_proven,'notice_eligible',notice_eligible,'do_not_write',do_not_write))
  FROM (${notificationContactsSql} WHERE c.id=t.id AND c.project_id=t.project_id ORDER BY ct.id=c.contact_id DESC,ct.id))),
 'fields',json((SELECT json_group_array(json_object('id',id,'value_json',value_json)) FROM
  (SELECT f.id,v.value_json FROM ticket_fields f JOIN ticket_field_values v ON v.field_id=f.id AND v.project_id=f.project_id
   WHERE f.project_id=t.project_id AND v.conversation_id=t.id AND f.read_roles_json='[]' ORDER BY f.id))),
 'assignee',json((SELECT json_object('name',u.name,'email',u.email) FROM users u JOIN memberships m ON m.user_id=u.id
  WHERE u.id=t.assigned_to AND m.project_id=t.project_id)),
 'settings',json((SELECT json_object('from_name',${senderNameSql},'from_address',e.from_address,'inbound_address',e.inbound_address,
  'is_enabled',e.is_enabled) ${workspaceMailSql} WHERE e.project_id=t.project_id))
 ) facts FROM (${notificationTicketSql}) t`
