'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const parent='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222';
test('bounded unlink challenge cleanup is service-only, rollback-safe and preserves live confirmations',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1),($2)',[parent,player]);
  await db.query("insert into public.game9k_progress_profiles(user_id,nickname) values($1,'Parent'),($2,'Player')",[parent,player]);
  const link=(await db.query('insert into public.game9k_family_links(parent_id,player_id) values($1,$2) returning id',[parent,player])).rows[0].id;
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[parent]);
  const epoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const token=(await db.query('select public.game9k_prepare_unlink_family($1,auth.uid(),$2) token',[link,epoch])).rows[0].token;
  for(const role of ['authenticated','anon']){await db.exec('reset role;set role '+role);await assert.rejects(db.query('select public.game9k_purge_expired_unlink_challenges_batch(1)'),/permission denied/)}
  await db.exec('reset role');await db.query("insert into public.game9k_family_unlink_challenges(link_id,actor_id,parent_invitation_version,player_invitation_version,expires_at) values($1,$2,gen_random_uuid(),gen_random_uuid(),clock_timestamp()-interval '1 hour')",[link,player]);
  await db.exec('set role service_role');for(const limit of [null,0,-1,1001])await assert.rejects(db.query('select public.game9k_purge_expired_unlink_challenges_batch($1)',[limit]),/Invalid purge request/);
  const purge=async n=>(await db.query('select public.game9k_purge_expired_unlink_challenges_batch($1) n',[n])).rows[0].n;
  await db.exec('begin');assert.equal(await purge(1),1);await db.exec('rollback');
  const {createClient}=require('@supabase/supabase-js');const {runFamilyRetentionPass}=require('../lib/family-retention-pass');let calls=0;
  const client=createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,opts)=>{
   calls++;assert.equal(String(url),'https://project.invalid/rest/v1/rpc/game9k_purge_expired_unlink_challenges_batch');const args=JSON.parse(opts.body);assert.deepEqual(args,{p_limit:1});assert.equal(await purge(args.p_limit),1);
   return Response.json({message:'lost response after commit'},{status:503});
  }}});
  assert.deepEqual(await runFamilyRetentionPass({client,kind:'unlink_challenges',signal:new AbortController().signal,batchSize:1}),{status:'unknown',batches:0,removed:0});assert.equal(calls,1);assert.equal(await purge(1),0);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_family_unlink_challenges')).rows[0].n,1);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[parent]);
  await db.query('select public.game9k_unlink_family($1,auth.uid(),$2,$3)',[link,epoch,token]);await db.exec('reset role');
  assert.equal((await db.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,0);
 }finally{await db.close()}
});
