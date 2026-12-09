const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {previewInvitation,acceptInvitation}=require('../lib/family-accept-actions');
const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333',version='44444444-4444-4444-8444-444444444444',nickVersion='55555555-5555-4555-8555-555555555555',link='66666666-6666-4666-8666-666666666666',code='a'.repeat(64);
const signal=()=>new AbortController().signal;
const preview={creator_role:'parent',creator_nickname:'Sample',creator_nickname_version:nickVersion,expires_at:'2030-01-01T00:00:00Z'};
function mock(results,calls=[]){return {rpc:(name,args)=>({abortSignal:async signal=>{calls.push({name,args,signal});return results.shift()}})}}

test('preview captures account and invitation fields before confirmation',async()=>{
 const calls=[],client=mock([{data:[preview],error:null}],calls);
 const view=await previewInvitation(client,{userId:user,epoch,version,code},signal());assert.ok(Object.isFrozen(view));
 assert.deepEqual(view,{userId:user,epoch,version,code,role:'parent',nickname:'Sample',nicknameVersion:nickVersion,expiresAt:preview.expires_at});
 assert.deepEqual(calls[0].args,{p_code:code,p_expected_user_id:user,p_progress_epoch:epoch,p_invitation_version:version});
 for(const data of [null,[],[{}],[{...preview,expires_at:'invalid'}],[{...preview,creator_nickname_version:'invalid'}],[preview,preview]]) await assert.rejects(previewInvitation(mock([{data,error:null}]),{userId:user,epoch,version,code},signal()));
});
test('accept requires confirmation and passes captured values without re-previewing',async()=>{
 const calls=[],view={userId:user,epoch,version,code,role:'parent',nickname:'Sample',nicknameVersion:nickVersion,expiresAt:preview.expires_at},client=mock([{data:link,error:null}],calls);
 await assert.rejects(acceptInvitation(client,view,false,signal()));assert.equal(calls.length,0);
 assert.deepEqual(await acceptInvitation(client,view,true,signal()),{status:'accepted',userId:user,linkId:link});
 assert.deepEqual(calls[0].args,{p_code:code,p_expected_role:'parent',p_expected_nickname:'Sample',p_confirm_sharing:true,p_expected_user_id:user,p_progress_epoch:epoch,p_expected_nickname_version:nickVersion,p_recipient_invitation_version:version});
});
test('unknown acceptance fences before link refresh without leaking code or claiming success',async()=>{
 const calls=[],client=mock([{data:null,error:{message:'secret'}},{data:null,error:{message:'offline'}},{data:0,error:null}],calls);
 const result=await acceptInvitation(client,{userId:user,epoch,version,code,role:'parent',nickname:'Sample',nicknameVersion:nickVersion},true,signal());
 assert.equal(result.status,'unknown');assert.equal('code' in result,false);
 assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
 assert.deepEqual(await result.reconcile(signal()),{status:'fenced',userId:user});assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
 assert.deepEqual(calls.map(x=>x.name),['game9k_accept_family_invite','game9k_fence_family_invites','game9k_fence_family_invites']);
});
test('response lost after acceptance can be fenced against isolated SQL',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[user,other]);await db.exec('set role authenticated');
  for(const id of [user,other]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(other);const actualCode=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code")).rows[0].code;
  await as(user);const profile=(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  const client={rpc:(name,p)=>({abortSignal:async()=>{try{
   if(name==='game9k_preview_family_invite'){const rows=(await db.query('select * from public.game9k_preview_family_invite($1,$2,$3,$4)',[p.p_code,p.p_expected_user_id,p.p_progress_epoch,p.p_invitation_version])).rows;return {data:rows.map(r=>({...r,expires_at:new Date(r.expires_at).toISOString()})),error:null}}
   if(name==='game9k_accept_family_invite'){await db.query('select public.game9k_accept_family_invite($1,$2,$3,$4,$5,$6,$7,$8)',[p.p_code,p.p_expected_role,p.p_expected_nickname,p.p_confirm_sharing,p.p_expected_user_id,p.p_progress_epoch,p.p_expected_nickname_version,p.p_recipient_invitation_version]);return {data:null,error:{message:'lost'}}}
   if(name==='game9k_fence_family_invites')return {data:(await db.query('select public.game9k_fence_family_invites($1,$2) value',[p.p_expected_user_id,p.p_progress_epoch])).rows[0].value,error:null};
   throw Error('unexpected RPC');
  }catch(error){return {data:null,error}}}})};
  const view=await previewInvitation(client,{userId:user,epoch:profile.progress_epoch,version:profile.invitation_version,code:actualCode},signal());
  const result=await acceptInvitation(client,view,true,signal());assert.equal(result.status,'unknown');assert.deepEqual(await result.reconcile(signal()),{status:'fenced',userId:user});
  assert.equal((await db.query('select * from public.game9k_family_links')).rows.length,1);
  await assert.rejects(db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,$2,$3,$4,$5)",[actualCode,user,profile.progress_epoch,view.nicknameVersion,profile.invitation_version]),/Invalid invitation/);
 }finally{await db.close()}
});
test('real Supabase RPC builder previews using mocked transport',async()=>{
 const {createClient}=require('@supabase/supabase-js');const seen=[];
 const client=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-user-jwt',global:{fetch:async(url,opts)=>{seen.push({url:String(url),body:JSON.parse(opts.body)});return Response.json([preview])}}});
 assert.equal((await previewInvitation(client,{userId:user,epoch,version,code},signal())).nickname,'Sample');assert.equal(seen[0].url,'https://project.invalid/rest/v1/rpc/game9k_preview_family_invite');assert.deepEqual(seen[0].body,{p_code:code,p_expected_user_id:user,p_progress_epoch:epoch,p_invitation_version:version});
});

test('aborted or overlapping calls remain unknown and retain captured account',async()=>{
 let finish;const pendingRpc=new Promise(r=>{finish=r});const controller=new AbortController();
 const client={rpc:()=>({abortSignal:()=>pendingRpc})};const view={userId:user,epoch,version,code,role:'parent',nickname:'Sample',nicknameVersion:nickVersion};
 const pending=acceptInvitation(client,view,true,controller.signal);view.userId=other;controller.abort();finish({data:link,error:null});
 const result=await pending;assert.equal(result.status,'unknown');assert.equal(result.userId,user);
 let resolve,count=0;const wait=new Promise(r=>{resolve=r});const second={rpc:name=>({abortSignal:async()=>{count++;return name==='game9k_accept_family_invite'?{data:null,error:{message:'timeout'}}:wait}})};
 const uncertain=await acceptInvitation(second,{userId:user,epoch,version,code,role:'parent',nickname:'Sample',nicknameVersion:nickVersion},true,signal());
 const first=uncertain.reconcile(signal());assert.deepEqual(await uncertain.reconcile(signal()),{status:'unknown'});assert.equal(count,2);
 resolve({data:0,error:null});assert.deepEqual(await first,{status:'fenced',userId:user});
});

test('preview SQL binds account, progress epoch and invitation version before revealing nickname',async()=>{
 const db=new PGlite(), third='77777777-7777-4777-8777-777777777777';const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values ($1),($2),($3)',[user,other,third]);await db.exec('set role authenticated');
  const enable=async()=>db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  for(const uid of [user,other,third]){await as(uid);await enable()}
  await as(other);const invitation=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code")).rows[0].code;
  await as(user);const before=(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  const read=(expected,profile)=>db.query('select * from public.game9k_preview_family_invite($1,$2,$3,$4)',[invitation,expected,profile.progress_epoch,profile.invitation_version]);
  assert.equal((await read(user,before)).rows[0].creator_nickname,'Sample');
  await as(third);await assert.rejects(read(user,before),/Invalid invitation/);await assert.rejects(read(third,before),/Invalid invitation/);
  await as(user);await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))");
  await assert.rejects(read(user,before),/Invalid invitation/);const changed=(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];assert.equal((await read(user,changed)).rows.length,1);
  await db.query('select public.game9k_disable_progress(auth.uid(),$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[changed.progress_epoch]);await enable();await assert.rejects(read(user,changed),/Invalid invitation/);
  const renewed=(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];assert.equal((await read(user,renewed)).rows.length,1);
 }finally{await db.close()}
});

test('guarded preview fences a lost acceptance against isolated draft SQL',async()=>{
 const {createFamilyInvitationPreviewView}=require('../lib/family-invitation-preview-view');const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);let v;
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values ($1),($2)',[user,other]);await db.exec('set role authenticated');
  for(const id of [user,other]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(other);const actualCode=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code")).rows[0].code;
  await as(user);const profile=(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  const context={getContext:()=>({enabled:true,userId:user,epoch:profile.progress_epoch,revision:1}),subscribe:()=>()=>{}};
  const client={from:()=>({select:()=>({eq:()=>({maybeSingle:()=>({abortSignal:async()=>({data:{user_id:user,...(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0]}})})})})}),rpc:(name,p)=>({abortSignal:async()=>{try{
   if(name==='game9k_preview_family_invite'){const rows=(await db.query('select * from public.game9k_preview_family_invite($1,$2,$3,$4)',[p.p_code,p.p_expected_user_id,p.p_progress_epoch,p.p_invitation_version])).rows;return {data:rows.map(row=>({...row,expires_at:new Date(row.expires_at).toISOString()}))}}
   if(name==='game9k_accept_family_invite'){await db.query('select public.game9k_accept_family_invite($1,$2,$3,$4,$5,$6,$7,$8)',[p.p_code,p.p_expected_role,p.p_expected_nickname,p.p_confirm_sharing,p.p_expected_user_id,p.p_progress_epoch,p.p_expected_nickname_version,p.p_recipient_invitation_version]);return {error:{message:'reply lost'}}}
   if(name==='game9k_fence_family_invites')return {data:(await db.query('select public.game9k_fence_family_invites($1,$2) v',[p.p_expected_user_id,p.p_progress_epoch])).rows[0].v};
   throw Error('unexpected');
  }catch(error){return {error}}}})};
  v=createFamilyInvitationPreviewView({client,context});assert.equal(await v.preview(actualCode),true);assert.deepEqual(await v.confirm(true),{status:'unknown'});assert.equal(v.hasUnknown(),true);assert.equal(await v.preview(actualCode),false);
  assert.deepEqual(await v.reconcile(true),{status:'fenced'});assert.equal(v.hasUnknown(),false);assert.equal((await db.query('select * from public.game9k_family_links')).rows.length,1);
 }finally{v?.dispose();await db.close()}
});

test('a player-created draft invitation requires parent confirmation and cannot be reused',async()=>{
 const db=new PGlite(),as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[user,other]);await db.exec('set role authenticated');
  for(const id of [user,other]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(other);const invite=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code")).rows[0].code;
  await as(user);const p=(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  const preview=(await db.query('select * from public.game9k_preview_family_invite($1,$2,$3,$4)',[invite,user,p.progress_epoch,p.invitation_version])).rows[0];assert.equal(preview.creator_role,'player');assert.equal((await db.query('select * from public.game9k_family_links')).rows.length,0);
  const args=[invite,'player',preview.creator_nickname,false,user,p.progress_epoch,preview.creator_nickname_version,p.invitation_version];
  await assert.rejects(db.query('select public.game9k_accept_family_invite($1,$2,$3,$4,$5,$6,$7,$8)',args),/Invalid invitation/);assert.equal((await db.query('select * from public.game9k_family_links')).rows.length,0);
  args[3]=true;await db.query('select public.game9k_accept_family_invite($1,$2,$3,$4,$5,$6,$7,$8)',args);
  const links=(await db.query('select parent_id,player_id from public.game9k_family_links')).rows;assert.equal(links.length,1);assert.equal(links[0].parent_id,user);assert.equal(links[0].player_id,other);
  await assert.rejects(db.query('select public.game9k_accept_family_invite($1,$2,$3,$4,$5,$6,$7,$8)',args),/Invalid invitation/);
 }finally{await db.close()}
});

test('invitation expiration requires a real, timezone-qualified timestamp',async()=>{
 for(const expires_at of ['2030-02-30T00:00:00Z','2100-02-29T00:00:00Z','2030-01-01','2030-01-01T00:00:00','2030-01-01T24:00:00Z','2030-01-01T00:00:00-00:00','2030-01-01T00:00:00.1234567Z','2030-13-01T00:00:00Z']){
  await assert.rejects(previewInvitation(mock([{data:[{...preview,expires_at}],error:null}]),{userId:user,epoch,version,code},signal()),/Invitation unavailable/);
 }
 for(const expires_at of ['2032-02-29T00:00:00Z','2030-01-01T00:00:00.123456+07:00','2030-01-01T00:00:00+00:00']){
  assert.equal((await previewInvitation(mock([{data:[{...preview,expires_at}],error:null}]),{userId:user,epoch,version,code},signal())).expiresAt,expires_at);
 }
});
