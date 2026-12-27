import {FALLBACK_WORKSPACE_NAME} from '../identity/workspace-defaults'
import {literal} from '../knowledge/door'

/** Only first claim records the name it derived. Keep that evidence and the saved sender
 * intact so later renames follow the brand or workspace without guessing from an address.
 * An imported or explicitly named workspace has no such fallback marker. */
export const workspaceMailSql=`FROM projects w LEFT JOIN project_settings s ON s.project_id=w.id
 LEFT JOIN email_settings e ON e.project_id=w.id`
export const companySql="coalesce(nullif(trim(json_extract(s.settings_json,'$.brand_name')),''),trim(w.name))"
export const senderNameSql=`CASE WHEN e.from_name=${literal(FALLBACK_WORKSPACE_NAME)}
 AND json_extract(s.settings_json,'$.derived.name')=e.from_name THEN ${companySql} ELSE e.from_name END`

/** The display part of From. The name in the body is escaped separately as HTML. */
export const displayName=(name:string)=>name.replace(/[\r\n"<>]/g,'')
