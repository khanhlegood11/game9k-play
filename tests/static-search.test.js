const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('static homepage search stays on the site and filters games', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(html, /type="search" id="campoRicerca"/);
  assert.match(html, /oninput="window\.filtraGiochi\(\)"/);
  assert.match(html, /onclick="document\.getElementById\('campoRicerca'\)\.focus\(\)"/);
  assert.doesNotMatch(html, /playcombo\.it\/\?s=/i);
  assert.doesNotMatch(html, /class="btn-articoli-spc"/);
});
