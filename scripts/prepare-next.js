const fs = require('node:fs');
const { extractGames } = require('./catalog-maintenance');
const games = extractGames(fs.readFileSync('index.html', 'utf8'));
if (!games.length) throw new Error('No games found in index.html');
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/games.json', JSON.stringify(games));
// Freeze build provenance with the catalog rather than using mutable runtime env.
const id = process.env.VERCEL_DEPLOYMENT_ID || '';
const sha = process.env.VERCEL_GIT_COMMIT_SHA || '';
const branch = process.env.VERCEL_GIT_COMMIT_REF || '';
const environment = process.env.VERCEL_ENV || '';
fs.writeFileSync('data/deployment-info.json', JSON.stringify({id, sha, branch, environment}));
