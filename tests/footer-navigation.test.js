const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
test('shared footer retains primary destinations', () => {
  const footer = fs.readFileSync('app/components/site-footer.js','utf8');
  for (const href of ['/','/about/','/whitepaper/','/funding/','/studio/','/admin/review/','/account/']) assert.ok(footer.includes(`href="${href}"`), href);
  const layout = fs.readFileSync('app/layout.js','utf8');
  assert.match(layout, /\{children\}<SiteFooter \/>/);
});
test('top toolbars contain only the language selector', () => {
  for (const file of ['app/catalog.js','app/components/studio-header.js','app/about/page.js','app/whitepaper/page.js']) {
    const text = fs.readFileSync(file,'utf8');
    const header = text.match(/<header className="toolbar language-toolbar">([\s\S]*?)<\/header>/);
    assert.ok(header, file);
    assert.equal(header[1],'<LanguageSelector />',file);
  }
});
