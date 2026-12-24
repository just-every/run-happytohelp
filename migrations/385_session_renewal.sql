-- A session in use carries on: its end moves later and nothing else about it changes. That takes no authority away, so it
-- ends no paired device and does not count as a change of authority for a connection that is being made. Every other
-- change of a session does, as before, and so does an end that moves earlier.
DROP TRIGGER integration_epoch_sessions_update;
CREATE TRIGGER integration_epoch_sessions_update AFTER UPDATE ON sessions
WHEN NEW.expires_at<=OLD.expires_at OR NEW.token_hash IS NOT OLD.token_hash OR NEW.actor_id IS NOT OLD.actor_id OR NEW.project_id IS NOT OLD.project_id
 OR NEW.role IS NOT OLD.role OR NEW.contact_id IS NOT OLD.contact_id OR NEW.revoked_at IS NOT OLD.revoked_at
BEGIN UPDATE integration_authority_epoch SET revision=revision+1 WHERE id=1; END;
DROP TRIGGER mobile_parent_revoked;
CREATE TRIGGER mobile_parent_revoked AFTER UPDATE OF revoked_at,expires_at,role,project_id ON sessions
WHEN NEW.expires_at<=OLD.expires_at OR NEW.role IS NOT OLD.role OR NEW.project_id IS NOT OLD.project_id OR NEW.revoked_at IS NOT OLD.revoked_at
BEGIN
 UPDATE mobile_devices SET revoked_at=coalesce(revoked_at,CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)),push_enabled=0 WHERE parent_session_hash=OLD.token_hash;
 DELETE FROM mobile_frontiers WHERE device_id IN (SELECT id FROM mobile_devices WHERE parent_session_hash=OLD.token_hash);
 DELETE FROM mobile_links WHERE device_id IN (SELECT id FROM mobile_devices WHERE parent_session_hash=OLD.token_hash);
END;
