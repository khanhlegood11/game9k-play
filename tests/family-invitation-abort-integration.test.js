'use strict';
// Actual Supabase request builders; simulated transport and isolated SQL only.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {PGlite}=require('@electric-sql/pglite');const {createClient}=require('@supabase/supabase-js');
const {changeInvitations}=require('../lib/family-invitation-actions');const {previewInvitation,acceptInvitation}=require('../lib/family-accept-actions');
const parent='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222',sig=()=>new AbortController().signal;
const defer=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}};
const funcs={game9k_create_family_invite:['p_role','p_confirm_sharing','p_expected_user_id','p_progress_epoch','p_invitation_version'],game9k_preview_family_invite:['p_code','p_expected_user_id','p_progress_epoch','p_invitation_version'],game9k_accept_family_invite:['p_code','p_expected_role','p_expected_nickname','p_confirm_sharing','p_expected_user_id','p_progress_epoch','p_expected_nickname_version','p_recipient_invitation_version'],game9k_cancel_family_invites:['p_expected_user_id','p_progress_epoch','p_invitation_version'],game9k_fence_family_invites:['p_expected_user_id','p_progress_epoch']};
test('aborted create, acceptance and cancellation can commit; fences reveal only limited state',{timeout:20000},async()=>{
 const db=new PGlite(),started={},gates={},seen=[];let heldCode;
 for(const n of ['game9k_create_family_invite','game9k_accept_family_invite','game9k_cancel_family_invites']){started[n]=defer();gates[n]=defer()}
 const hold=new Set(Object.keys(started));
 const as=async id=>{await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};
 const profile=async id=>{await as(id);return (await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0]};
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1),($2)',[parent,player]);
  for(const id of [parent,player]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  const client=id=>createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=>`mock-${id}`,global:{fetch:async(url,opts)=>{
   const u=new URL(url),name=u.pathname.split('/').at(-1),keys=funcs[name];assert.ok(keys);assert.equal(u.origin,'https://project.invalid');assert.equal(u.pathname,`/rest/v1/rpc/${name}`);assert.equal(new Headers(opts.headers).get('authorization'),`Bearer mock-${id}`);
   const body=JSON.parse(opts.body);assert.deepEqual(Object.keys(body).sort(),[...keys].sort());seen.push(name);
   try{await as(id);const placeholders=keys.map((_,i)=>`$${i+1}`).join(',');const table=name==='game9k_preview_family_invite';const rows=(await db.query(table?`select * from public.${name}(${placeholders})`:`select public.${name}(${placeholders}) value`,keys.map(k=>body[k]))).rows;
    const value=table?rows:rows[0].value;
    if(hold.delete(name)){if(name==='game9k_create_family_invite')heldCode=value;started[name].resolve();await gates[name].promise}
    return name==='game9k_cancel_family_invites'?new Response(null,{status:204}):Response.json(value);
   }catch{return Response.json({message:'simulated SQL failure'},{status:400})}
  }}});
  const pc=client(parent),cc=client(player);let pp=await profile(parent),cp=await profile(player);
  const c1=new AbortController(),pending=changeInvitations(pc,{userId:parent,epoch:pp.progress_epoch,version:pp.invitation_version},'create',true,c1.signal,'parent');
  await started.game9k_create_family_invite.promise;c1.abort();const created=await pending;assert.equal(created.status,'unknown');assert.equal('code' in created,false);
  assert.deepEqual(await created.reconcile(sig()),{status:'observed',userId:parent,pendingCount:1});gates.game9k_create_family_invite.resolve();
  // The bearer here is exposed only to the test transport; the adapter could
  // not recover it after abort. A count alone cannot prove which invite exists.
  const preview=await previewInvitation(cc,{userId:player,epoch:cp.progress_epoch,version:cp.invitation_version,code:heldCode},sig());
  const c2=new AbortController(),pendingAccept=acceptInvitation(cc,preview,true,c2.signal);await started.game9k_accept_family_invite.promise;c2.abort();const accepted=await pendingAccept;
  assert.equal(accepted.status,'unknown');assert.equal('linkId' in accepted,false);assert.deepEqual(await accepted.reconcile(sig()),{status:'fenced',userId:player});gates.game9k_accept_family_invite.resolve();
  await as(player);assert.equal((await db.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,1);
  pp=await profile(parent);const again=await changeInvitations(pc,{userId:parent,epoch:pp.progress_epoch,version:pp.invitation_version},'create',true,sig(),'parent');assert.equal(again.status,'created');
  pp=await profile(parent);const c3=new AbortController(),pendingCancel=changeInvitations(pc,{userId:parent,epoch:pp.progress_epoch,version:pp.invitation_version},'cancel',true,c3.signal);await started.game9k_cancel_family_invites.promise;c3.abort();
  const cancelled=await pendingCancel;assert.equal(cancelled.status,'unknown');assert.deepEqual(await cancelled.reconcile(sig()),{status:'observed',userId:parent,pendingCount:0});gates.game9k_cancel_family_invites.resolve();
  assert.equal(seen.filter(x=>x==='game9k_create_family_invite').length,2);assert.equal(seen.filter(x=>x==='game9k_accept_family_invite').length,1);assert.equal(seen.filter(x=>x==='game9k_cancel_family_invites').length,1);
 }finally{for(const gate of Object.values(gates))gate.resolve();await db.close()}
});
