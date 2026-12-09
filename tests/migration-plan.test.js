'use strict';
// The runner has to recognise migrations that this project already applied under
// its own Supabase-assigned versions, or it would re-run them.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {pendingMigrations,isApplied,migrationSlug}=require('../supabase/scripts/migration-plan.mjs');

const files=fs.readdirSync('supabase/migrations').filter((f)=>f.endsWith('.sql')).sort();
const STUDIO='20261212000000_studio_directory.sql';

test('a fresh database runs every migration in filename order',()=>{
  assert.deepEqual(pendingMigrations(files,[]),files);
  // Order is what makes the backfill safe: the studio tables come last.
  assert.equal(files.at(-1),STUDIO);
});

test('hand-applied migrations are recognised by name, not by timestamp',()=>{
  // Recorded in the real project as README.md describes.
  const recorded=[
    {version:'20261205000000',name:'studio'},
    {version:'20261209130839',name:'game9k_funding_proposals'},
  ];
  assert.equal(isApplied('20261209000000_funding_proposals.sql',recorded),true);
  assert.equal(isApplied('20261212000000_studio_directory.sql',recorded),false);
  const pending=pendingMigrations(files,recorded);
  // Only the migrations after funding proposals remain, plus the ones whose
  // names the fixture does not list.
  assert.ok(!pending.includes('20261205000000_studio.sql'));
  assert.ok(!pending.includes('20261209000000_funding_proposals.sql'));
  assert.ok(pending.includes(STUDIO));
  // Everything still runs in order.
  assert.deepEqual([...pending].sort(),pending);
});

test('a version match alone is enough, and an unknown history entry is harmless',()=>{
  assert.equal(isApplied('20261205000000_studio.sql',[{version:'20261205000000',name:null}]),true);
  assert.equal(isApplied('20261205000000_studio.sql',[{version:'1',name:'unrelated'}]),false);
  assert.equal(migrationSlug('20261212000000_studio_directory.sql'),'studiodirectory');
});

test('a fully migrated database has nothing pending',()=>{
  const recorded=files.map((file)=>({version:file.split('_')[0],name:file.replace(/\.sql$/,'')}));
  assert.deepEqual(pendingMigrations(files,recorded),[]);
});
