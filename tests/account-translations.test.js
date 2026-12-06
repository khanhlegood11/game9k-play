const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/account-translations.json');
test('account copy covers each supported language', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 17 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('account page uses localized hero and auth panel without untranslated page notice', () => {
  const page = fs.readFileSync('app/account/page.js', 'utf8');
  assert.match(page, /<AccountHero \/>/);
  assert.match(page, /showNotice=\{false\}/);
  const client = fs.readFileSync('app/components/studio-client.js', 'utf8');
  for (let i = 2; i <= 12; i++) assert.ok(client.includes(`accountText[${i}]`), String(i));
});

test('email sign-in remains available behind a native disclosure', () => {
  const client = fs.readFileSync('app/components/studio-client.js', 'utf8');
  const auth = client.split('<section className={`studio-panel account-panel')[1].split('</section>')[0];
  assert.ok(auth.indexOf('className="auth-google"') < auth.indexOf('<details className="auth-email">'));
  assert.match(auth, /<summary>\{accountText\[7\]\}/);
  assert.match(auth, /onClick=\{\(\)=>auth\('login'\)\}/);
  assert.match(auth, /onClick=\{\(\)=>auth\('signup'\)\}/);
  assert.match(auth, /auth-message/);
});
