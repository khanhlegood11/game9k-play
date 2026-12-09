'use strict';
// The backfill preview has to run against a real database, before and after the
// studio directory migration, and it has to describe exactly what that
// migration does. Unapplied-state preview here, applied-state afterwards.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');

const PREVIEW=fs.readFileSync('supabase/backfill/studio_directory_preview.sql','utf8');
const STUDIO='20261212000000_studio_directory.sql';
// Four legacy accounts: two clean, two sharing a label, one with no usable label.
const accounts={
  alpha:'11111111-1111-4111-8111-111111111111',
  beta:'22222222-2222-4222-8222-222222222222',
  gamma:'33333333-3333-4333-8333-333333333333',
  delta:'44444444-4444-4444-8444-444444444444',
  blank:'55555555-5555-4555-8555-555555555555',
};

async function legacyDb(){
  const db=new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.query(`insert into auth.users(id) values ${Object.values(accounts).map((_,i)=>`($${i+1})`).join(',')}`,Object.values(accounts));
  const files=fs.readdirSync('supabase/migrations').sort();
  for(const file of files){if(file===STUDIO)break; await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));}
  return {db,files};
}

async function seed(db){
  // Earliest label wins; a later rename must not decide the profile name.
  const insert=`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria,created_at) values ($1,$2,'Game','https://example.invalid/game','https://example.invalid/img','Description','puzzle',$3)`;
  await db.query(insert,[accounts.alpha,'Alpha Studio',  '2026-01-01T00:00:00Z']);
  await db.query(insert,[accounts.alpha,'Alpha Renamed', '2026-02-01T00:00:00Z']);
  await db.query(insert,[accounts.beta, 'Beta Studio',   '2026-01-02T00:00:00Z']);
  // Two accounts compete for the same unique profile name.
  await db.query(insert,[accounts.gamma,'Shared Name',   '2026-01-03T00:00:00Z']);
  await db.query(insert,[accounts.delta,'shared name ',  '2026-01-04T00:00:00Z']);
  // A label that cannot name a profile (char_length check).
  await db.query(insert,[accounts.blank,'   ',           '2026-01-05T00:00:00Z']);
}

test('the preview runs before the migration and predicts the backfill exactly',{timeout:30000},async()=>{
  const {db}=await legacyDb();
  try{
    await seed(db);
    const before=(await db.query(PREVIEW)).rows;
    // Statement 1 is the guard, statement 2 the per-account table.
    const rows=before;
    assert.equal(before[0].backfill_not_yet_applied,true);
    assert.deepEqual(rows.map((r)=>[r.games,r.proposed_name,r.outcome]),[
      [2,     'Alpha Studio','draft profile created'],
      [1,     'Beta Studio', 'draft profile created'],
      // The earlier claimant keeps the shared name; the later one is skipped.
      [1,     'Shared Name', 'draft profile created'],
      [1,     'shared name', 'skipped: name already claimed'],
      [1,     null,          'skipped: every label is blank or too long'],
    ]);
    // A preview may not write anything.
    assert.equal((await db.query('select count(*)::int as n from public.game9k_submissions')).rows[0].n,6);

    // Apply the migration: the prediction has to match reality.
    await db.exec(fs.readFileSync('supabase/migrations/'+STUDIO,'utf8'));
    const studios=(await db.query('select user_id,name,status from public.game9k_studios order by name')).rows;
    assert.deepEqual(studios.map((s)=>[s.name,s.status]),[
      ['Alpha Studio','draft'],['Beta Studio','draft'],['Shared Name','draft'],
    ]);
    for(const r of rows){
      const created=studios.some((s)=>s.user_id===r.account);
      assert.equal(created,r.outcome==='draft profile created',`${r.account}: ${r.outcome}`);
    }
    // Every legacy label is untouched, including the ones without a profile.
    assert.deepEqual((await db.query('select distinct studio_name from public.game9k_submissions order by 1')).rows.map((r)=>r.studio_name),
      ['   ','Alpha Renamed','Alpha Studio','Beta Studio','Shared Name','shared name ']);
    // Backfilled profiles are drafts: none of them may publish yet.
    assert.equal((await db.query("select count(*)::int as n from public.game9k_studios where status='approved'")).rows[0].n,0);
    // After the migration the preview says so instead of pretending to predict.
    const after=(await db.query(PREVIEW)).rows;
    assert.equal(after[0].backfill_not_yet_applied,false);
  } finally { await db.close(); }
});

test('a database with no legacy submissions yields an empty preview',{timeout:30000},async()=>{
  const {db}=await legacyDb();
  try{
    const rows=(await db.query(PREVIEW)).rows;
    assert.deepEqual(rows,[]);
    assert.equal((await db.query('select to_regclass(\'public.game9k_studios\') as t')).rows[0].t,null);
  } finally { await db.close(); }
});
