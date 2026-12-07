'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {createClient}=require('@supabase/supabase-js');
const {readFamilyRetentionBacklog}=require('../lib/family-retention-backlog');
const parent='11111111-1111-4111-8111-111111111111';
test('challenge backlog is service-only, capped, read-only and excludes live challenges',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query("insert into auth.users select $1::uuid union all select md5(i::text)::uuid from generate_series(1,501) i",[parent]);
  await db.exec("insert into public.game9k_progress_profiles(user_id,nickname) select id,'Sample' from auth.users");
  await db.query('insert into public.game9k_family_links(parent_id,player_id) select $1,id from auth.users where id<>$1',[parent]);
  await db.exec(`insert into public.game9k_family_unlink_challenges(link_id,actor_id,parent_invitation_version,player_invitation_version,expires_at)
    select l.id,v.actor,gen_random_uuid(),gen_random_uuid(),case when l.player_id=md5('501')::uuid and v.actor=l.player_id then clock_timestamp()+interval '1 hour' else clock_timestamp()-interval '1 hour' end
    from public.game9k_family_links l cross join lateral (values (l.parent_id),(l.player_id)) v(actor)`);
  for(const role of ['anon','authenticated']){await db.exec(`set role ${role}`);await assert.rejects(db.query('select public.game9k_retention_backlog()'),/permission denied/);await db.exec('reset role')}
  await db.exec('set role service_role');
  const client=createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,opts)=>{
   assert.equal(String(url),'https://project.invalid/rest/v1/rpc/game9k_retention_backlog');assert.deepEqual(JSON.parse(opts.body),{});
   return Response.json((await db.query('select public.game9k_retention_backlog() v')).rows[0].v);
  }}});
  const read=()=>readFamilyRetentionBacklog({client,signal:new AbortController().signal});
  const first=await read();assert.equal(first.status,'observed');assert.equal(first.unlinkChallengesAtLeast,1000);assert.equal(first.unlinkChallengesCapped,true);assert.equal(first.historyAtLeast,0);assert.equal(first.invitationsAtLeast,0);
  assert.equal((await db.query('select public.game9k_purge_expired_unlink_challenges_batch(1) n')).rows[0].n,1);
  const exact=await read();assert.equal(exact.unlinkChallengesAtLeast,1000);assert.equal(exact.unlinkChallengesCapped,false);
  assert.equal((await db.query('select public.game9k_purge_expired_unlink_challenges_batch(999) n')).rows[0].n,999);
  const last=await read();assert.equal(last.unlinkChallengesAtLeast,1);assert.equal(last.unlinkChallengesCapped,false);
  assert.equal((await db.query('select public.game9k_purge_expired_unlink_challenges_batch(1) n')).rows[0].n,1);
  const zero=await read();assert.equal(zero.unlinkChallengesAtLeast,0);assert.equal(zero.unlinkChallengesCapped,false);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_family_unlink_challenges')).rows[0].n,1);assert.equal((await db.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,501);
 }finally{await db.close()}
});
