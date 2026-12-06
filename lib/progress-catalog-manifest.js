'use strict';
const {validateProgressGameUrl} = require('./progress-game-key');

// Public catalog only; no account, submission or progress data. Build metadata
// is a self-report, NOT independent evidence of a production deployment.
function createProgressCatalogManifest(games, deployment) {
  if (!deployment || !/^dpl_[A-Za-z0-9]+$/.test(deployment.id || '') ||
      !/^[0-9a-f]{40}$/.test(deployment.sha || '') ||
      deployment.branch !== 'main' || deployment.environment !== 'production') throw new Error('Build provenance unavailable');
  if (!Array.isArray(games) || games.length < 1 || games.length > 10000) throw new Error('Invalid catalog');
  const urls = new Set();
  for (const game of games) urls.add(validateProgressGameUrl(game?.url));
  return {
    deployment: {id:deployment.id, sha:deployment.sha, branch:'main', environment:'production'},
    games: [...urls].sort().map(url=>({url})),
  };
}
module.exports = {createProgressCatalogManifest};
