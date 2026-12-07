'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {PGlite}=require('@electric-sql/pglite');const {createClient}=require('@supabase/supabase-js');
const parent='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222',link='33333333-3333-4333-8333-333333333333',invalid='44444444-4444-4444-8444-444444444444',sha='1'.repeat(40);
const games=Array.from({length:6},(_,i)=>String(i+1).repeat(64));
test('bounded service-only curation cleanup keeps current recommendations and unrelated player data',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.exec(fs.readFileSync('supabase/drafts/family_curation.sql','utf8'));await db.query('insert into auth.users values($1),($2)',[parent,player]);await db.query("insert into public.game9k_progress_profiles(user_id,nickname,participation_points) values($1,'Parent',0),($2,'Player',9)",[parent,player]);await db.query('insert into public.game9k_family_links(id,parent_id,player_id) values($1,$2,$3)',[link,parent,player]);
  for(const game of games)await db.query('insert into public.game9k_progress_catalog(game_id) values($1)',[game]);await db.query('update public.game9k_progress_catalog_state set commit_sha=$1',[sha]);
  for(const game of games)await db.query('insert into public.game9k_family_game_reviews(game_id,catalog_sha,catalog_epoch,approved) select $1,commit_sha,curation_epoch,true from public.game9k_progress_catalog_state',[game]);
  // Fixtures emulate rows written by old code or invalidated reviews; none of
  // these direct writes is a production review or recommendation workflow.
  for(const game of games)await db.query("insert into public.game9k_family_recommendations(link_id,game_id,presentation,curation_epoch,review_revision) select $1,$2,'direct',s.curation_epoch,r.review_revision from public.game9k_progress_catalog_state s join public.game9k_family_game_reviews r on r.game_id=$2",[link,game]);
  await db.query('update public.game9k_family_recommendations set curation_epoch=null,review_revision=null where game_id=$1',[games[1]]);
  await db.query('update public.game9k_family_recommendations set review_revision=$1 where game_id=$2',[invalid,games[2]]);
  await db.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[games[3]]);
  await db.query('update public.game9k_progress_catalog set active=false where game_id=$1',[games[4]]);
  await db.query('update public.game9k_family_recommendations set curation_epoch=$1 where game_id=$2',[invalid,games[5]]);
  await db.query('insert into public.game9k_family_suppressed_games(player_id,game_id) values($1,$2)',[player,'private']);
  const purge=async n=>(await db.query('select public.game9k_purge_stale_family_suggestions($1) n',[n])).rows[0].n;
  await db.exec('set role anon');await assert.rejects(purge(1),/permission denied/);await db.exec('reset role; set role authenticated');await assert.rejects(purge(1),/permission denied/);
  await db.exec('reset role; set role service_role');for(const n of [0,-1,1001,null])await assert.rejects(purge(n),/Invalid purge request/);
  await db.exec('begin');assert.equal(await purge(2),2);await db.exec('rollback');
  // Real Supabase builder, simulated HTTP; server deletes one row before the
  // response is lost. A transport failure does not imply rollback or a count.
  let calls=0;const client=createClient('https://project.invalid','mock-service-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-service-jwt',global:{fetch:async(url,opts)=>{calls++;assert.equal(new URL(url).pathname,'/rest/v1/rpc/game9k_purge_stale_family_suggestions');assert.equal(new Headers(opts.headers).get('authorization'),'Bearer mock-service-jwt');const body=JSON.parse(opts.body);assert.equal(await purge(body.p_limit),1);return Response.json({message:'lost'},{status:503})}}});
  const lost=await client.rpc('game9k_purge_stale_family_suggestions',{p_limit:1}).abortSignal(new AbortController().signal);assert.ok(lost.error);assert.equal(calls,1);
  assert.equal(await purge(2),2);assert.equal(await purge(2),2);assert.equal(await purge(2),0);
  await db.exec('reset role');assert.deepEqual((await db.query('select game_id from public.game9k_family_recommendations')).rows.map(x=>x.game_id),[games[0]]);assert.equal((await db.query('select participation_points from public.game9k_progress_profiles where user_id=$1',[player])).rows[0].participation_points,9);assert.equal((await db.query('select * from public.game9k_family_suppressed_games')).rows.length,1);
 }finally{await db.close()}
});
test('bounded cleanup releases the per-link limit for a new explicit suggestion',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.exec(fs.readFileSync('supabase/drafts/family_curation.sql','utf8'));
  await db.query('insert into auth.users values($1),($2)',[parent,player]);await db.query("insert into public.game9k_progress_profiles(user_id,nickname) values($1,'Parent'),($2,'Player')",[parent,player]);await db.query('insert into public.game9k_family_links(id,parent_id,player_id) values($1,$2,$3)',[link,parent,player]);
  const game='a'.repeat(64);await db.query('insert into public.game9k_progress_catalog(game_id) values($1)',[game]);await db.query('update public.game9k_progress_catalog_state set commit_sha=$1',[sha]);await db.query('insert into public.game9k_family_game_reviews(game_id,catalog_sha,catalog_epoch,approved) select $1,commit_sha,curation_epoch,true from public.game9k_progress_catalog_state',[game]);
  await db.query("insert into public.game9k_family_recommendations(link_id,game_id,presentation) select $1,'old'||i,'direct' from generate_series(1,20) i",[link]);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[parent]);
  const send=()=>db.query("select public.game9k_recommend_game($1,$2,'direct',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1),(select curation_epoch from public.game9k_prepare_family_game_review($2)),(select review_revision from public.game9k_prepare_family_game_review($2)))",[link,game]);
  await assert.rejects(send(),/Suggestion limit reached/);await db.exec('reset role;set role service_role');const purge=async()=> (await db.query('select public.game9k_purge_stale_family_suggestions(7) n')).rows[0].n;
  assert.deepEqual([await purge(),await purge(),await purge(),await purge()],[7,7,6,0]);await db.exec('reset role;set role authenticated');await send();assert.equal((await db.query('select game_id from public.game9k_family_recommendations')).rows[0].game_id,game);
 }finally{await db.close()}
});
