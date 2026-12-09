'use strict';
// Isolated PGlite/RLS + real Supabase request builders and adapters. The fetch
// transport below is an allowlisted simulator, not a running Supabase service.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {createClient}=require('@supabase/supabase-js');
const {changeInvitations}=require('../lib/family-invitation-actions');
const {previewInvitation,acceptInvitation}=require('../lib/family-accept-actions');
const {recommendGame}=require('../lib/family-recommend-actions');
const {dismissRecommendation}=require('../lib/family-dismiss-actions');
const {restoreSuppressedGame}=require('../lib/family-restore-actions');
const {removeRecommendation}=require('../lib/family-remove-actions');
const parent='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333';
const sig=()=>new AbortController().signal;
const voidFunctions=new Set(['game9k_recommend_game','game9k_dismiss_recommendation','game9k_restore_suppressed_game','game9k_remove_recommendation']);
const functions={
 game9k_create_family_invite:['p_role','p_confirm_sharing','p_expected_user_id','p_progress_epoch','p_invitation_version'],
 game9k_preview_family_invite:['p_code','p_expected_user_id','p_progress_epoch','p_invitation_version'],
 game9k_accept_family_invite:['p_code','p_expected_role','p_expected_nickname','p_confirm_sharing','p_expected_user_id','p_progress_epoch','p_expected_nickname_version','p_recipient_invitation_version'],
 game9k_recommend_game:['p_link_id','p_game_id','p_presentation','p_expected_user_id','p_progress_epoch','p_suggestion_version'],
 game9k_fence_family_suggestions:['p_link_id','p_expected_user_id','p_progress_epoch'],
 game9k_dismiss_recommendation:['p_id','p_expected_user_id','p_progress_epoch','p_dismiss_version'],
 game9k_fence_dismiss_recommendation:['p_id','p_expected_user_id','p_progress_epoch'],
 game9k_restore_suppressed_game:['p_game_id','p_expected_user_id','p_progress_epoch','p_suppression_version'],
 game9k_fence_suppressed_game:['p_game_id','p_expected_user_id','p_progress_epoch'],
 game9k_remove_recommendation:['p_id','p_expected_user_id','p_progress_epoch','p_removal_version'],
 game9k_fence_remove_recommendation:['p_id','p_expected_user_id','p_progress_epoch'],
};

test('isolated linked family recommendation lifecycle handles lost replies and scoped privacy',async()=>{
 const db=new PGlite(),lost=new Set(),seen=[];let hold=null,release=()=>{};
 const as=async id=>{await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};
 const select=async(id,sql,args=[])=>{await as(id);return (await db.query(sql,args)).rows};
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1),($2),($3)',[parent,player,outsider]);await db.exec("insert into public.game9k_progress_catalog(game_id) values('game1'),('game2')");
  for(const id of [parent,player,outsider]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  const makeClient=id=>createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=>`mock-${id}`,global:{fetch:async(url,opts)=>{
   const u=new URL(url),name=u.pathname.split('/').at(-1),keys=functions[name];assert.equal(u.origin,'https://project.invalid');assert.equal(u.pathname,`/rest/v1/rpc/${name}`);assert.equal(opts.method,'POST');assert.ok(keys,`unrecognized RPC ${name}`);
   assert.equal(new Headers(opts.headers).get('authorization'),`Bearer mock-${id}`);
   const body=JSON.parse(opts.body);assert.deepEqual(Object.keys(body).sort(),[...keys].sort());seen.push({id,name});
   const selectedHold=hold?.name===name?hold:null;
   try{if(selectedHold?.before){selectedHold.started();await selectedHold.gate;}await as(id);const placeholders=keys.map((_,i)=>`$${i+1}`).join(',');const query=name==='game9k_preview_family_invite'?`select * from public.${name}(${placeholders})`:`select public.${name}(${placeholders}) as value`;
    const rows=(await db.query(query,keys.map(k=>body[k]))).rows;const data=name==='game9k_preview_family_invite'?rows:rows[0].value;
    if(selectedHold&&!selectedHold.before){selectedHold.started();await selectedHold.gate;}
    selectedHold?.done?.();
    if(lost.delete(name))return Response.json({message:'simulated lost response'}, {status:503});
    // PostgREST represents SQL void with HTTP 204 and an empty body.
    return voidFunctions.has(name)?new Response(null,{status:204}):Response.json(data);
   }catch(error){return Response.json({message:'simulated SQL rejection'}, {status:400})}
  }}});
  const pc=makeClient(parent),cc=makeClient(player),wrong=makeClient(outsider);
  const profile=async id=>(await select(id,'select * from public.game9k_progress_profiles'))[0];
  let pp=await profile(parent),cp=await profile(player);
  const invitation=await changeInvitations(cc,{userId:player,epoch:cp.progress_epoch,version:cp.invitation_version},'create',true,sig(),'player');assert.equal(invitation.status,'created');
  const preview=await previewInvitation(pc,{userId:parent,epoch:pp.progress_epoch,version:pp.invitation_version,code:invitation.code},sig());
  const accepted=await acceptInvitation(pc,preview,true,sig());assert.equal(accepted.status,'accepted');const link=accepted.linkId;
  const snapshot=async gameId=>{const l=(await select(parent,'select id,suggestion_version from public.game9k_family_links where id=$1',[link]))[0];return {userId:parent,epoch:pp.progress_epoch,linkId:link,version:l.suggestion_version,gameId,presentation:'gentle'}};
  const original=await snapshot('game1');let started;const entered=new Promise(resolve=>started=resolve);const gate=new Promise(resolve=>release=resolve);hold={name:'game9k_recommend_game',started,gate};
  const abort=new AbortController(),pending=recommendGame(pc,original,true,abort.signal);await entered;abort.abort();let r=await pending;assert.equal(r.status,'unknown');
  assert.equal((await select(player,'select * from public.game9k_family_recommendations')).length,1); // committed, despite local abort
  hold=null;assert.equal((await r.reconcile(sig())).available,true);release();await new Promise(resolve=>setImmediate(resolve));
  let rows=await select(player,'select id,game_id,presentation from public.game9k_family_recommendations');assert.equal(rows.length,1);assert.equal(rows[0].presentation,'gentle');const first=rows[0].id;
  assert.equal((await select(outsider,'select * from public.game9k_family_recommendations')).length,0);assert.equal((await select(parent,'select * from public.game9k_family_suppressed_games')).length,0);
  cp=await profile(player);const dismissal={userId:player,epoch:cp.progress_epoch,recommendationId:first,version:cp.dismiss_version};
  // A request made with a different authenticated identity must not mutate.
  const wrongResult=await wrong.rpc('game9k_dismiss_recommendation',{p_id:first,p_expected_user_id:player,p_progress_epoch:cp.progress_epoch,p_dismiss_version:cp.dismiss_version}).abortSignal(sig());assert.ok(wrongResult.error);assert.equal((await select(player,'select * from public.game9k_family_recommendations')).length,1);
  lost.add('game9k_dismiss_recommendation');r=await dismissRecommendation(cc,dismissal,true,sig());assert.equal(r.status,'unknown');assert.equal((await r.reconcile(sig())).available,false);
  assert.equal((await select(parent,'select * from public.game9k_family_recommendations')).length,0);let blocked=(await select(player,'select game_id,suppression_version from public.game9k_family_suppressed_games'))[0];assert.equal(blocked.game_id,'game1');
  const staleAfterDismiss=await recommendGame(pc,original,true,sig());assert.equal(staleAfterDismiss.status,'unknown');assert.equal((await staleAfterDismiss.reconcile(sig())).status,'fenced');assert.equal((await select(player,'select * from public.game9k_family_recommendations')).length,0);
  lost.add('game9k_restore_suppressed_game');r=await restoreSuppressedGame(cc,{userId:player,epoch:cp.progress_epoch,gameId:blocked.game_id,version:blocked.suppression_version},true,sig());assert.equal(r.status,'unknown');assert.equal((await r.reconcile(sig())).suppressed,false);
  assert.equal((await select(player,'select * from public.game9k_family_suppressed_games')).length,0);
  // A request confirmed before dismissal still cannot silently reappear after restore.
  const staleAfterRestore=await recommendGame(pc,original,true,sig());assert.equal(staleAfterRestore.status,'unknown');assert.equal((await staleAfterRestore.reconcile(sig())).status,'fenced');assert.equal((await select(player,'select * from public.game9k_family_recommendations')).length,0);
  const fresh=await snapshot('game1');assert.equal((await recommendGame(pc,fresh,true,sig())).status,'confirmed');rows=await select(parent,'select id from public.game9k_family_recommendations');assert.equal(rows.length,1);assert.notEqual(rows[0].id,first);
  pp=await profile(parent);lost.add('game9k_remove_recommendation');r=await removeRecommendation(pc,{userId:parent,epoch:pp.progress_epoch,recommendationId:rows[0].id,version:pp.removal_version},true,sig());assert.equal(r.status,'unknown');assert.equal((await r.reconcile(sig())).available,false);
  assert.equal((await select(player,'select * from public.game9k_family_recommendations')).length,0);assert.equal((await select(player,'select * from public.game9k_family_suppressed_games')).length,0);
  assert.equal((await recommendGame(pc,await snapshot('game1'),true,sig())).status,'confirmed');
  // An aborted fence may execute after a newer successful fence and invalidate
  // a freshly observed link version. Local abort is not a server cancellation.
  r=await recommendGame(pc,original,true,sig());assert.equal(r.status,'unknown');
  let enteredFence,finishFence;const entered2=new Promise(resolve=>enteredFence=resolve),finished2=new Promise(resolve=>finishFence=resolve);
  const lateGate=new Promise(resolve=>release=resolve);hold={name:'game9k_fence_family_suggestions',before:true,started:enteredFence,gate:lateGate,done:finishFence};
  const fenceAbort=new AbortController(),late=r.reconcile(fenceAbort.signal);await entered2;fenceAbort.abort();assert.deepEqual(await late,{status:'unknown'});
  hold=null;assert.equal((await r.reconcile(sig())).status,'fenced');const v1=(await snapshot('game1')).version;
  release();await finished2;const v2=(await snapshot('game1')).version;assert.notEqual(v1,v2);
  assert.equal(seen.filter(x=>x.name==='game9k_recommend_game').length,6); // no adapter auto-retry
  assert.equal(lost.size,0);
 }finally{release();await db.close()}
});
