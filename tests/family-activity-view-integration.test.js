const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {createFamilyActivityView}=require('../lib/family-activity-view');
const parent='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222';

test('isolated view revalidates player sharing after an undelivered update',async()=>{
 const db=new PGlite();let view;const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[parent,player]);await db.exec("insert into public.game9k_progress_catalog(game_id) values('game1');set role authenticated");
  for(const id of [parent,player]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(player);const playerEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await db.query("select public.game9k_record_play_start('game1',$1,auth.uid())",[playerEpoch]);
  const code=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles)) code",[playerEpoch])).rows[0].code;
  await as(parent);const parentEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const link=(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),$2,(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) id",[code,parentEpoch])).rows[0].id;
  const share=(await db.query('select activity_sharing_version from public.game9k_family_links where id=$1',[link])).rows[0].activity_sharing_version;
  const client={from:()=>({select:()=>({eq:(_,id)=>({maybeSingle:()=>({abortSignal:async()=>{try{return {data:(await db.query('select id,parent_id,activity_sharing_enabled,activity_sharing_version from public.game9k_family_links where id=$1',[id])).rows[0]||null,error:null}}catch(error){return {data:null,error}}}})})})}),rpc:(_,p)=>({abortSignal:async()=>{try{return {data:(await db.query('select public.game9k_read_family_activity($1,$2,$3,$4) value',[p.p_link_id,p.p_expected_user_id,p.p_progress_epoch,p.p_sharing_version])).rows[0].value,error:null}}catch(error){return {data:null,error}}}})};
  let time=0,fire;const context={getContext:()=>({enabled:true,userId:parent,epoch:parentEpoch,revision:1}),subscribe:()=>()=>{}};
  view=createFamilyActivityView({client,context,subscribeLink:()=>()=>{},now:()=>time,setTimer:fn=>{fire=fn;return 1},clearTimer:()=>{},leaseMs:1000});
  assert.equal(view.selectLink(link),true);assert.equal(await view.refresh(),true);assert.equal(view.getSnapshot().points,'1');
  await as(player);await db.query('select public.game9k_set_family_activity_sharing($1,auth.uid(),$2,$3,false)',[link,playerEpoch,share]);
  await as(parent);assert.equal(view.getSnapshot().status,'ok'); // notification was deliberately not delivered
  time=1000;assert.equal(view.getSnapshot().status,'hidden');fire();assert.equal(view.selectLink(link),true);assert.equal(await view.refresh(),false);assert.equal(view.getSnapshot().status,'hidden');
 }finally{view?.dispose();await db.close()}
});
