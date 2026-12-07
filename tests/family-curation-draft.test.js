'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {PGlite}=require('@electric-sql/pglite');
const parent='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222',stranger='33333333-3333-4333-8333-333333333333';
const key='a'.repeat(64),other='b'.repeat(64),sha1='1'.repeat(40),sha2='2'.repeat(40);

test('optional curation draft fails closed and keeps recommendations scoped to participants',async()=>{
 const db=new PGlite();const as=async id=>{await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.exec(fs.readFileSync('supabase/drafts/family_curation.sql','utf8'));
  await db.query('insert into auth.users values($1),($2),($3)',[parent,player,stranger]);await db.query('insert into public.game9k_progress_catalog(game_id) values($1),($2)',[key,other]);
  for(const id of [parent,player,stranger]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(player);const code=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) v")).rows[0].v;
  await as(parent);const link=(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1)),(select invitation_version from public.game9k_progress_profiles)) v",[code])).rows[0].v;
  const recommend=game=>db.query("select public.game9k_recommend_game($1,$2,'gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link,game]);
  await assert.rejects(recommend(key),/Suggestion unavailable/);await assert.rejects(db.query('select * from public.game9k_family_game_reviews'),/permission denied/);
  await assert.rejects(db.query("select public.game9k_recommend_game_unreviewed_internal($1,$2,'gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link,key]),/permission denied/);
  await db.exec('reset role');await db.query('update public.game9k_progress_catalog_state set commit_sha=$1 where singleton',[sha1]);await db.query('insert into public.game9k_family_game_reviews(game_id,catalog_sha,approved) values($1,$2,true)',[key,sha1]);
  await as(parent);await assert.rejects(recommend(other),/Suggestion unavailable/);await recommend(key);assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,1);
  await as(player);assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,1);
  await as(stranger);assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,0);
  await as(parent);await assert.rejects(db.query('update public.game9k_family_game_reviews set approved=true'),/permission denied/);
  await db.exec('reset role');await db.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[key]);
  await as(parent);assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,0);await assert.rejects(recommend(key),/Suggestion unavailable/);
  await as(player);assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,0);
  // Ordinary participation is independent of the experimental recommendation gate.
  assert.equal((await db.query('select public.game9k_record_play_start($1,(select progress_epoch from public.game9k_progress_profiles),auth.uid()) v',[key])).rows[0].v,true);
  await db.exec('reset role');await db.query('update public.game9k_family_game_reviews set approved=true where game_id=$1',[key]);await db.exec('set role service_role');await db.query('select public.game9k_sync_progress_catalog($1::jsonb,$2,clock_timestamp())',[JSON.stringify([key,other]),sha2]);
  await as(parent);assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,0);await assert.rejects(recommend(key),/Suggestion unavailable/);
  // Documented blocker: returning to the old snapshot/reapproval reveals the
  // old row again. A release needs a non-resurrection/remediation design.
  await db.exec('set role service_role');await db.query("select public.game9k_sync_progress_catalog($1::jsonb,$2,clock_timestamp() + interval '1 second')",[JSON.stringify([key,other]),sha1]);await as(parent);assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,1);
  await db.exec('reset role');await db.query('update public.game9k_progress_catalog set active=false where game_id=$1',[key]);await as(parent);assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,0);await assert.rejects(recommend(key),/Suggestion unavailable/);
  await db.exec('set role anon');await assert.rejects(db.query('select public.game9k_family_game_eligible($1)',[key]),/permission denied/);
 }finally{await db.close()}
});
