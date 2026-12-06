const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { extractGames } = require('../scripts/catalog-maintenance');
const translations = require('../data/descriptions-vi.json');

test('Vietnamese descriptions match the current source and cover the catalog', () => {
  const games = extractGames(fs.readFileSync('index.html', 'utf8'));
  assert.ok(games.length > 0);
  for (const game of games) {
    assert.equal(translations[game.url]?.source, game.desc, game.titolo);
    assert.ok(translations[game.url]?.vi, game.titolo);
  }
});
