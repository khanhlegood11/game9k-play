const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const labels = require('../data/admin-access-translations.json');
const supported = require('../data/admin-translations.json');

test('admin access checking and failure states are localized', () => {
  assert.deepEqual(Object.keys(labels).sort(), Object.keys(supported).sort());
  for (const [lang, values] of Object.entries(labels)) assert.ok(values.length === 2 && values.every(x => x.trim()), lang);
});
test('admin page distinguishes checking, failure, denial and access', () => {
  const source = fs.readFileSync('app/components/studio-client.js','utf8');
  assert.match(source, /result\.error \? 'error' : admin \? 'allowed' : 'denied'/);
  const admin = source.split("mode === 'admin' && user &&")[1].split("mode === 'funding'")[0];
  assert.match(admin, /adminAccess === 'checking'/);
  assert.match(admin, /adminAccess === 'error'/);
  assert.match(admin, /adminAccessTranslations\[lang\]\[0\]/);
  assert.match(admin, /adminAccessTranslations\[lang\]\[1\]/);
  assert.match(admin, /\{at\[21\]\}/);
});
