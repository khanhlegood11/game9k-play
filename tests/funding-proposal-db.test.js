'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',admin='33333333-3333-4333-8333-333333333333';
test('funding proposals are owner-private and become public only after authenticated admin approval', {timeout:30000}, async()=>{
 const db=new PGlite(),as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await db.query('insert into auth.users(id) values ($1),($2),($3)',[owner,other,admin]);await db.query('insert into public.game9k_admins(user_id) values ($1)',[admin]);
  const game=(await db.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values($1,'Sample Studio','Example Game','https://example.invalid/game','https://example.invalid/image','Game description','puzzle') returning id`,[owner])).rows[0].id;
  await db.exec('set role authenticated');await as(other);await assert.rejects(db.query('select public.game9k_submit_funding_proposal($1,$2,$3,$4)',[game,other,'1.0','description']));await assert.rejects(db.query('select public.game9k_submit_funding_proposal($1,$2,$3,$4)',[game,owner,'1.0','description']));
  await as(owner);await assert.rejects(db.query('select public.game9k_submit_funding_proposal($1,$2,$3,$4)',[game,owner,'  ','description']));
  const proposal=(await db.query('select public.game9k_submit_funding_proposal($1,$2,$3,$4) id',[game,owner,' 1.0 ',' Funding description '])).rows[0].id;
  await assert.rejects(db.query('select public.game9k_submit_funding_proposal($1,$2,$3,$4)',[game,owner,'1.0','duplicate']));
  assert.equal((await db.query('select status from public.game9k_funding_proposals')).rows[0].status,'pending');assert.equal((await db.query('select * from public.game9k_funding_rounds')).rows.length,0);
  await assert.rejects(db.query('select public.game9k_review_funding_proposal($1,$2,true,null)',[proposal,owner]));await assert.rejects(db.query("update public.game9k_funding_proposals set status='approved'"));
  await as(other);assert.equal((await db.query('select * from public.game9k_funding_proposals')).rows.length,0);
  await db.exec('reset role; set role anon');await assert.rejects(db.query('select * from public.game9k_funding_proposals'));assert.equal((await db.query('select * from public.game9k_funding_rounds')).rows.length,0);
  await db.exec('reset role; set role authenticated');await as(admin);await assert.rejects(db.query('select public.game9k_review_funding_proposal($1,$2,false,$3)',[proposal,admin,' ']));
  await db.query('select public.game9k_review_funding_proposal($1,$2,true,null)',[proposal,admin]);await assert.rejects(db.query('select public.game9k_review_funding_proposal($1,$2,true,null)',[proposal,admin]));
  const row=(await db.query('select * from public.game9k_funding_proposals where id=$1',[proposal])).rows[0];assert.equal(row.status,'approved');assert.equal(row.reviewed_by,admin);assert.ok(row.round_id);
  await db.exec('reset role; set role anon');const round=(await db.query('select * from public.game9k_funding_rounds')).rows;assert.equal(round.length,1);assert.deepEqual([round[0].studio_name,round[0].game_title,round[0].version,round[0].description,round[0].status],['Sample Studio','Example Game','1.0','Funding description','open']);
  await db.exec('reset role; set role authenticated');await as(owner);const next=(await db.query('select public.game9k_submit_funding_proposal($1,$2,$3,$4) id',[game,owner,'2.0','Second version'])).rows[0].id;
  await as(admin);await db.query('select public.game9k_review_funding_proposal($1,$2,false,$3)',[next,admin,'Needs clarification']);await as(owner);const rejected=(await db.query('select status,rejection_reason from public.game9k_funding_proposals where id=$1',[next])).rows[0];assert.deepEqual(rejected,{status:'rejected',rejection_reason:'Needs clarification'});assert.ok((await db.query('select public.game9k_submit_funding_proposal($1,$2,$3,$4) id',[game,owner,'2.0','Revised'])).rows[0].id);
 }finally{await db.close()}
});

test('funding proposal copy covers all site languages and interest remains nonfinancial',()=>{
 const content=require('../data/funding-proposal-translations.json'),langs=require('../data/studio-translations.json');assert.deepEqual(Object.keys(content).sort(),Object.keys(langs).sort());for(const labels of Object.values(content))assert.equal(labels.length,28);for(const labels of Object.values(content))for(const value of labels)assert.ok(typeof value==='string'&&value.trim());
 const component=fs.readFileSync('app/components/funding-proposals.js','utf8'),root=fs.readFileSync('app/components/studio-client.js','utf8');assert.match(component,/pageSlice\(visibleRows,page\)/);assert.match(component,/p_expected_user_id:user.id/);assert.match(component,/p_expected_admin_id:user.id/);assert.match(root,/admin=\{true\}/);assert.match(root,/admin=\{false\}/);
});

test('only the expected admin can close an open round; existing interest is retained', {timeout:30000},async()=>{
 const db=new PGlite(),as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await db.query('insert into auth.users(id) values($1),($2),($3)',[owner,other,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);
  const round=(await db.query("insert into public.game9k_funding_rounds(studio_name,game_title,version,description,status) values('Studio','Game','v1','Description','open') returning id")).rows[0].id;
  await db.exec('set role authenticated');await as(owner);await db.query("insert into public.game9k_funding_interest(round_id,user_id,contact) values($1,$2,'test@example.invalid')",[round,owner]);
  await assert.rejects(db.query('select public.game9k_close_funding_round($1,$2)',[round,owner]));await assert.rejects(db.query('select public.game9k_close_funding_round($1,$2)',[round,admin]));
  await as(admin);await assert.rejects(db.query('select public.game9k_close_funding_round($1,$2)',[round,other]));await db.query('select public.game9k_close_funding_round($1,$2)',[round,admin]);await assert.rejects(db.query('select public.game9k_close_funding_round($1,$2)',[round,admin]));
  await as(other);await assert.rejects(db.query("insert into public.game9k_funding_interest(round_id,user_id,contact) values($1,$2,'test@example.invalid')",[round,other]));
  await as(owner);assert.equal((await db.query('select count(*) n from public.game9k_funding_interest')).rows[0].n,1);
  await db.exec('reset role;set role anon');assert.equal((await db.query('select status from public.game9k_funding_rounds where id=$1',[round])).rows[0].status,'closed');await assert.rejects(db.query('select public.game9k_close_funding_round($1,$2)',[round,admin]));
 }finally{await db.close()}
});

test('funding close prompts cover all supported languages',()=>{
 const copy=require('../data/funding-close-translations.json'),langs=require('../data/studio-translations.json');assert.deepEqual(Object.keys(copy).sort(),Object.keys(langs).sort());for(const values of Object.values(copy)){assert.equal(values.length,4);assert.ok(values.every(x=>typeof x==='string'&&x.trim()));assert.ok(values[1].includes('{game}')&&values[1].includes('{version}'))}
});
