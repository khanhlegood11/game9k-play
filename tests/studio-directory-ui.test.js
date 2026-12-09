const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const languages=Object.keys(require('../data/studio-translations.json')).sort();

test('studio profile, admin and directory copy cover every supported language', () => {
  const profile=require('../data/studio-profile-translations.json');
  const admin=require('../data/studio-admin-translations.json');
  const directory=require('../data/studio-directory-translations.json');
  assert.deepEqual(Object.keys(profile).sort(),languages);
  assert.deepEqual(Object.keys(admin).sort(),languages);
  assert.deepEqual(Object.keys(directory).sort(),languages);
  for(const values of Object.values(profile)){assert.equal(values.length,31);assert.ok(values.every(v=>typeof v==='string'&&v.trim()))}
  for(const values of Object.values(admin)){assert.equal(values.length,27);assert.ok(values.every(v=>typeof v==='string'&&v.trim()));assert.ok(values[19].includes('{studio}')&&values[20].includes('{studio}'))}
  for(const values of Object.values(directory)){assert.equal(values.length,7);assert.ok(values.every(v=>typeof v==='string'&&v.trim()))}
});

test('the profile panel is the only place a studio edits its identity', () => {
  const source=fs.readFileSync('app/components/studio-profile.js','utf8');
  assert.match(source,/game9k_create_studio/);
  assert.match(source,/game9k_update_studio/);
  assert.match(source,/game9k_submit_studio_review/);
  // The profile is read with the caller's session; no service role is used here.
  assert.doesNotMatch(source,/service_role|SUPABASE_SERVICE/);
  // A write result that is not confirmed is never presented as success.
  assert.match(source,/result\?\.error\) \{ setNotice\(\{ uncertain: true \}\); return; \}/);
  // The read is scoped to the signed-in account.
  assert.match(source,/\.eq\('user_id', user\.id\)/);
  const page=fs.readFileSync('app/components/studio-client.js','utf8');
  assert.match(page,/<StudioProfile key=\{'profile:'\+user\.id\}/);
  // The game form is gated and takes its label from the approved profile.
  assert.match(page,/if \(!mayPublish \|\| !profile\?\.id\) \{ setStudioMessage\(\{ profileRequired: true \}\); return; \}/);
  assert.match(page,/studio_id:profile\?\.id/);
  assert.match(page,/readOnly=\{k === 'studio_name'\}/);
});

test('admin studio management reviews, suspends and filters profiles', () => {
  const source=fs.readFileSync('app/components/studio-admin.js','utf8');
  assert.match(source,/game9k_review_studio/);
  assert.match(source,/p_expected_admin_id: user\.id/);
  assert.match(source,/p_decision: decision/);
  assert.match(source,/window\.confirm/);
  // Suspend and reject both require a written reason before the button enables.
  assert.equal((source.match(/disabled=\{busy \|\| loading \|\| !\(reasons\[row\.id\] \|\| ''\)\.trim\(\)\}/g)||[]).length,1);
  assert.match(source,/status === 'approved' \? 'suspend' : false|pending \? 'reject' : 'suspend'/);
  const client=fs.readFileSync('app/components/studio-client.js','utf8');
  assert.match(client,/<StudioAdmin key=\{'studios:'\+user\.id\}[^/]*submissions=\{items\}/);
});

test('the public directory lists only approved studio profiles', () => {
  const source=fs.readFileSync('app/components/studio-directory.js','utf8');
  assert.match(source,/\.eq\('status', 'approved'\)/);
  assert.match(source,/PUBLIC_COLUMNS = 'id,name,description,website,created_at'/);
  assert.match(source,/rel="noreferrer noopener"/);
  const page=fs.readFileSync('app/studios/page.js','utf8');
  assert.match(page,/<StudioDirectoryHero \/>/);
  assert.match(page,/<StudioDirectory \/>/);
  assert.match(fs.readFileSync('app/components/site-footer.js','utf8'),/'\/studios\/'/);
});

test('profile input rules match the database constraints', () => {
  const {normalizeStudioProfileInput,canEditStudioProfile,needsStudioReviewSubmission,studioMayPublish}=require('../lib/studio-profile-input');
  assert.deepEqual(normalizeStudioProfileInput({name:'  Cyclone  ',description:' hi ',website:' https://cyclone.example '}),
    {error:null,value:{name:'Cyclone',description:'hi',website:'https://cyclone.example'}});
  assert.equal(normalizeStudioProfileInput({name:'   '}).error,'name');
  assert.equal(normalizeStudioProfileInput({name:'a'.repeat(101)}).error,'name');
  assert.equal(normalizeStudioProfileInput({name:'A',description:'a'.repeat(1001)}).error,'description');
  for(const website of ['http://cyclone.example','https://user:pass@cyclone.example','https://cyclone.example/@evil','not a url'])
    assert.equal(normalizeStudioProfileInput({name:'A',website}).error,'website',website);
  assert.deepEqual(normalizeStudioProfileInput({name:'A'}).value,{name:'A',description:'',website:null});
  assert.equal(studioMayPublish('approved'),true);
  for(const status of ['draft','pending','rejected','suspended',undefined]) assert.equal(studioMayPublish(status),false,status);
  assert.equal(canEditStudioProfile('suspended'),false);
  for(const status of ['draft','pending','rejected','approved']) assert.equal(canEditStudioProfile(status),true,status);
  for(const status of ['draft','pending','rejected']) assert.equal(needsStudioReviewSubmission(status),true,status);
  assert.equal(needsStudioReviewSubmission('approved'),false);
  assert.equal(needsStudioReviewSubmission('suspended'),false);
});
