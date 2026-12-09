'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {execFileSync}=require('node:child_process');const {Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,parent='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222',key='a'.repeat(64),sha='1'.repeat(40);
test('curation actions and bounded cleanup under real PostgreSQL concurrency', {skip:!bin,timeout:120000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'curation-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket');fs.mkdirSync(socket);const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});let started=false;const clients=[];
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};const admin=await connect(),actor=await connect(),reviewer=await connect();
  await admin.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await admin.query(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await admin.query(fs.readFileSync('supabase/drafts/family_curation.sql','utf8'));await admin.query('insert into auth.users values($1),($2)',[parent,player]);await admin.query('insert into public.game9k_progress_catalog(game_id) values($1)',[key]);await admin.query('update public.game9k_progress_catalog_state set commit_sha=$1 where singleton',[sha]);await admin.query('insert into public.game9k_family_game_reviews(game_id,catalog_sha,catalog_epoch,approved) select $1,$2,curation_epoch,true from public.game9k_progress_catalog_state',[key,sha]);
  const as=async id=>{await actor.query('set role authenticated');await actor.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};
  for(const id of [parent,player]){await as(id);await actor.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(player);const code=(await actor.query("select public.game9k_create_family_invite('player',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) v")).rows[0].v;
  await as(parent);const link=(await actor.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) v",[code])).rows[0].v;
  const snapshot=async()=>(await actor.query('select * from public.game9k_prepare_family_game_review($1)',[key])).rows[0];
  const recommend=t=>actor.query("select public.game9k_recommend_game($1,$2,'gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1),$3,$4)",[link,key,t.curation_epoch,t.review_revision]);
  let tokens=await snapshot();
  const blocked=async client=>{const pid=client.processID,until=Date.now()+5000;while(Date.now()<until){if((await admin.query('select cardinality(pg_blocking_pids($1)) n',[pid])).rows[0].n>0)return;await new Promise(r=>setTimeout(r,10))}throw Error('Expected lock wait')};
  await reviewer.query('begin');await reviewer.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[key]);let pending=recommend(tokens);pending.catch(()=>{});await blocked(actor);await reviewer.query('commit');await assert.rejects(pending,/Suggestion unavailable/);
  await reviewer.query('update public.game9k_family_game_reviews set approved=true where game_id=$1',[key]);tokens=await snapshot();await actor.query('begin');await recommend(tokens);pending=reviewer.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[key]);await blocked(reviewer);await actor.query('commit');await pending;
  assert.equal((await actor.query('select * from public.game9k_family_recommendations')).rows.length,0);assert.equal((await admin.query('select * from public.game9k_family_recommendations')).rows.length,1);
  // Suggestion first holds the snapshot row until commit; the new snapshot then
  // invalidates both approval and the just-created suggestion.
  await reviewer.query('update public.game9k_family_game_reviews set approved=true where game_id=$1',[key]);tokens=await snapshot();await actor.query('begin');await recommend(tokens);
  await reviewer.query('begin');pending=reviewer.query('select public.game9k_sync_progress_catalog($1::jsonb,$2,clock_timestamp())',[JSON.stringify([key]),'2'.repeat(40)]);await blocked(reviewer);await actor.query('commit');await pending;await reviewer.query('commit');
  assert.equal((await actor.query('select * from public.game9k_family_recommendations')).rows.length,0);
  await reviewer.query('update public.game9k_family_game_reviews set approved=true,catalog_sha=(select commit_sha from public.game9k_progress_catalog_state),catalog_epoch=(select curation_epoch from public.game9k_progress_catalog_state) where game_id=$1',[key]);tokens=await snapshot();
  // Snapshot first invalidates captured tokens before the waiting suggestion.
  await reviewer.query('begin');await reviewer.query("select public.game9k_sync_progress_catalog($1::jsonb,$2,clock_timestamp()+interval '1 second')",[JSON.stringify([key]),sha]);pending=recommend(tokens);pending.catch(()=>{});await blocked(actor);await reviewer.query('commit');await assert.rejects(pending,/Suggestion unavailable/);
  assert.equal((await actor.query('select * from public.game9k_family_recommendations')).rows.length,0);
  const approve=()=>reviewer.query('update public.game9k_family_game_reviews set approved=true,catalog_sha=(select commit_sha from public.game9k_progress_catalog_state),catalog_epoch=(select curation_epoch from public.game9k_progress_catalog_state) where game_id=$1',[key]);
  await approve();tokens=await snapshot();await recommend(tokens);let id=(await actor.query('select id from public.game9k_family_recommendations')).rows[0].id;
  await as(player);const dismiss=id=>actor.query('select public.game9k_dismiss_recommendation($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select dismiss_version from public.game9k_progress_profiles))',[id]);
  // Dismissal first: review withdrawal waits; suppression is committed.
  await actor.query('begin');await dismiss(id);pending=reviewer.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[key]);await blocked(reviewer);await actor.query('commit');await pending;assert.equal((await actor.query('select * from public.game9k_family_suppressed_games')).rows.length,1);
  await actor.query('select public.game9k_restore_suppressed_game($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suppression_version from public.game9k_family_suppressed_games where game_id=$1))',[key]);
  await approve();await as(parent);tokens=await snapshot();await recommend(tokens);id=(await actor.query('select id from public.game9k_family_recommendations')).rows[0].id;await as(player);
  // Withdrawal first: the queued dismissal cannot create suppression.
  await reviewer.query('begin');await reviewer.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[key]);pending=dismiss(id);pending.catch(()=>{});await blocked(actor);await reviewer.query('commit');await assert.rejects(pending,/Recommendation unavailable/);assert.equal((await actor.query('select * from public.game9k_family_suppressed_games')).rows.length,0);
  await approve();await as(parent);tokens=await snapshot();await recommend(tokens);id=(await actor.query('select id from public.game9k_family_recommendations')).rows[0].id;
  const remove=id=>actor.query('select public.game9k_remove_recommendation($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select removal_version from public.game9k_progress_profiles))',[id]);
  // Withdrawal first blocks the queued removal; reapproval does not revive it.
  await reviewer.query('begin');await reviewer.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[key]);pending=remove(id);pending.catch(()=>{});await blocked(actor);await reviewer.query('commit');await assert.rejects(pending,/Recommendation unavailable/);
  await approve();tokens=await snapshot();await recommend(tokens);id=(await actor.query('select id from public.game9k_family_recommendations')).rows[0].id;
  // Removal first: the reviewer waits until the operation commits.
  await actor.query('begin');await remove(id);pending=reviewer.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[key]);await blocked(reviewer);await actor.query('commit');await pending;
  assert.equal((await actor.query('select * from public.game9k_family_recommendations')).rows.length,0);
  // A skipped row is not proof the stale backlog is empty.
  await approve();tokens=await snapshot();await recommend(tokens);id=(await actor.query('select id from public.game9k_family_recommendations')).rows[0].id;await reviewer.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[key]);
  await admin.query('begin');await admin.query('select id from public.game9k_family_recommendations where id=$1 for update',[id]);await reviewer.query('set role service_role');
  assert.equal((await reviewer.query('select public.game9k_purge_stale_family_suggestions(1) n')).rows[0].n,0);await admin.query('commit');assert.equal((await reviewer.query('select public.game9k_purge_stale_family_suggestions(1) n')).rows[0].n,1);
  // A stale repeatable-read snapshot may miss a newly stale row; later passes
  // are necessary. The old snapshot does not delete a current row.
  await reviewer.query('reset role');await approve();tokens=await snapshot();await recommend(tokens);id=(await actor.query('select id from public.game9k_family_recommendations')).rows[0].id;
  await reviewer.query('set role service_role');await reviewer.query('begin isolation level repeatable read');await reviewer.query('select txid_current_snapshot()');await admin.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[key]);
  assert.equal((await reviewer.query('select public.game9k_purge_stale_family_suggestions(1) n')).rows[0].n,0);await reviewer.query('commit');assert.equal((await reviewer.query('select public.game9k_purge_stale_family_suggestions(1) n')).rows[0].n,1);
  // A stale snapshot cannot delete a newly inserted current suggestion after
  // reapproval; PostgreSQL may abort it as a concurrent-update conflict.
  await reviewer.query('reset role');await approve();tokens=await snapshot();await recommend(tokens);await reviewer.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[key]);await reviewer.query('set role service_role');await reviewer.query('begin isolation level repeatable read');await reviewer.query('select txid_current_snapshot()');
  await admin.query('update public.game9k_family_game_reviews set approved=true where game_id=$1',[key]);tokens=await snapshot();await recommend(tokens);
  try{assert.equal((await reviewer.query('select public.game9k_purge_stale_family_suggestions(1) n')).rows[0].n,0);await reviewer.query('commit')}catch(error){assert.equal(error.code,'40001');await reviewer.query('rollback')}
  assert.equal((await actor.query('select * from public.game9k_family_recommendations')).rows.length,1);
  // A transaction's existing MVCC snapshot can still see an approved page
  // after withdrawal commits elsewhere; a fresh transaction sees no entry.
  const list=()=>actor.query('select * from public.game9k_family_curated_catalog($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),null)',[link]);
  await actor.query('begin isolation level repeatable read');assert.equal((await list()).rows.length,1);await admin.query('update public.game9k_family_game_reviews set approved=false where game_id=$1',[key]);assert.equal((await list()).rows.length,1);await actor.query('commit');assert.equal((await list()).rows.length,0);
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)run('pg_ctl',['-D',data,'-m','immediate','-w','stop']);fs.rmSync(root,{recursive:true,force:true})}
});
