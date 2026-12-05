const fs = require('node:fs');
const { extractGames } = require('./catalog-maintenance');
const games = extractGames(fs.readFileSync('index.html', 'utf8'));
if (!games.length) throw new Error('No games found in index.html');
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/games.json', JSON.stringify(games));
