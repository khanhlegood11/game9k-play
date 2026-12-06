const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/translations.json');

test('portal heading is translated in all supported languages in both catalog implementations', () => {
  const titles = {
    vi: 'Cổng thông tin Game9K', en: 'Game9K Portal', zh: 'Game9K 门户',
    es: 'Portal Game9K', hi: 'Game9K पोर्टल', ar: 'بوابة Game9K',
    fr: 'Portail Game9K', pt: 'Portal Game9K', ru: 'Портал Game9K',
    ja: 'Game9K ポータル', ko: 'Game9K 포털', it: 'Portale Game9K',
  };
  assert.deepEqual(Object.keys(translations).sort(), Object.keys(titles).sort());
  const legacy = fs.readFileSync('languages.js', 'utf8');
  for (const [lang, title] of Object.entries(titles)) {
    assert.equal(translations[lang][0], title);
    assert.ok(legacy.includes(`${lang}: ['${title}'`), lang);
  }
});
