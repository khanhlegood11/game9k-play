const { test } = require('node:test');
const assert = require('node:assert/strict');
const { extractGames, feedItems, normalize, cleanUrl, statusClass } = require('../scripts/catalog-maintenance');
test('extracts JSON array without being confused by brackets in strings', () => {
  assert.deepEqual(extractGames('var listaGiochi = [{"titolo":"a ] b", "url":"https://example.com"}];'), [{titolo:'a ] b', url:'https://example.com'}]);
  assert.deepEqual(extractGames('no games here'), []);
  assert.throws(() => extractGames('var listaGiochi = [{'));
});
test('reads both provider formats and normalizes fields', () => {
  assert.equal(feedItems({data:[1]}).length, 1);
  assert.equal(feedItems({games:[1]}).length, 1);
  assert.throws(() => feedItems({}));
  assert.deepEqual(normalize({title:' A ',embed_url:'https://example.com/game',thumb:{url:'https://example.com/a.png'}, category:' Puzzle '}, 'GamePix'), {titolo:'A',url:'https://example.com/game',img:'https://example.com/a.png',desc:'',categoria:'Puzzle',source:'GamePix'});
});
test('rejects unsafe URL schemes and treats failures conservatively', () => {
  assert.equal(cleanUrl('javascript:alert(1)'), '');
  assert.equal(cleanUrl('https://user:pass@example.com'), '');
  assert.equal(statusClass(404), 'possibly_broken');
  assert.equal(statusClass(410), 'possibly_broken');
  assert.equal(statusClass(403), 'inconclusive');
  assert.equal(statusClass(500), 'inconclusive');
  assert.equal(statusClass(200), 'ok');
});
