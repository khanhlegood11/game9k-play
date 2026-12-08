const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const labels = require('../data/list-loading-translations.json');
const supported = require('../data/studio-translations.json');

test('list loading state is localized', () => {
  assert.deepEqual(Object.keys(labels).sort(), Object.keys(supported).sort());
  for (const [lang, label] of Object.entries(labels)) assert.ok(label.trim(), lang);
});
test('loading is cleared only by the current generation and does not display an empty state', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  assert.match(text, /if \(generation === loadGeneration\.current\) setDataLoading\(false\)/);
  assert.match(text, /loadGeneration\.current \+= 1; setDataLoading\(true\)/);
  assert.doesNotMatch(text, /loadsInFlight/);
  assert.equal((text.match(/<ListLoading lang=\{lang\} \/>/g) || []).length, 6);
  assert.match(text, /!dataLoading \|\| items\.length > 0/);
  assert.match(text, /!dataLoading \|\| registrations\.length > 0/);
});
