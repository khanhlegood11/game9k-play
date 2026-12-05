const { test } = require('node:test');
const assert = require('node:assert/strict');
const categories = require('../data/categories.json');
const translations = require('../data/translations.json');

test('category routes have unique slugs and translated labels in every language', () => {
  assert.equal(new Set(categories.map(x => x.slug)).size, categories.length);
  assert.equal(categories.find(x => x.slug === 'puzzle').index, 1);
  for (const group of categories) {
    assert.match(group.slug, /^[a-z0-9-]+$/);
    assert.ok(group.keys.length);
    for (const language of Object.values(translations)) assert.ok(language[13][group.index]);
  }
});
