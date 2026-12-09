'use strict';
// Real PostgreSQL/RLS behaviour for the studio directory and the publishing gate.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',admin='33333333-3333-4333-8333-333333333333';

async function freshDb() {
  const db=new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.query('insert into auth.users(id) values ($1),($2),($3)',[owner,other,admin]);
  return db;
}
const as=(db,id)=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
async function applyMigrations(db,until) {
  const files=fs.readdirSync('supabase/migrations').sort();
  for(const file of files){await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));if(file===until)break;}
}
const submission=`insert into public.game9k_submissions(studio_user_id,studio_id,titolo,url,img,"desc",categoria) values ($1,$2,'Game','https://example.invalid/game','https://example.invalid/img','Description','puzzle')`;
const legacySubmission=`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values ($1,'Unverified Studio','Game','https://example.invalid/game','https://example.invalid/img','Description','puzzle')`;

test('a studio profile is created, reviewed by an admin and gates publishing', {timeout:30000}, async()=>{
  const db=await freshDb();
  try{
    await applyMigrations(db);
    await db.query('insert into public.game9k_admins(user_id) values ($1)',[admin]);
    await db.exec('set role authenticated');await as(db,owner);
    // No profile: the database, not the UI, refuses the game.
    await assert.rejects(db.query(submission,[owner,null]),/not approved/);
    const id=(await db.query("select public.game9k_create_studio('  Cyclone Studio  ','We make games','https://cyclone.example') as id")).rows[0].id;
    const row=(await db.query('select name,description,website,status from public.game9k_studios where id=$1',[id])).rows[0];
    assert.deepEqual(row,{name:'Cyclone Studio',description:'We make games',website:'https://cyclone.example',status:'draft'});
    // Still blocked while the profile is only a draft.
    await assert.rejects(db.query(submission,[owner,id]),/not approved/);
    await assert.rejects(db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'approve',null]));
    await db.query('select public.game9k_submit_studio_review()');
    assert.equal((await db.query('select status from public.game9k_studios where id=$1',[id])).rows[0].status,'pending');
    // A studio cannot approve itself, and the admin decision is what unblocks it.
    await assert.rejects(db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,owner,'approve',null]),/Not authorized/);
    await as(db,admin);
    await db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'approve',null]);
    await as(db,owner);
    await db.query(submission,[owner,id]);
    assert.equal((await db.query('select count(*) as n from public.game9k_submissions')).rows[0].n,1);
  } finally {await db.close()}
});

test('review decisions, suspension and the published directory follow row security', {timeout:30000}, async()=>{
  const db=await freshDb();
  try{
    await applyMigrations(db);
    await db.query('insert into public.game9k_admins(user_id) values ($1)',[admin]);
    await db.exec('set role authenticated');await as(db,owner);
    const id=(await db.query("select public.game9k_create_studio('Cyclone Studio','We make games',null) as id")).rows[0].id;
    await db.query('select public.game9k_submit_studio_review()');
    await as(db,admin);
    await assert.rejects(db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'reject','  ']),/Reason required/);
    await db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'approve',null]);
    assert.deepEqual((await db.query('select status,rejection_reason,reviewed_by from public.game9k_studios where id=$1',[id])).rows[0],{status:'approved',rejection_reason:null,reviewed_by:admin});
    // Other studios see the approved profile, anonymous visitors only its public columns.
    await as(db,other);
    assert.equal((await db.query('select id,name,status from public.game9k_studios')).rows.length,1);
    await db.exec('reset role; set role anon');
    const publicRow=(await db.query('select id,name,description,website,status,created_at from public.game9k_studios')).rows;
    assert.equal(publicRow.length,1);assert.equal(publicRow[0].name,'Cyclone Studio');
    await assert.rejects(db.query('select user_id from public.game9k_studios'));
    await assert.rejects(db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'suspend','x']));
    // The owner can publish once approved.
    await db.exec('reset role; set role authenticated');await as(db,owner);
    await db.query(submission,[owner,id]);
    // Suspension blocks new games without touching existing ones.
    await as(db,admin);
    await db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'suspend','Repeated rule violations']);
    assert.equal((await db.query('select status,rejection_reason from public.game9k_studios where id=$1',[id])).rows[0].rejection_reason,'Repeated rule violations');
    await as(db,owner);
    await assert.rejects(db.query(submission,[owner,id]),/not approved/);
    await assert.rejects(db.query("select public.game9k_update_studio('Renamed',null,null)"),/suspended/);
    assert.equal((await db.query('select count(*) as n from public.game9k_submissions')).rows[0].n,1);
    await db.exec('reset role; set role anon');
    assert.equal((await db.query('select id,name from public.game9k_studios')).rows.length,0,'a suspended studio leaves the public directory');
  } finally {await db.close()}
});

test('profile edits re-enter review and keep submission labels in step', {timeout:30000}, async()=>{
  const db=await freshDb();
  try{
    await applyMigrations(db);
    await db.query('insert into public.game9k_admins(user_id) values ($1)',[admin]);
    await db.exec('set role authenticated');await as(db,owner);
    const id=(await db.query("select public.game9k_create_studio('Cyclone Studio','We make games',null) as id")).rows[0].id;
    await db.query('select public.game9k_submit_studio_review()');
    await as(db,admin);await db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'approve',null]);
    await as(db,owner);await db.query(submission,[owner,id]);
    // One profile per account, and names are unique regardless of case.
    await assert.rejects(db.query("select public.game9k_create_studio('Second',null,null)"),/already exists/);
    await as(db,other);
    await assert.rejects(db.query("select public.game9k_create_studio('  cyclone studio ',null,null)"));
    await as(db,owner);
    // An edit keeps the old labels until it is approved, then renames them.
    await db.query("select public.game9k_update_studio('Cyclone Interactive','Now bigger','https://cyclone.example')");
    assert.equal((await db.query('select studio_name from public.game9k_submissions')).rows[0].studio_name,'Cyclone Interactive');
    // Editing approved content is a new review round: the change is not
    // approved by the approval of the text it replaced.
    assert.deepEqual((await db.query('select status,reviewed_at,reviewed_by,submitted_at is not null as submitted from public.game9k_studios where id=$1',[id])).rows[0],
      {status:'pending',reviewed_at:null,reviewed_by:null,submitted:true});
    await assert.rejects(db.query(submission,[owner,id]),/not approved/,'an edited profile cannot publish until it is approved again');
    // Editing cannot inject a non-HTTPS or credential-bearing link.
    await assert.rejects(db.query("select public.game9k_update_studio('Cyclone Interactive',null,'http://insecure.example')"),/Invalid website/);
    await assert.rejects(db.query("select public.game9k_update_studio('Cyclone Interactive',null,'https://user:pass@example.invalid')"));
    await assert.rejects(db.query("select public.game9k_update_studio('Cyclone Interactive',null,'https://example.invalid/@evil')"),/Invalid website/,'the credential marker is rejected even when it parses as a path');
    // The database trigger rewrites a stale label on any later write.
    await db.exec('reset role');
    await db.query("update public.game9k_submissions set studio_name='Tampered'");
    assert.equal((await db.query('select studio_name from public.game9k_submissions')).rows[0].studio_name,'Tampered','a plain update without studio_id is left alone');
    await db.query('update public.game9k_submissions set studio_id=$1',[id]);
    assert.equal((await db.query('select studio_name from public.game9k_submissions')).rows[0].studio_name,'Cyclone Interactive');
  } finally {await db.close()}
});

test('legacy submissions get an unapproved profile instead of an automatic approval', {timeout:30000}, async()=>{
  const db=await freshDb();
  try{
    // Apply everything except the new migration, then replay a legacy insert.
    await applyMigrations(db,'20261211000000_funding_interest_close_fence.sql');
    await db.exec('set role authenticated');await as(db,owner);
    await db.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values ($1,'Legacy Studio','Old game','https://example.invalid/g','https://example.invalid/i','Description','puzzle')`,[owner]);
    await db.exec('reset role');
    await db.exec(fs.readFileSync('supabase/migrations/20261212000000_studio_directory.sql','utf8'));
    const studio=(await db.query('select user_id,name,status,description from public.game9k_studios')).rows[0];
    assert.deepEqual(studio,{user_id:owner,name:'Legacy Studio',status:'draft',description:''});
    const linked=(await db.query('select studio_name,studio_id is not null as linked from public.game9k_submissions')).rows[0];
    assert.deepEqual(linked,{studio_name:'Legacy Studio',linked:true});
    await db.exec('set role authenticated');await as(db,owner);
    await assert.rejects(db.query(submission,[owner,(await db.query('select id from public.game9k_studios')).rows[0].id]),/not approved/);
  } finally {await db.close()}
});

test('the fixture bypass is limited to the service role', {timeout:30000}, async()=>{
  const db=await freshDb();
  try{
    await applyMigrations(db);
    await db.query('insert into public.game9k_admins(user_id) values ($1)',[admin]);
    await db.exec('set role authenticated');await as(db,owner);
    await assert.rejects(db.query(submission,[owner,null]),/not approved/);
    // The API role cannot even execute the fixture helper.
    await assert.rejects(db.query('select public.game9k_bypass_studio_gate(true)'),/permission denied|Not authorized/);
    await db.exec('reset role; set role service_role');
    await db.query('select public.game9k_bypass_studio_gate(true)');
    await db.exec('reset role; set role authenticated');await as(db,owner);
    // The fixture setting lets this session pass the gate for its own inserts.
    await db.query(legacySubmission,[owner]);
    await db.exec('reset role; set role service_role');
    await db.query('select public.game9k_bypass_studio_gate(false)');
    await db.exec('reset role; set role authenticated');await as(db,owner);
    await assert.rejects(db.query(legacySubmission,[owner]),/not approved/);
  } finally {await db.close()}
});
