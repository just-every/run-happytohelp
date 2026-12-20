-- Keep 264's constrained column readable by the previous Worker. Only larger
-- rollouts need an extension. No enrollment, decision or assignment is replayed.
ALTER TABLE procedure_releases ADD COLUMN extended_limit INTEGER CHECK(extended_limit > 100);
ALTER TABLE procedure_releases ADD COLUMN on_reopen TEXT NOT NULL DEFAULT 'continue' CHECK(on_reopen IN ('continue','stop'));
ALTER TABLE procedure_releases ADD COLUMN reopen_handler TEXT NOT NULL DEFAULT 'keep' CHECK(reopen_handler IN ('keep','owner','team'));
DROP TRIGGER procedure_reopening_stop;

-- Explicit Stop and an elected regression stop have the same boundary.
CREATE TRIGGER procedure_stop_work AFTER UPDATE OF state ON procedure_releases
WHEN OLD.state='active' AND NEW.state='stopped' BEGIN
 UPDATE ai_generations SET state='cancelled',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ',NEW.stopped_at/1000.0,'unixepoch')
 WHERE project_id=NEW.project_id AND state IN ('queued','running') AND conversation_id IN
 (SELECT conversation_id FROM procedure_cohort WHERE release_id=NEW.id AND project_id=NEW.project_id);
END;

-- A running answer prepared before enrollment lacks the newly elected policy.
CREATE TRIGGER procedure_enrollment_policy AFTER INSERT ON procedure_cohort
WHEN EXISTS(SELECT 1 FROM procedure_releases WHERE id=NEW.release_id AND project_id=NEW.project_id AND state='active') BEGIN
 UPDATE ai_generations SET state='cancelled',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ',NEW.created_at/1000.0,'unixepoch')
 WHERE project_id=NEW.project_id AND conversation_id=NEW.conversation_id AND state='running';
END;

-- Attribute only the last committed procedure answer in this cycle. Keep the
-- cycle itself as history, even when the rollout continues or was stopped.
CREATE TRIGGER procedure_reopening AFTER UPDATE OF reopened_at ON conversation_resolutions
WHEN OLD.reopened_at IS NULL AND NEW.reopened_at IS NOT NULL BEGIN
 UPDATE procedure_releases SET regression_resolution_id=NEW.id
 WHERE project_id=NEW.project_id AND state='active' AND id=(
  SELECT pg.release_id FROM procedure_generation pg
  JOIN ai_generations g ON g.id=pg.generation_id
  JOIN messages m ON m.project_id=g.project_id AND m.conversation_id=g.conversation_id
   AND m.local_id='generation:'||g.id AND m.actor_role='ai'
  WHERE g.project_id=NEW.project_id AND g.conversation_id=NEW.conversation_id
   AND m.revision>NEW.cycle_start_revision AND m.revision<=NEW.resolved_revision
  ORDER BY m.revision DESC LIMIT 1
 );
 UPDATE conversations SET assigned_to=(SELECT user_id FROM memberships WHERE project_id=NEW.project_id AND role='owner' ORDER BY user_id LIMIT 1),updated_at=NEW.reopened_at
 WHERE project_id=NEW.project_id AND id=NEW.conversation_id AND assigned_to IS NULL
 AND EXISTS(SELECT 1 FROM procedure_releases WHERE project_id=NEW.project_id AND state='active' AND regression_resolution_id=NEW.id AND reopen_handler='owner');
 UPDATE conversation_ai SET ai_id=NULL WHERE conversation_id=NEW.conversation_id
 AND EXISTS(SELECT 1 FROM procedure_releases WHERE project_id=NEW.project_id AND state='active' AND regression_resolution_id=NEW.id AND reopen_handler IN ('owner','team'));
 UPDATE procedure_releases SET state='stopped',stopped_at=NEW.reopened_at
 WHERE project_id=NEW.project_id AND state='active' AND regression_resolution_id=NEW.id AND on_reopen='stop';
END;
