'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',admin2='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444',url='https://github.com/khanhlegood2/giochi-playcombo/pull/88';
test('distinct approval notes are preserved while exact same-admin retries are deduplicated',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await db.query('insert into auth.users values($1),($2),($3),($4)',[owner,admin,admin2,other]);await db.query('insert into public.game9k_admins values($1),($2)',[admin,admin2]);
  const id=(await db.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria,status,pr_url) values ($1,'Studio','Game','https://example.invalid/a','https://example.invalid/b','Desc','puzzle','pr_open',$2) returning id`,[owner,url])).rows[0].id;
  await db.exec('set role authenticated');const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);const sync=async note=>db.query('select public.game9k_sync_submission_pr_with_note($1,$2,$3,$4,$5)',[id,url,'pr_merged',null,note]);
  await as(admin);await sync('  Reviewed  ');await sync('Reviewed');await sync('Different note');await sync('😀'.repeat(1000));await sync('');
  await as(admin2);await sync('Reviewed');await sync('Reviewed');
  await as(other);await assert.rejects(sync('Intruder'),/Not authorized/);assert.equal((await db.query('select count(*)::int n from public.game9k_submission_history where event_type=$1',['approval_note'])).rows[0].n,0);
  await as(owner);const notes=(await db.query("select note,actor_id from public.game9k_submission_history where event_type='approval_note' order by id")).rows;assert.deepEqual(notes.map(x=>x.note),['Reviewed','Different note','😀'.repeat(1000),'Reviewed']);assert.deepEqual(notes.map(x=>x.actor_id),[admin,admin,admin,admin2]);await assert.rejects(db.query("insert into public.game9k_submission_history(submission_id,event_type,status,note) values ($1,'approval_note','pr_merged','Forged')",[id]));
 }finally{await db.close()}
});
test('migration preserves existing approval history but cannot recover notes previously discarded',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  const files=fs.readdirSync('supabase/migrations').sort(),newFile='20261208000000_distinct_approval_notes.sql';for(const f of files.filter(f=>f!==newFile))await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await db.query('insert into auth.users values($1),($2)',[owner,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);const id=(await db.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria,status,pr_url) values ($1,'Studio','Game','https://example.invalid/a','https://example.invalid/b','Desc','puzzle','pr_open',$2) returning id`,[owner,url])).rows[0].id;
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);const sync=n=>db.query('select public.game9k_sync_submission_pr_with_note($1,$2,$3,$4,$5)',[id,url,'pr_merged',null,n]);await sync('Existing');await sync('Previously discarded');await db.exec('reset role');await db.exec(fs.readFileSync('supabase/migrations/'+newFile,'utf8'));await db.exec('set role authenticated');await sync('Existing');await sync('New note');const notes=(await db.query("select note from public.game9k_submission_history where event_type='approval_note' order by id")).rows.map(x=>x.note);assert.deepEqual(notes,['Existing','New note']);
 }finally{await db.close()}
});
