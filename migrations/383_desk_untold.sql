-- The connection the Business is still to hear of: the desk's generation at the moment an owner or admin connected it.
-- Empty once the Business took that report or refused it for good, and for every desk connected before this migration.
-- A renewed key moves the generation on and leaves this alone, so a report that is asked again keeps its key.
ALTER TABLE outside_desks ADD COLUMN untold_generation INTEGER;
