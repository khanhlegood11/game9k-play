'use strict';
// The runner is what will touch the real project, so exercise it over a real
// database: legacy rows, a dry run that writes nothing, then the apply.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {run}=require('../supabase/scripts/apply-migrations.mjs');
const STUDIO='20261212000000_studio_directory.sql';
const owner='11111111-1111-4111-8111-111111111111',peer='22222222-2222-4222-8222-222222222222';

async function legacyDb(){
  const db=new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.query('insert into auth.users(id) values ($1),($2)',[owner,peer]);
  return db;
}

const insert=`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values ($1,$2,'Game','https://example.invalid/game','https://example.invalid/img','Description','puzzle')`;

// Capture the runner's progress lines without polluting the test output.
async function quietly(fn){
  const log=console.log;const table=console.table;const lines=[];
  console.log=(...args)=>lines.push(args.join(' '));console.table=()=>{};
  try{await fn();}finally{console.log=log;console.table=table;}
  return lines;
}

test('the runner previews, then applies every migration once',{timeout:60000},async()=>{
  const db=await legacyDb();
  try{
    // A database that stopped at the funding migrations, the state the real
    // project is in before the studio directory is added.
    const files=fs.readdirSync('supabase/migrations').filter((f)=>f.endsWith('.sql')).sort();
    for(const file of files){if(file===STUDIO)break;await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));}
    // Record that history the way the real project records it: the funding
    // proposal migration was applied by hand under a Supabase timestamp.
    await db.exec('create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key, name text)');
    for(const file of files){
      if(file===STUDIO)break;
      const handApplied=file.startsWith('20261209000000_funding_proposals');
      await db.query('insert into supabase_migrations.schema_migrations(version,name) values ($1,$2)',
        [handApplied?'20261209130839':file.split('_')[0], file.replace(/\.sql$/,'')]);
    }
    await db.query(insert,[owner,'Cyclone Studio']);
    await db.query(insert,[peer,'Cyclone Studio']);

    const dry=await quietly(()=>run(db,{mode:'dry-run'}));
    // Dry run reports the plan and changes nothing.
    assert.ok(dry.some((line)=>line.startsWith('  pending: '+STUDIO)),dry.join('\n'));
    assert.ok(dry.some((line)=>line.includes('accounts=2 draft_profiles=1 skipped=1')),dry.join('\n'));
    assert.equal((await db.query("select to_regclass('public.game9k_studios') as t")).rows[0].t,null);

    const applied=await quietly(()=>run(db,{mode:'apply'}));
    assert.ok(applied.includes('applied '+STUDIO),applied.join('\n'));
    // The shared name is claimed once; the account without a profile keeps its
    // submission and creates a profile itself later.
    assert.deepEqual((await db.query('select name,status from public.game9k_studios')).rows,[{name:'Cyclone Studio',status:'draft'}]);
    assert.equal((await db.query('select count(*)::int as n from public.game9k_submissions where studio_id is not null')).rows[0].n,1);
    assert.equal((await db.query('select count(*)::int as n from public.game9k_submissions')).rows[0].n,2);

    // A second run is a no-op instead of re-running the migration.
    const again=await quietly(()=>run(db,{mode:'apply'}));
    assert.ok(again.some((line)=>line.includes('studio directory: applied')),again.join('\n'));
    assert.equal((await db.query('select count(*)::int as n from public.game9k_studios')).rows[0].n,1);
  } finally{await db.close();}
});
