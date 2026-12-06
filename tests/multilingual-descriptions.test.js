const { test } = require('node:test');
const assert = require('node:assert/strict');
const games = require('../data/games.json');
const translations = require('../data/descriptions-multilingual.json');
const notices = require('../data/description-fallback-notices.json');
const fs = require('node:fs');
const viDescriptions = require('../data/descriptions-vi.json');
const { translatedGameDescription } = require('../lib/game-description');
test('all 2048 games have source-validated copy in 12 supported languages', () => {
  const langs = ['en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'];
  const categoryGames = games.filter(g => g.categoria === '2048');
  assert.equal(categoryGames.length, 48);
  for (const game of categoryGames) {
    assert.ok(translations[game.url], game.titolo);
    assert.equal(viDescriptions[game.url]?.source, game.desc, game.titolo);
    assert.ok(viDescriptions[game.url]?.vi, game.titolo);
  }
  for (const [url, item] of Object.entries(translations)) {
    const game = games.find(g => g.url === url);
    assert.ok(game, url);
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

test('games with incomplete provider descriptions do not invent details', () => {
  for (const title of ['2048 Prism','NumNum']) {
    const game = games.find(g => g.titolo === title);
    assert.equal(game.desc, 'del gioco completa');
    assert.match(translations[game.url].en, /has not supplied a detailed description/);
  }
});
