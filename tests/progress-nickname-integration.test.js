'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');const {createClient}=require('@supabase/supabase-js');
const {captureNicknameEdit,changeProgressNickname}=require('../lib/progress-nickname-actions');
const {changeInvitations}=require('../lib/family-invitation-actions');const {previewInvitation,acceptInvitation}=require('../lib/family-accept-actions');
const parent='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';const sig=()=>new AbortController().signal;
const funcs={
 game9k_create_family_invite:['p_role','p_confirm_sharing','p_expected_user_id','p_progress_epoch','p_invitation_version'],
 game9k_preview_family_invite:['p_code','p_expected_user_id','p_progress_epoch','p_invitation_version'],
 game9k_accept_family_invite:['p_code','p_expected_role','p_expected_nickname','p_confirm_sharing','p_expected_user_id','p_progress_epoch','p_expected_nickname_version','p_recipient_invitation_version'],
 game9k_set_progress_nickname:['p_nickname','p_expected_user_id','p_progress_epoch','p_nickname_revision'],
 game9k_fence_progress_nickname:['p_expected_user_id','p_progress_epoch'],
 game9k_fence_family_invites:['p_expected_user_id','p_progress_epoch'],
};
test('nickname change with lost response fences old edit and invalidates old invitation preview',async()=>{
 const db=new PGlite(),calls=[];let lose=false;
 const as=async id=>{await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};
 const profile=async id=>{await as(id);return (await db.query('select * from public.game9k_progress_profiles')).rows[0]};
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1),($2),($3)',[parent,player,other]);
  for(const id of [parent,player,other]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  const client=id=>createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=>`mock-${id}`,global:{fetch:async(url,opts)=>{
   const u=new URL(url),name=u.pathname.split('/').at(-1),keys=funcs[name];assert.ok(keys);assert.equal(u.origin,'https://project.invalid');assert.equal(u.pathname,`/rest/v1/rpc/${name}`);assert.equal(opts.method,'POST');assert.equal(new Headers(opts.headers).get('authorization'),`Bearer mock-${id}`);
   const body=JSON.parse(opts.body);assert.deepEqual(Object.keys(body).sort(),[...keys].sort());calls.push({id,name});
   try{await as(id);const placeholders=keys.map((_,i)=>`$${i+1}`).join(',');const table=['game9k_preview_family_invite','game9k_fence_progress_nickname'].includes(name);
    const rows=(await db.query(table?`select * from public.${name}(${placeholders})`:`select public.${name}(${placeholders}) value`,keys.map(k=>body[k]))).rows;
    if(name==='game9k_set_progress_nickname'&&lose){lose=false;return Response.json({message:'lost after commit'},{status:503})}
    return name==='game9k_set_progress_nickname'?new Response(null,{status:204}):Response.json(table?rows:rows[0].value);
   }catch{return Response.json({message:'SQL rejected'},{status:400})}
  }}});
  const pc=client(parent),cc=client(player),wrong=client(other);let pp=await profile(parent),cp=await profile(player);
  const invitation=await changeInvitations(pc,{userId:parent,epoch:pp.progress_epoch,version:pp.invitation_version},'create',true,sig(),'parent');assert.equal(invitation.status,'created');
  const before=await previewInvitation(cc,{userId:player,epoch:cp.progress_epoch,version:cp.invitation_version,code:invitation.code},sig());assert.equal(before.nickname,'Sample');
  const view=captureNicknameEdit({userId:parent,epoch:pp.progress_epoch,version:pp.nickname_revision});
  const wrongAttempt=await changeProgressNickname(wrong,view,'Wrong',true,sig());assert.equal(wrongAttempt.status,'unknown');assert.deepEqual(await wrongAttempt.reconcile(sig()),{status:'unknown'});assert.equal((await profile(parent)).nickname,'Sample');
  lose=true;const changed=await changeProgressNickname(pc,view,'  New name  ',true,sig());assert.equal(changed.status,'unknown');
  const observed=await changed.reconcile(sig());assert.equal(observed.status,'observed');assert.equal(observed.nickname,'New name');assert.notEqual(observed.version,view.version);
  const oldEdit=await changeProgressNickname(pc,view,'Outdated',true,sig());assert.equal(oldEdit.status,'unknown');assert.equal((await profile(parent)).nickname,'New name');
  const oldAccept=await acceptInvitation(cc,before,true,sig());assert.equal(oldAccept.status,'unknown');
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,0);
  // An unknown response requires fencing before a fresh preview/confirmation.
  assert.equal((await oldAccept.reconcile(sig())).status,'fenced');cp=await profile(player);
  const after=await previewInvitation(cc,{userId:player,epoch:cp.progress_epoch,version:cp.invitation_version,code:invitation.code},sig());assert.equal(after.nickname,'New name');assert.notEqual(after.nicknameVersion,before.nicknameVersion);
  assert.equal((await acceptInvitation(cc,after,true,sig())).status,'accepted');
  // A fence bound to the old opt-in cannot observe a subsequent profile.
  await as(parent);const off=(await db.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  await db.query('select public.game9k_disable_progress(auth.uid(),$1,$2)',[off.progress_epoch,off.consent_version]);
  await db.query("select public.game9k_enable_progress(true,'New session',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  assert.deepEqual(await oldEdit.reconcile(sig()),{status:'unknown'});assert.equal((await profile(parent)).nickname,'New session');
  assert.equal(calls.filter(c=>c.id===parent&&c.name==='game9k_set_progress_nickname').length,2);
 }finally{await db.close()}
});

test('aborted transport can settle after commit and an older fence can supersede a newer observation',{timeout:20000},async()=>{
 const db=new PGlite();const wait=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}};
 const editCommitted=wait(),editReply=wait(),fenceDispatched=wait(),fenceRelease=wait(),fenceFinished=wait();let editMode='delay',fenceMode='hold',edits=0;
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1)',[parent]);await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[parent]);
  await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const p=(await db.query('select progress_epoch,nickname_revision from public.game9k_progress_profiles')).rows[0];const v={userId:parent,epoch:p.progress_epoch,version:p.nickname_revision};
  const client=createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=>`mock-${parent}`,global:{fetch:async(url,opts)=>{
   const u=new URL(url),name=u.pathname.split('/').at(-1);assert.equal(u.origin,'https://project.invalid');assert.equal(u.pathname,`/rest/v1/rpc/${name}`);assert.equal(new Headers(opts.headers).get('authorization'),`Bearer mock-${parent}`);const body=JSON.parse(opts.body);
   try{
    if(name==='game9k_set_progress_nickname'){
     edits++;await db.query('select public.game9k_set_progress_nickname($1,$2,$3,$4)',[body.p_nickname,body.p_expected_user_id,body.p_progress_epoch,body.p_nickname_revision]);
     if(editMode==='delay'){editMode='normal';editCommitted.resolve();await editReply.promise}return new Response(null,{status:204});
    }
    if(name==='game9k_fence_progress_nickname'){
     if(fenceMode==='hold'){fenceMode='normal';fenceDispatched.resolve();await fenceRelease.promise;const rows=(await db.query('select * from public.game9k_fence_progress_nickname($1,$2)',[body.p_expected_user_id,body.p_progress_epoch])).rows;fenceFinished.resolve();return Response.json(rows)}
     return Response.json((await db.query('select * from public.game9k_fence_progress_nickname($1,$2)',[body.p_expected_user_id,body.p_progress_epoch])).rows);
    }
    throw Error('unexpected');
   }catch{return Response.json({message:'simulated failure'},{status:400})}
  }}});
  const ctrl=new AbortController(),pending=changeProgressNickname(client,v,'Committed',true,ctrl.signal);await editCommitted.promise;ctrl.abort();
  const unknown=await pending;assert.equal(unknown.status,'unknown');assert.equal(edits,1);assert.equal((await db.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,'Committed');editReply.resolve();
  // Simulated network holds the first fence before the DB receives it.
  const firstController=new AbortController(),first=unknown.reconcile(firstController.signal);await fenceDispatched.promise;firstController.abort();assert.deepEqual(await first,{status:'unknown'});
  const observed=await unknown.reconcile(sig());assert.equal(observed.status,'observed');assert.equal(observed.nickname,'Committed');
  fenceRelease.resolve();await fenceFinished.promise;
  const stale=await changeProgressNickname(client,{userId:parent,epoch:v.epoch,version:observed.version},'Should not apply',true,sig());assert.equal(stale.status,'unknown');assert.equal((await db.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,'Committed');
  assert.equal((await stale.reconcile(sig())).nickname,'Committed');assert.equal(edits,2);
 }finally{editReply.resolve();fenceRelease.resolve();await db.close()}
});
