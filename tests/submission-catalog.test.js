const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { extractGames } = require('../scripts/catalog-maintenance');
const { addSubmissionToCatalog } = require('../lib/submission-catalog');
const submission = {id:'1fc7e244-83b1-4008-a81f-88ef9f62abb1',titolo:'Test </script><script>alert(1)</script>',url:'https://example.com/game',img:'https://example.com/img.png',desc:'Test "description"',categoria:'arcade'};
test('creates a valid catalog entry without allowing a script termination', () => {
  const html = fs.readFileSync('index.html','utf8');
  const result = addSubmissionToCatalog(html, submission);
  const games = extractGames(result), old = extractGames(html);
  assert.equal(games.length, old.length + 1);
  assert.equal(games.at(-1).titolo, submission.titolo);
  assert.equal(games.at(-1).id, 'studio-' + submission.id);
  assert.ok(!result.includes(submission.titolo));
  assert.ok(result.includes('\\u003c/script>'));
});
test('rejects duplicates, invalid data and unsafe URLs', () => {
  const html = fs.readFileSync('index.html','utf8');
  assert.throws(() => addSubmissionToCatalog(addSubmissionToCatalog(html, submission), submission), /already exists/);
  for (const patch of [{url:'javascript:alert(1)'},{img:'https://user:pass@example.com/a'},{categoria:'unknown'},{titolo:'  '},{id:'bad'}]) {
    assert.throws(() => addSubmissionToCatalog(html, {...submission,...patch}));
  }
});
