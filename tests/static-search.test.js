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

test('static category selector uses local filters, not external URLs', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const select = html.match(/<select id="select-categoria-spc"[\s\S]*?<\/select>/)[0];
  assert.match(select, /window\.filtraCategoria\(this\.value\)/);
  assert.doesNotMatch(select, /https?:\/\//);
  assert.match(select, /value="shooter"/);
  assert.match(select, /value=""/);
});

test('category groups include the same aliases as the Next.js homepage', () => {
  const vm = require('node:vm');
  const source = fs.readFileSync('motore-playcombo-v4.js', 'utf8');
  const context = { window: {}, console };
  vm.runInNewContext(source, context);
  assert.equal(context.categoriaCorrisponde('puzzle', 'jigsaw-puzzles'), true);
  assert.equal(context.categoriaCorrisponde('sports', 'soccer'), true);
  assert.equal(context.categoriaCorrisponde('card', 'solitaire'), true);
  assert.equal(context.categoriaCorrisponde('shooter', 'arcade'), false);
});
