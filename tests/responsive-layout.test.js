const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
test('responsive styles protect translated layouts from narrow-screen overflow', () => {
  const styles = ['app/globals.css','app/about/about.css','app/whitepaper/whitepaper.css','app/components/studio.css'].map(p => fs.readFileSync(p,'utf8')).join('\n');
  assert.match(styles, /overflow-wrap:\s*anywhere/);
  assert.match(styles, /@media\s*\(max-width:\s*900px\)/);
  assert.match(styles, /@media\s*\(max-width:\s*600px\)/);
  assert.match(styles, /@media\s*\(max-width:\s*360px\)/);
  assert.match(styles, /repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(styles, /max-height:\s*500px/);
});
test('document starts with the correct default reading direction', () => {
  assert.match(fs.readFileSync('app/layout.js','utf8'), /<html lang="vi" dir="ltr">/);
});
