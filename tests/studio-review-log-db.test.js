'use strict';
// The studio review log has to record every profile change through the same
// paths the app uses, and must not leak moderation reasons to anyone but the
// owner and admins.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',admin='33333333-3333-4333-8333-333333333333';

async function freshDb(){
  const db=new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.query('insert into auth.users(id) values ($1),($2),($3)',[owner,other,admin]);
  for(const file of fs.readdirSync('supabase/migrations').sort()){
    await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  }
  return db;
}
const as=(db,id)=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
// Newest first, the order the UI reads.
const log=(db,id)=>db.query('select event_type,status,note,changed_fields,actor_id from public.game9k_studio_history where studio_id=$1 order by created_at, id',[id])
  .then((r)=>r.rows.map((row)=>({...row,actor_id:row.actor_id??null})));

test('every profile change is logged with its actor and outcome',{timeout:60000},async()=>{
  const db=await freshDb();
  try{
    await db.query('insert into public.game9k_admins(user_id) values ($1)',[admin]);
    await db.exec('set role authenticated');await as(db,owner);
    const id=(await db.query("select public.game9k_create_studio('Cyclone Studio','We make games',null) as id")).rows[0].id;
    assert.deepEqual(await log(db,id),[
      {event_type:'created',status:'draft',note:null,changed_fields:[],actor_id:owner},
    ]);

    // Submitting for review is a decision event, not a content edit.
    await db.query('select public.game9k_submit_studio_review()');
    let rows=await log(db,id);
    assert.deepEqual(rows.at(-1),{event_type:'submitted',status:'pending',note:null,changed_fields:[],actor_id:owner});

    // An edit records exactly the fields that changed.
    await db.query("select public.game9k_update_studio('Cyclone Studio','We make great games','https://cyclone.example')");
    rows=await log(db,id);
    assert.deepEqual(rows.at(-1),{event_type:'updated',status:'pending',note:null,changed_fields:['description','website'],actor_id:owner});

    // Saving without changing anything writes no row: the log is not a counter.
    const before=rows.length;
    await db.query("select public.game9k_update_studio('Cyclone Studio','We make great games','https://cyclone.example')");
    assert.equal((await log(db,id)).length,before);

    // Decisions carry the reason and the resulting status.
    await as(db,admin);
    await db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'approve',null]);
    await as(db,owner);
    // Editing approved content is itself the transition back to review, so one
    // event records both the changed fields and the new status.
    await db.query("select public.game9k_update_studio('Cyclone Studio 2','We make great games',null)");
    await as(db,admin);
    await db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'reject','Too vague']);
    await as(db,owner);
    rows=await log(db,id);
    assert.deepEqual(rows.slice(-3).map((r)=>[r.event_type,r.status,r.note,r.changed_fields]),[
      ['approved','approved',null,[]],
      ['submitted','pending',null,['name','website']],
      ['rejected','rejected','Too vague',[]],
    ]);
    // Suspension after re-approval is logged too; the edit already returned the
    // profile to review, so it only has to be approved.
    await db.query('select public.game9k_submit_studio_review()');
    await as(db,admin);
    await db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'approve',null]);
    await db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'suspend','Impersonation']);
    assert.deepEqual((await log(db,id)).at(-1),{event_type:'suspended',status:'suspended',note:'Impersonation',changed_fields:[],actor_id:admin});
  } finally{await db.close();}
});

test('the log follows row security and the admin summary reads it in one call',{timeout:60000},async()=>{
  const db=await freshDb();
  try{
    await db.query('insert into public.game9k_admins(user_id) values ($1)',[admin]);
    await db.exec('set role authenticated');await as(db,owner);
    const id=(await db.query("select public.game9k_create_studio('Cyclone Studio',null,null) as id")).rows[0].id;
    await db.query('select public.game9k_submit_studio_review()');
    await as(db,admin);await db.query('select public.game9k_review_studio($1,$2,$3,$4)',[id,admin,'reject','No website']);

    // The owner reads their own history, including the reason.
    await as(db,owner);
    assert.equal((await log(db,id)).at(-1).note,'No website');
    // Another studio sees nothing at all.
    await as(db,other);
    assert.deepEqual(await log(db,id),[]);
    // The summary RPC is admin-only, so an owner cannot use it as a shortcut.
    await assert.rejects(db.query('select * from public.game9k_studio_history_summary()'),/Not authorized/);
    await as(db,admin);
    assert.deepEqual((await db.query('select * from public.game9k_studio_history_summary()')).rows,[{
      studio_id:id,last_event:'rejected',last_status:'rejected',last_note:'No website',last_actor:admin,last_at:(await db.query('select max(created_at) as at from public.game9k_studio_history')).rows[0].at,events:3,
    }]);
    // Anonymous visitors cannot read the log: it is not granted to anon at all.
    await db.exec('set role anon');await as(db,null);
    await assert.rejects(db.query('select * from public.game9k_studio_history'),/(permission denied|denied)/i);
  } finally{await db.close();}
});
