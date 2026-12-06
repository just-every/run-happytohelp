-- The specialist job gets its own wake keys beside draft preparation: a
-- connected application's support.drafts.write consent for the specialist
-- target, or the installer job support-specialist. Same sponsor and workspace
-- binding; exact scope sets.
DROP VIEW h2h_draft_work_grants;
CREATE VIEW h2h_draft_work_grants AS
 SELECT g.project_id,g.id AS grant_id FROM edition_grants g
 WHERE g.revoked_at IS NULL AND g.token_hash IS NOT NULL AND g.expires_at>unixepoch()*1000 AND (
  (json(g.scopes)=json_array('support.drafts.prepare') AND json(g.targets)=json_array('projects/'||g.project_id||'/draft-jobs/next'))
  OR (json(g.scopes)=json_array('support.drafts.write') AND json(g.targets)=json_array('projects/'||g.project_id||'/specialist-drafts/next')))
 UNION ALL
 SELECT g.project_id,g.id FROM agent_door_installer_grants g
 JOIN h2h_business_project link ON link.singleton=1 AND link.owner_user_id=g.sponsor AND link.project_id=g.project_id
 WHERE g.revoked_at IS NULL AND g.expires_at>unixepoch()*1000 AND (
  (g.job='support-drafts' AND json(g.scopes)=json_array('happytohelp.drafts.prepare'))
  OR (g.job='support-specialist' AND json_array_length(g.scopes)=2
   AND NOT EXISTS(SELECT 1 FROM json_each(g.scopes) held
    WHERE held.value NOT IN ('happytohelp.drafts.context','happytohelp.drafts.write'))));
