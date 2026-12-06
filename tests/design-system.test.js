const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('shared visual tokens and keyboard states are available across pages', () => {
  const css = fs.readFileSync('app/globals.css', 'utf8');
  for (const token of ['--surface-page', '--surface-raised', '--ink', '--ink-muted', '--accent', '--focus']) {
    assert.ok(css.includes(`${token}:`), `Missing ${token}`);
  }
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--focus\)/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\.catalog-page \.game-card:focus-visible img\s*\{\s*transition:\s*none/);
});

test('document and form styles use shared design tokens', () => {
  for (const path of ['app/about/about.css', 'app/whitepaper/whitepaper.css', 'app/components/studio.css']) {
    const css = fs.readFileSync(path, 'utf8');
    assert.match(css, /var\(--surface-raised\)/, path);
    assert.match(css, /var\(--accent\)/, path);
  }
});

test('empty catalog state is translated for every supported language', () => {
  const messages = require('../data/catalog-empty-translations.json');
  const languages = Object.keys(require('../data/translations.json'));
  assert.deepEqual(Object.keys(messages).sort(), languages.sort());
  for (const lang of languages) assert.ok(messages[lang].trim(), lang);
});
