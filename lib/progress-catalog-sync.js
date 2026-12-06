'use strict';
// Draft orchestration only. No network, credentials, scheduler or production
// adapters are provided here. Every adapter below is security-critical and must
// be implemented and independently reviewed before this can be used for real.
const { buildProgressCatalog } = require('./progress-game-key');
const SHA = /^[0-9a-f]{40}$/;
const DEPLOYMENT_ID = /^dpl_[A-Za-z0-9]+$/;
const PROJECT_ID = /^prj_[A-Za-z0-9]+$/;

function validDeployment(d, expected) {
  return !!d && DEPLOYMENT_ID.test(d.id || '') && PROJECT_ID.test(d.projectId || '') &&
    d.projectId === expected.projectId && d.alias === expected.alias &&
    d.state === 'READY' && d.environment === 'production' && d.branch === 'main' && SHA.test(d.sha || '');
}
function sameDeployment(a, b) {
  return ['id','projectId','alias','state','environment','branch','sha'].every(k => a[k] === b[k]);
}
function validExpected(expected) {
  return expected && PROJECT_ID.test(expected.projectId || '') &&
    typeof expected.alias === 'string' && expected.alias.length <= 253 &&
    expected.alias.split('.').every(label => label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label));
}
function validateGames(games) {
  if (!Array.isArray(games) || games.length < 1 || games.length > 10000) throw new Error('Invalid catalog');
}

/**
 * Caller guarantees:
 * - expected is server-controlled, never user input.
 * - resolveDeployment independently authenticates provider API responses and
 *   resolves the *current* canonical alias, not a preview or historical deploy.
 * - fetchManifest fetches only the fixed canonical HTTPS origin, with no
 *   redirects/caching, and returns a bounded complete body. It returns
 *   {deployment: {id, sha, branch, environment}, games: [{url}, ...]}.
 * - fetchSourceCatalog extracts games using the catalog build's parser from the
 *   fixed public repository at the exact immutable commit SHA. Verify its origin,
 *   completeness, size, redirects and content; never follow catalog URLs.
 * - applySnapshot invokes only the service-role draft RPC with the passed keys,
 *   SHA and startedAt and returns its boolean result. It must not be browser
 *   accessible or accept unrelated arguments.
 * These assumptions are NOT enforced by this dependency-injected prototype.
 */
async function syncProgressCatalog({expected, resolveDeployment, fetchManifest, fetchSourceCatalog, applySnapshot, now = () => new Date(), cryptoApi = globalThis.crypto}) {
  if (!validExpected(expected) || [resolveDeployment, fetchManifest, fetchSourceCatalog, applySnapshot, now].some(fn => typeof fn !== 'function')) throw new Error('Invalid sync configuration');
  const started = now();
  if (!(started instanceof Date) || !Number.isFinite(started.getTime())) throw new Error('Invalid observation time');
  const startedAt = started.toISOString(); // before any network observations
  const before = await resolveDeployment();
  if (!validDeployment(before, expected)) throw new Error('Production deployment unavailable');
  const manifest = await fetchManifest();
  if (!manifest || !manifest.deployment || manifest.deployment.id !== before.id || manifest.deployment.sha !== before.sha || manifest.deployment.branch !== 'main' || manifest.deployment.environment !== 'production') throw new Error('Manifest provenance mismatch');
  validateGames(manifest.games);
  const source = await fetchSourceCatalog(before.sha);
  validateGames(source);
  const [published, expectedKeys] = await Promise.all([buildProgressCatalog(manifest.games, cryptoApi), buildProgressCatalog(source, cryptoApi)]);
  const keys = published.map(row => row.game_id);
  if (keys.length !== expectedKeys.length || keys.some((key, index) => key !== expectedKeys[index].game_id)) throw new Error('Catalog mismatch');
  const after = await resolveDeployment();
  if (!validDeployment(after, expected) || !sameDeployment(before, after)) throw new Error('Production deployment changed');
  const applied = await applySnapshot({keys, sha: before.sha, startedAt});
  if (typeof applied !== 'boolean') throw new Error('Invalid sync result');
  return {applied, sha:before.sha, startedAt, count:keys.length};
}
module.exports = {syncProgressCatalog};
