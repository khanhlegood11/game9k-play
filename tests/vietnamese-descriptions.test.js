const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { extractGames } = require('../scripts/catalog-maintenance');
const translations = require('../data/descriptions-vi.json');

test('Vietnamese Puzzle and 2048 descriptions match the current source and cover both categories', () => {
  const games = extractGames(fs.readFileSync('index.html', 'utf8')).filter(g => ['puzzle', 'jigsaw-puzzles', '2048'].includes(g.categoria.toLowerCase()));
  assert.ok(games.length > 0);
  for (const game of games) {
    assert.equal(translations[game.url]?.source, game.desc, game.titolo);
    assert.ok(translations[game.url]?.vi, game.titolo);
  }
});
