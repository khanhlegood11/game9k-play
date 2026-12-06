const { test } = require('node:test');
const assert = require('node:assert/strict');
const { adminNoticeTone, fundingNoticeTone, authNoticeTone, studioNoticeTone } = require('../lib/notice-tone');

test('review and funding notices reflect results without suggesting an open PR is complete', () => {
  for (const key of [0, 1, 3, 4, 6]) assert.equal(adminNoticeTone(key), 'error');
  for (const key of [2, 5, 7, 8, 9]) assert.equal(adminNoticeTone(key), 'success');
  assert.equal(adminNoticeTone(10), 'info');
  for (const key of [26, 27, 28, 30]) assert.equal(fundingNoticeTone(key), 'error');
  for (const key of [29, 31]) assert.equal(fundingNoticeTone(key), 'success');
  assert.equal(fundingNoticeTone(999), 'info');
});
test('authentication and studio notices distinguish errors, confirmation and success', () => {
  assert.equal(authNoticeTone({ key: 15 }), 'info');
  assert.equal(authNoticeTone({ key: 16 }), 'success');
  assert.equal(authNoticeTone({ detail: 'failed' }), 'error');
  assert.equal(studioNoticeTone({ error: 'failed' }), 'error');
  assert.equal(studioNoticeTone({ loadError: 'failed' }), 'error');
  assert.equal(studioNoticeTone({ success: true }), 'success');
});
