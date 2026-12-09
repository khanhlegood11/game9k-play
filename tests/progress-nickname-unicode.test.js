'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {PGlite}=require('@electric-sql/pglite');
const {normalizeProgressNickname:normal}=require('../lib/progress-nickname');
const {changeProgressNickname}=require('../lib/progress-nickname-actions');const {changeProgressConsent}=require('../lib/progress-consent-actions');const {previewInvitation,acceptInvitation}=require('../lib/family-accept-actions');
const user='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',version='33333333-3333-4333-8333-333333333333',code='a'.repeat(64);const sig=()=>new AbortController().signal;
const disallowed=[0x61c,0x200e,0x200f,0x2028,0x2029,0x202a,0x202b,0x202c,0x202d,0x202e,0x2066,0x2067,0x2068,0x2069];
test('nickname rule rejects hidden directional controls and preserves ordinary multilingual names',()=>{
 for(const ch of disallowed)assert.equal(normal('A'+String.fromCodePoint(ch)+'B'),null,`U+${ch.toString(16)}`);
 for(const name of ['العربية','اسم عربي','עברית','Việt Nam','東京','👩‍👩‍👧‍👦','A\u200cB'])assert.equal(normal(name),name);
 assert.equal(normal(' 🐱 '),'🐱');assert.equal(normal('🐱'.repeat(40)),'🐱'.repeat(40));assert.equal(normal('🐱'.repeat(41)),null);assert.equal(normal('\ud800'),null);
});
test('consent, nickname and invitation adapters reject hidden controls before dispatch or display',async()=>{
 let calls=0;const client={rpc:()=>{calls++;return {abortSignal:async()=>({data:null})}}},context={beginConsentChange(){throw Error('must not start')}};
 const view={userId:user,epoch,version},invite={...view,code,role:'parent',nicknameVersion:version};
 for(const ch of disallowed){const name='A'+String.fromCodePoint(ch)+'B';
  await assert.rejects(changeProgressNickname(client,view,name,true,sig()),/Nickname unavailable/);
  await assert.rejects(changeProgressConsent({client,context,view:{...view,epoch:null},action:'enable',ageConfirmed:true,nickname:name,confirmed:true,signal:sig()}),/Consent unavailable/);
  await assert.rejects(acceptInvitation(client,{...invite,nickname:name},true,sig()),/Invitation unavailable/);
  const incoming={rpc:()=>({abortSignal:async()=>({data:[{creator_role:'parent',creator_nickname:name,creator_nickname_version:version,expires_at:'2030-01-01T00:00:00Z'}]})})};
  await assert.rejects(previewInvitation(incoming,{...view,code},sig()),/Invitation unavailable/);
 }
 assert.equal(calls,0);
 const arabic='علي';let sent;const ok={rpc:(name,args)=>({abortSignal:async()=>{sent={name,args};return {data:null}}})};
 const fakeContext={beginConsentChange:()=>()=>{}};
 assert.equal((await changeProgressConsent({client:ok,context:fakeContext,view:{...view,epoch:null},action:'enable',ageConfirmed:true,nickname:arabic,confirmed:true,signal:sig()})).status,'applied');assert.equal(sent.args.p_nickname,arabic);
 const preview={rpc:()=>({abortSignal:async()=>({data:[{creator_role:'parent',creator_nickname:arabic,creator_nickname_version:version,expires_at:'2030-01-01T00:00:00Z'}]})})};
 assert.equal((await previewInvitation(preview,{...view,code},sig())).nickname,arabic);
});
test('draft SQL independently rejects directional controls for creation, edit and direct writes',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1)',[user]);await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  const consent=(await db.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  for(const ch of disallowed)await assert.rejects(db.query('select public.game9k_enable_progress(true,$1,auth.uid(),$2)',['X'+String.fromCodePoint(ch)+'Y',consent.consent_version]),/Invalid nickname/);
  await db.query('select public.game9k_enable_progress(true,$1,auth.uid(),$2)',['علي',consent.consent_version]);const profile=(await db.query('select progress_epoch,nickname_revision from public.game9k_progress_profiles')).rows[0];
  for(const ch of disallowed)await assert.rejects(db.query('select public.game9k_set_progress_nickname($1,auth.uid(),$2,$3)',['X'+String.fromCodePoint(ch)+'Y',profile.progress_epoch,profile.nickname_revision]),/Invalid nickname/);
  assert.equal((await db.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,'علي');
  await db.exec('reset role');await assert.rejects(db.query('update public.game9k_progress_profiles set nickname=$1 where user_id=$2',['X\u202eY',user]),/check constraint/);
  await db.exec('set role authenticated');await db.query('select public.game9k_set_progress_nickname($1,auth.uid(),$2,$3)',['עברית',profile.progress_epoch,profile.nickname_revision]);assert.equal((await db.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,'עברית');
 }finally{await db.close()}
});
