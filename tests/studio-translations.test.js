const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/studio-translations.json');
test('studio interface translations cover all 12 languages', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 32 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('studio uses localized hero, form, statuses and pagination', () => {
  const page = fs.readFileSync('app/studio/page.js','utf8');
  assert.match(page, /<StudioHero \/>/);
  const client = fs.readFileSync('app/components/studio-client.js','utf8');
  for (let i=2;i<=19;i++) if (i !== 18) assert.ok(client.includes(`st[${i}]`), `missing ${i}`);
  assert.match(client, /submitUncertain\[lang\]/);
  assert.match(client, /studioStatusTranslations\[lang\]/);
  assert.match(client, /studioText=\{st\}/);
});
