'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const player='11111111-1111-4111-8111-111111111111';
test('bounded service-only retention deletes only old rows in batches, preserving scores and the cutoff',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1)',[player]);
  await db.query("insert into public.game9k_progress_profiles(user_id,nickname,participation_points) values($1,'Sample',17)",[player]);
  await db.query("insert into public.game9k_play_starts(user_id,game_id,play_date) select $1, 'game'||i, (clock_timestamp() at time zone 'UTC')::date-i from generate_series(88,94) i",[player]);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[player]);
  await assert.rejects(db.query("select public.game9k_purge_old_play_starts_batch((clock_timestamp() at time zone 'UTC')::date-90,2)"),/permission denied/);
  await db.exec('reset role;set role anon');await assert.rejects(db.query("select public.game9k_purge_old_play_starts_batch((clock_timestamp() at time zone 'UTC')::date-90,2)"),/permission denied/);
  await db.exec('reset role;set role service_role');
  for(const [offset,limit] of [[89,2],[90,0],[90,1001],[90,null],[null,1]])await assert.rejects(db.query("select public.game9k_purge_old_play_starts_batch((clock_timestamp() at time zone 'UTC')::date-$1::int,$2)",[offset,limit]),/Invalid purge request/);
  const purge=async limit=>(await db.query("select public.game9k_purge_old_play_starts_batch((clock_timestamp() at time zone 'UTC')::date-90,$1) n",[limit])).rows[0].n;
  await db.exec('begin');assert.equal(await purge(2),2);await db.exec('rollback');
  assert.equal(await purge(2),2);assert.equal(await purge(2),2);assert.equal(await purge(2),0);
  await db.exec('reset role');const remain=(await db.query('select game_id from public.game9k_play_starts order by game_id')).rows.map(x=>x.game_id);assert.deepEqual(remain,['game88','game89','game90']);
  assert.equal((await db.query('select participation_points from public.game9k_progress_profiles')).rows[0].participation_points,17);
 }finally{await db.close()}
});
