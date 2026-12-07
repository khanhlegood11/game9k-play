'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {execFileSync}=require('node:child_process');const {Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,admin='11111111-1111-4111-8111-111111111111',admin2='22222222-2222-4222-8222-222222222222',game='a'.repeat(64),sha='1'.repeat(40);
test('review decision serializes with other reviewers, revoked membership and catalog sync',{skip:!bin,timeout:120000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'curation-admin-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket');fs.mkdirSync(socket);const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});let started=false;const clients=[];
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};const rootDb=await connect(),a=await connect(),b=await connect(),op=await connect();
  await rootDb.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;create table public.game9k_admins(user_id uuid primary key references auth.users(id) on delete cascade);alter table public.game9k_admins enable row level security;`);
  for(const file of ['family_progress.sql','family_curation.sql','family_curation_admin.sql'])await rootDb.query(fs.readFileSync('supabase/drafts/'+file,'utf8'));
  await rootDb.query('insert into auth.users values($1),($2)',[admin,admin2]);await rootDb.query('insert into public.game9k_admins values($1),($2)',[admin,admin2]);await rootDb.query('insert into public.game9k_progress_catalog(game_id) values($1)',[game]);await rootDb.query('update public.game9k_progress_catalog_state set commit_sha=$1',[sha]);
  for(const c of [a,b]){await c.query('set role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,false)",[admin])}
  const capture=async c=>(await c.query('select * from public.game9k_admin_prepare_family_review($1,$2)',[game,admin])).rows[0];
  const decide=(client,v,approved=true)=>client.query('select public.game9k_admin_decide_family_review($1,$2,$3,$4,$5,$6,$7,$8) v',[game,admin,v.catalog_sha,v.catalog_epoch,v.review_revision,v.intent_version,approved,'Checked sample']);
  const blocked=async client=>{const until=Date.now()+5000;while(Date.now()<until){if((await rootDb.query('select cardinality(pg_blocking_pids($1)) n',[client.processID])).rows[0].n>0)return;await new Promise(r=>setTimeout(r,10))}throw Error('Expected lock wait')};
  let x=await capture(a);assert.equal(x.review_revision,null);await a.query('begin');await decide(a,x);let pending=decide(b,x,false);pending.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(pending,/Review unavailable/);assert.equal((await rootDb.query('select count(*)::int n from public.game9k_family_review_history')).rows[0].n,1);
  x=await capture(a);await a.query('begin');await decide(a,x,false);pending=decide(b,x,true);pending.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(pending,/Review unavailable/);assert.equal((await rootDb.query('select count(*)::int n from public.game9k_family_review_history')).rows[0].n,2);
  // Membership removal wins first: a captured decision waits and fails.
  x=await capture(a);await op.query('begin');await op.query('delete from public.game9k_admins where user_id=$1',[admin]);pending=decide(a,x,true);pending.catch(()=>{});await blocked(a);await op.query('commit');await assert.rejects(pending,/Review unavailable/);
  await rootDb.query('insert into public.game9k_admins values($1)',[admin]);x=await capture(a);await a.query('begin');await decide(a,x,true);pending=op.query('delete from public.game9k_admins where user_id=$1',[admin]);await blocked(op);await a.query('commit');await pending;await assert.rejects(capture(a),/Review unavailable/);
  await rootDb.query('insert into public.game9k_admins values($1)',[admin]);x=await capture(a);
  // Catalog sync wins first: a previously confirmed decision is rejected.
  await op.query('begin');await op.query('select public.game9k_sync_progress_catalog($1::jsonb,$2,clock_timestamp())',[JSON.stringify([game]),'2'.repeat(40)]);pending=decide(a,x,true);pending.catch(()=>{});await blocked(a);await op.query('commit');await assert.rejects(pending,/Review unavailable/);
  // Decision first: sync waits and the committed decision becomes stale.
  x=await capture(a);await a.query('begin');await decide(a,x,true);await op.query('begin');pending=op.query("select public.game9k_sync_progress_catalog($1::jsonb,$2,clock_timestamp()+interval '1 second')",[JSON.stringify([game]),sha]);await blocked(op);await a.query('commit');await pending;await op.query('commit');
  assert.equal((await a.query('select * from public.game9k_prepare_family_game_review($1)',[game])).rows.length,0);
  // A second admin fences first: the pending old decision must fail. The
  // ordering token is shared across admins, including when the review is stale.
  await b.query("select set_config('request.jwt.claim.sub',$1,false)",[admin2]);x=await capture(a);await b.query('begin');assert.equal((await b.query('select public.game9k_admin_fence_family_review($1,$2) v',[game,admin2])).rows[0].v,true);pending=decide(a,x,true);pending.catch(()=>{});await blocked(a);await b.query('commit');await assert.rejects(pending,/Review unavailable/);
  // Decision first: the fence waits, then rotates only the intent, leaving the
  // decision and audit intact while invalidating future old confirmations.
  x=await capture(a);await a.query('begin');await decide(a,x,false);pending=b.query('select public.game9k_admin_fence_family_review($1,$2) v',[game,admin2]);await blocked(b);await a.query('commit');assert.equal((await pending).rows[0].v,true);const observed=await capture(a);assert.equal(observed.approved,false);assert.notEqual(observed.intent_version,x.intent_version);
  // A previously delayed fence arriving after a fresh confirmation rotates the
  // token again: the confirmation must fail and cannot be silently retried.
  assert.equal((await b.query('select public.game9k_admin_fence_family_review($1,$2) v',[game,admin2])).rows[0].v,true);await assert.rejects(decide(a,observed,true),/Review unavailable/);assert.equal((await capture(a)).approved,false);

 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)run('pg_ctl',['-D',data,'-m','immediate','-w','stop']);fs.rmSync(root,{recursive:true,force:true})}
});
