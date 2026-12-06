const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('about overview has a translated native contents disclosure with working targets', () => {
  const source = fs.readFileSync('app/about/about-content.js', 'utf8');
  assert.match(source, /<details ref=\{contentsRef\} className="about-contents" id="about-contents">/);
  assert.match(source, /aria-label=\{whitepaperTranslations\[lang\]\[9\]\}/);
  for (const id of ['co-hoi','giai-phap','mo-hinh','tri-ly','ket-noi','lo-trinh','dong-hanh','de-an']) {
    assert.ok(source.includes(`['${id}',`), id);
    assert.ok(source.includes(`id="${id}"`), id);
  }
  const translations = require('../data/whitepaper-intro-translations.json');
  for (const [lang, values] of Object.entries(translations)) assert.ok(values[9].trim(), lang);
});

test('each overview section links back to the translated contents map', () => {
  const source = fs.readFileSync('app/about/about-content.js', 'utf8');
  assert.match(source, /id="about-contents"/);
  assert.match(source, /href="#about-contents"/);
  assert.equal((source.match(/<BackToContents label=\{backToContentsTranslations\[lang\]\} contentsRef=\{contentsRef\} \/>/g) || []).length, 8);
});
