import assert from 'node:assert/strict';

// Review plans live in R2. Each committed apply transaction records its own
// source-entry range in the D1 journal, even when it only applies part of a plan.
export async function measureImportBatches(db, files, run) {
  const {results: plans} = await db.prepare(
    'SELECT total, plan_key FROM move_in_batches WHERE run_id = ? ORDER BY ordinal'
  ).bind(run.id).all();
  let maxChildEntries = 0;
  let maxPlanBytes = 0;
  for (const plan of plans) {
    const object = await files.get(plan.plan_key);
    assert.ok(object, 'each approved plan has a stored body');
    assert.ok(plan.total <= 100, 'a stored review child contains at most 100 entries');
    assert.ok(object.size <= 4 * 1024 * 1024, 'a serialized review child fits the plan budget');
    assert.ok(object.size <= 1024 * 1024, 'small fixture records fit in sub-megabyte plans');
    maxChildEntries = Math.max(maxChildEntries, plan.total);
    maxPlanBytes = Math.max(maxPlanBytes, object.size);
  }
  const applied = await db.prepare(`
    SELECT MIN(end_position-position) AS smallest, MAX(end_position-position) AS largest,
           SUM(end_position-position) AS entries
    FROM ik_batches JOIN move_in_batches ON ik_batches.job_id = move_in_batches.kit_job_id
    WHERE run_id = ? AND action = 'apply'
  `).bind(run.id).first();
  assert.equal(applied.entries, run.cursor, 'the transaction journal covers every applied entry');
  assert.ok(applied.smallest > 0 && applied.largest <= 20, 'each apply transaction commits 1 to 20 entries');
  return {childJobs: plans.length, maxChildEntries, maxApplyEntries: applied.largest, maxPlanBytes};
}
