const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
test('shared footer retains primary destinations and logo', () => {
  const footer = fs.readFileSync('app/components/site-footer.js','utf8');
  for (const href of ['/','/about/','/whitepaper/','/funding/','/studio/','/admin/review/','/account/']) assert.ok(footer.includes(`href="${href}"`), href);
  assert.ok(footer.includes('<SiteBrand />'));
  assert.match(fs.readFileSync('app/layout.js','utf8'), /\{children\}<SiteFooter \/>/);
});
test('shared header displays the same logo and language control without top navigation', () => {
  const header = fs.readFileSync('app/components/site-header.js','utf8');
  assert.match(header, /<SiteBrand \/><LanguageSelector \/>/);
  assert.ok(!header.includes('<nav'));
  for (const file of ['app/catalog.js','app/components/studio-header.js','app/about/page.js','app/whitepaper/page.js']) assert.ok(fs.readFileSync(file,'utf8').includes('<SiteHeader />'), file);
  const css = fs.readFileSync('app/globals.css','utf8');
  assert.match(css, /\.studio-page \.language\{display:inline-flex/);
});
