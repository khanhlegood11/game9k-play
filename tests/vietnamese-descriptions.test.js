const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { extractGames } = require('../scripts/catalog-maintenance');
const translations = require('../data/descriptions-vi.json');

test('Vietnamese completed category descriptions match the current source and cover each category', () => {
  const games = extractGames(fs.readFileSync('index.html', 'utf8')).filter(g => ['puzzle', 'jigsaw-puzzles', '2048', 'arcade', 'memory', 'match-3', 'trivia', 'adventure', 'solitaire', 'card'].includes(g.categoria.toLowerCase()));
  assert.ok(games.length > 0);
  for (const game of games) {
    assert.equal(translations[game.url]?.source, game.desc, game.titolo);
    assert.ok(translations[game.url]?.vi, game.titolo);
  }
});
