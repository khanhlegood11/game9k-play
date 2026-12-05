const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pageSizeForGrid } = require('../lib/catalog-pagination');
test('page size always fits four rows of the measured grid', () => {
  assert.equal(pageSizeForGrid('100px 100px 100px'), 12);
  assert.equal(pageSizeForGrid('128px 128px 128px 128px 128px'), 20);
  assert.equal(pageSizeForGrid('99.5px'), 4);
  assert.equal(pageSizeForGrid('none'), 4);
});
