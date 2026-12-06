const { test } = require('node:test');
const assert = require('node:assert/strict');
const games = require('../data/games.json');
const translations = require('../data/descriptions-multilingual.json');
const notices = require('../data/description-fallback-notices.json');
const fs = require('node:fs');
const viDescriptions = require('../data/descriptions-vi.json');
const { translatedGameDescription } = require('../lib/game-description');
test('first 2048 batch matches the source and covers 10 additional languages', () => {
  const langs = ['en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'];
  assert.ok(Object.keys(translations).length >= 3);
  for (const [url, item] of Object.entries(translations)) {
    const game = games.find(g => g.url === url);
    assert.ok(game, url);
    assert.equal(game.categoria, '2048');
    assert.equal(item.source, game.desc, url);
    for (const lang of langs) assert.ok(typeof item[lang] === 'string' && item[lang].trim(), `${url}: ${lang}`);
  }
});
test('fallback notices and source validation prevent misleading descriptions', () => {
  for (const lang of ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it']) assert.ok(notices[lang]);
  const source = fs.readFileSync('app/catalog.js','utf8');
  const game = games.find(g => translations[g.url]);
  assert.equal(translatedGameDescription(null, 'vi', viDescriptions, translations), null);
  assert.equal(translatedGameDescription(game, 'vi', viDescriptions, translations), viDescriptions[game.url].vi);
  assert.equal(translatedGameDescription(game, 'ja', viDescriptions, translations), translations[game.url].ja);
  assert.equal(translatedGameDescription({...game, desc: 'changed'}, 'ja', viDescriptions, translations), null);
  assert.equal(translatedGameDescription({...game, url: 'not-present'}, 'fr', viDescriptions, translations), null);
  assert.match(source, /fallbackNotices\[lang\]/);
});
