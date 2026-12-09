const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createHash, webcrypto} = require('node:crypto');
const games = require('../data/games.json');
const {progressGameKey, buildProgressCatalog} = require('../lib/progress-game-key');

test('all catalog URLs have consistent unique SHA-256 keys even without IDs', async () => {
 const keys = new Map();
 assert.ok(games.some(g => !g.id), 'test the real missing-ID case');
 for(const game of games) {
  const key = await progressGameKey(game.url, webcrypto);
  assert.equal(key, createHash('sha256').update(game.url, 'utf8').digest('hex'));
  assert.match(key,/^[a-f0-9]{64}$/);
  if(keys.has(key)) assert.equal(keys.get(key),game.url);
  keys.set(key,game.url);
 }
 assert.equal(keys.size, new Set(games.map(g=>g.url)).size);
});
test('URL identity is exact, and insecure or malformed input fails closed', async () => {
 assert.notEqual(await progressGameKey('https://example.invalid/game?a=1',webcrypto),await progressGameKey('https://example.invalid/game?a=2',webcrypto));
 for(const value of ['', 'http://example.invalid', 'https://user:pass@example.invalid/', ' https://example.invalid', 'not a url', 'https:/example.invalid', 'HTTPS://example.invalid', 'https://example.invalid/a b', 'https://example.invalid/a\tb', 'https://example.invalid/a\nb', 'https://example.invalid/a\u0000b', 'https://example.invalid/a\\b']) await assert.rejects(progressGameKey(value,webcrypto));
 await assert.rejects(progressGameKey('https://example.invalid',{}));
});

test('registry payload deduplicates games, contains no URLs and rejects invalid catalogs', async () => {
 const registry = await buildProgressCatalog(games, webcrypto);
 assert.equal(registry.length, new Set(games.map(g=>g.url)).size);
 assert.deepEqual(registry, [...registry].sort((a,b)=>a.game_id.localeCompare(b.game_id)));
 assert.ok(registry.every(row => Object.keys(row).join() === 'game_id'));
 await assert.rejects(buildProgressCatalog([{url:'http://invalid.example/'}],webcrypto));
 await assert.rejects(buildProgressCatalog(null,webcrypto));
});

test('hashing rejects malformed digest outputs rather than generating catalog identifiers',async()=>{
 for(const digest of [null,undefined,new ArrayBuffer(0),new ArrayBuffer(31),new ArrayBuffer(33),new Uint8Array(32),'x'.repeat(32),{byteLength:32}]){
  const fake={subtle:{digest:async()=>digest}};await assert.rejects(progressGameKey('https://example.invalid/game',fake),/Secure hashing unavailable/);await assert.rejects(buildProgressCatalog([{url:'https://example.invalid/game'}],fake),/Secure hashing unavailable/);
 }
});
