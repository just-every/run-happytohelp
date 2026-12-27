import assert from 'node:assert/strict';
import {parse} from '../edition-authoring/vendor/yaml/index.mjs';

// Seed-owned proof names; commands remain in the two workflow matrices.
export const pushNames = [
  "identity-and-agent-access",
  "desk-and-erasure",
  "assistant-and-knowledge",
  "connections-and-computers",
  "import-and-reports",
  "support-workflow-browser",
  "support-and-recovery",
  "identity-and-repair-browser",
  "public-and-import-browser"
];
export const pushProof = ['plan', 'build', 'fresh-clone', 'full-push-proof', 'verify', ...pushNames.map(name => `Verify / ${name}`)];

export function readVerificationPlan(installerWorkflow) {
  const jobs = parse(installerWorkflow).jobs.journeys.strategy.matrix.include;
  const upgrades = jobs.filter(job => job.name.startsWith('release-upgrades'));
  assert.ok(upgrades.length > 0, 'Installer journeys must include release upgrades');
  const selectors = new Set(upgrades.map(job => job['release-upgrade-shard']));
  for (let index = 1; index <= upgrades.length; index++) {
    assert.ok(selectors.has(`${index}/${upgrades.length}`), 'Release upgrade shards must partition the complete list');
  }
  return {push: pushNames.map(name => ({name})), slow: jobs.map(({name}) => ({name}))};
}

export function checkPushInventory(workflow, scripts) {
  const shards = parse(workflow).jobs.checks.strategy.matrix.include;
  assert.deepEqual(shards.map(({name}) => name).sort(), [...pushNames].sort(), 'Verify shard names must match the required checks');

  const journeyPaths = commands => commands.split(/\s+/).filter(arg => /^tests\/journeys\/[\w-]+\.mjs$/.test(arg));
  const browserJourneys = journeyPaths(scripts['test:browsers']);
  const expected = [...journeyPaths(scripts['test:routes']), ...browserJourneys];
  const actual = [];
  for (const {name, browser, commands} of shards) {
    const journeys = journeyPaths(commands);
    assert.ok(journeys.length, `Verify shard ${name} must run at least one journey`);
    assert.ok(browser === true || journeys.every(file => !browserJourneys.includes(file)), `Verify shard ${name} needs Chromium`);
    actual.push(...journeys);
  }
  assert.deepEqual(actual.sort(), expected.sort(), 'Verify must run each route and browser journey exactly once');
  return actual;
}
