const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('admin PR cards display studio fields for every PR state', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  const section = text.split('<h2>Danh sách PR đã tạo</h2>')[1]?.split('</section></>')[0];
  assert.ok(section);
  assert.match(section, /<PaginatedList items=\{items\.filter\(i=>i\.pr_url\)\}/);
  for (const field of ['i.titolo','i.studio_name','i.desc','i.categoria','i.url','i.img','i.pr_url','i.rejection_reason']) assert.ok(section.includes(field), field);
  assert.ok(section.indexOf('{i.desc}') < section.indexOf("i.status==='pr_open'"));
});

test('studio submission cards show the same game details for all states', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  const section = text.split('<h2>Hồ sơ của bạn</h2>')[1]?.split('</section></>')[0];
  assert.ok(section);
  for (const field of ['i.titolo','i.studio_name','i.desc','i.categoria','i.url','i.img','i.pr_url','i.rejection_reason']) assert.ok(section.includes(field), field);
  assert.match(section, /<PaginatedList items=\{items\}/);
});
