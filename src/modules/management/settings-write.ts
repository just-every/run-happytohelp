/** Whole-object saves retain the current notice control and AI reply mode
 * and the words above agent mail inside the write. Even a stale save cannot release a hold or rewind a cutoff. */
const PROTECTED_KEYS="'$.ai_reply_mode','$.ai_reply_mode_since','$.automatic_notices','$.workflow_notices','$.survey_notices','$.agent_mail'"

/** Upserts a computed settings object without protected controls; the stored row's keys stay as they are
 * (`json_patch` drops a NULL member, so an absent key stays absent). */
export function settingsUpsert(db:D1Database,projectId:string,settings:Record<string,unknown>,updatedAt=Date.now()){
 return db.prepare(`INSERT INTO project_settings(project_id,settings_json,updated_at) VALUES(?,json_remove(?,${PROTECTED_KEYS}),?)
  ON CONFLICT(project_id) DO UPDATE SET settings_json=json_patch(json_remove(excluded.settings_json,${PROTECTED_KEYS}),
  json_object('automatic_notices',json_extract(project_settings.settings_json,'$.automatic_notices'),
   'workflow_notices',json_extract(project_settings.settings_json,'$.workflow_notices'),
   'survey_notices',json_extract(project_settings.settings_json,'$.survey_notices'),
   'agent_mail',json_extract(project_settings.settings_json,'$.agent_mail'),
   'ai_reply_mode',json_extract(project_settings.settings_json,'$.ai_reply_mode'),'ai_reply_mode_since',json_extract(project_settings.settings_json,'$.ai_reply_mode_since'))),
  updated_at=excluded.updated_at`).bind(projectId,JSON.stringify(settings),updatedAt)
}

/** Sets the two mode keys on the stored row; batched after `settingsUpsert` by a real mode change only. */
export function replyModeWrite(db:D1Database,projectId:string,mode:string,since:number){
 return db.prepare("UPDATE project_settings SET settings_json=json_set(settings_json,'$.ai_reply_mode',?,'$.ai_reply_mode_since',?) WHERE project_id=?").bind(mode,since,projectId)
}
