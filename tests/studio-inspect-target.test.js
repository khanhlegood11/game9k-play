'use strict';
// The inspection script is pasted into the target project by hand, so every
// section has to run against a real database in both states: before the studio
// migration (the state the answer depends on) and after it.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const STUDIO='20261212000000_studio_directory.sql';
const owner='11111111-1111-4111-8111-111111111111',peer='22222222-2222-4222-8222-222222222222';

// The SQL editor runs one statement at a time; so does this harness.
const sections=fs.readFileSync('supabase/backfill/inspect_target.sql','utf8')
  .split(/^-- >>> section \d+:[^\n]*$/m).slice(1).map((s)=>s.trim()).filter(Boolean);

async function legacyDb(){
  const db=new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.query('insert into auth.users(id) values ($1),($2)',[owner,peer]);
  const files=fs.readdirSync('supabase/migrations').filter((f)=>f.endsWith('.sql')).sort();
  for(const file of files){if(file===STUDIO)break;await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));}
  await db.exec('create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key,name text)');
  return db;
}

test('inspection runs before and after the studio migration and reports the plan',{timeout:60000},async()=>{
  const db=await legacyDb();
  try{
    const insert=`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values ($1,$2,'Game','https://example.invalid/game','https://example.invalid/img','Description','puzzle')`;
    await db.query(insert,[owner,'Cyclone Studio']);
    await db.query(insert,[peer,'Cyclone Studio']);
    await db.query(insert,[peer,'Cyclone Studio']);
    await db.exec(`insert into supabase_migrations.schema_migrations values ('20261205000000','studio'),('20261209130839','game9k_funding_proposals')`);

    // Sections 1-4 must all run in the state where the studio table is absent.
    const before=[];
    for(const [i,section] of sections.slice(0,4).entries()) before.push((await db.query(section)).rows);
    const [history,objects,counts,preview]=before;
    assert.equal(history.length,2);
    assert.deepEqual(history.map((r)=>r.repository_file),
      ['20261205000000_studio.sql','20261209000000_funding_proposals.sql']);
    assert.equal(objects[0].studios_table,false);
    assert.equal(objects[0].submissions_have_studio_id,false);
    assert.deepEqual(counts[0],{submissions:3,accounts:2,distinct_names:1,usable_labels:3});
    assert.deepEqual(preview.map((r)=>[r.games,r.proposed_name,r.outcome]),[
      [1,'Cyclone Studio','draft profile created'],
      [2,'Cyclone Studio','skipped: name already claimed'],
    ]);

    // Apply, then the same sections must still describe a consistent state.
    // The real order applies every later migration too: the review log and the
    // edit-requires-review fix come after the studio directory.
    const all=fs.readdirSync('supabase/migrations').filter((f)=>f.endsWith('.sql')).sort();
    for(const file of all){if(file<STUDIO)continue;await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));}
    await db.query("insert into supabase_migrations.schema_migrations values ('20261212000000','game9k_studio_directory')");
    const afterHistory=(await db.query(sections[0])).rows;
    const afterObjects=(await db.query(sections[1])).rows[0];
    const afterPreview=(await db.query(sections[3])).rows;
    assert.ok(afterHistory.some((r)=>r.repository_file===STUDIO));
    assert.equal(afterObjects.studios_table,true);
    assert.equal(afterObjects.submissions_have_studio_id,true);
    assert.equal(afterObjects.review_rpc,true);
    // The plan does not change when it is read after the fact.
    assert.deepEqual(afterPreview.map((r)=>r.outcome),preview.map((r)=>r.outcome));
    // Sections 5 keep the two counts consistent after the migration.
    assert.equal(sections.length,6);
    // The review log from 20261213000000 gives every existing profile one
    // snapshot row, so the log starts in step with the profiles.
    assert.deepEqual((await db.query(sections[4])).rows,[{status:'draft',studios:1}]);
    assert.deepEqual((await db.query(sections[5])).rows,[{submissions:3,without_profile:2}]);
    assert.deepEqual((await db.query('select event_type,status,note,actor_id from public.game9k_studio_history')).rows,
      [{event_type:'created',status:'draft',note:null,actor_id:null}]);
  } finally{await db.close();}
});
