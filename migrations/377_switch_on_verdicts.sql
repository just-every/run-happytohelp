-- How an answer the manager recorded compares with the one the customer really got.
-- A verdict belongs to the record it judged: written again, the answer has none.
ALTER TABLE switch_on_turns ADD COLUMN verdict TEXT CHECK(verdict IN ('well','different','wrong'));
ALTER TABLE switch_on_turns ADD COLUMN verdict_why TEXT NOT NULL DEFAULT '';
ALTER TABLE switch_on_turns ADD COLUMN verdict_of INTEGER;
-- 1 where the answer speaks of money in a way the real one does not, whatever the verdict says.
ALTER TABLE switch_on_turns ADD COLUMN money INTEGER NOT NULL DEFAULT 0 CHECK(money IN (0,1));
-- 1 once an answer was written again after the first one was recorded.
ALTER TABLE switch_on_turns ADD COLUMN rewritten INTEGER NOT NULL DEFAULT 0 CHECK(rewritten IN (0,1));
-- 1 where the writer is not a customer today, so the message is left out: would is then 'none' and action says how it is known.
ALTER TABLE switch_on_turns ADD COLUMN left_out INTEGER NOT NULL DEFAULT 0 CHECK(left_out IN (0,1));
