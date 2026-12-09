const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const id='11111111-1111-4111-8111-111111111111';
const env=name=>({SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'server-only'})[name];
const req=(data,auth='Bearer owner')=>new Request('https://edge.invalid',{method:'POST',headers:{authorization:auth,'content-type':'application/json'},body:JSON.stringify(data)});
const json=(data,status=200)=>Response.json(data,{status});
test('edge uses only canonical verification and stores server-derived results',async()=>{
  const {handle}=await import('../supabase/functions/check-publication/index.ts');
  const calls=[];
  const mock=async(url,opts)=>{calls.push({url,opts});if(url.startsWith('https://game9k-play.vercel.app/')) return json({verified:true,checkedAt:new Date().toISOString()});return json({verified:true,checked_at:new Date().toISOString()});};
  const res=await handle(req({id,verified:false}),env,mock);
  assert.equal(res.status,200);assert.equal((await res.json()).verified,true);
  assert.equal(calls.length,2);assert.equal(calls[0].opts.headers.authorization,'Bearer owner');
  assert.equal(JSON.parse(calls[1].opts.body).p_verified,true);assert.equal(calls[1].opts.headers.authorization,'Bearer server-only');
  assert.equal(calls[0].opts.redirect,'error'); assert.equal(calls[1].opts.redirect,'error');
  assert.equal((await handle(req({id},''),env,mock)).status,401);
  assert.equal((await handle(req({id:'../x'}),env,mock)).status,400);
  let writes=0;assert.equal((await handle(req({id}),env,async(url)=>{if(url.startsWith('https://db.invalid'))writes++;return json({},503)})).status,503);assert.equal(writes,0);
  assert.equal((await handle(req({id}),env,async(url)=>url.startsWith('https://db.invalid')?json({},500):json({verified:true,checkedAt:new Date().toISOString()}))).status,503);
});

test('only service role can write observations; owners see their own and old checks cannot overwrite newer ones',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
    for(const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
    const owner='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
    await db.query('insert into auth.users values ($1),($2)',[owner,other]);
    const studio=(await db.query("insert into public.game9k_studios(user_id,name,status,submitted_at,reviewed_at,reviewed_by) values ($1,'Test','approved',now(),now(),$1) returning id",[owner])).rows[0].id;
    const sub=(await db.query(`insert into public.game9k_submissions(studio_user_id,studio_id,titolo,url,img,"desc",categoria,status) values ($1,$2,'Test','https://example.invalid/game','https://example.invalid/img','Test','puzzle','pr_merged') returning id`,[owner,studio])).rows[0].id;
    await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
    await assert.rejects(db.query('select public.game9k_record_publication_observation($1,true,now())',[sub]));
    await assert.rejects(db.query('insert into public.game9k_publication_observations values ($1,true,now())',[sub]));
    await db.exec('reset role; set role service_role');
    await db.query("select public.game9k_record_publication_observation($1,true,now())",[sub]);
    await db.query("select public.game9k_record_publication_observation($1,false,now()-interval '1 minute')",[sub]);
    await db.exec('reset role; set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
    assert.equal((await db.query('select * from public.game9k_publication_observations')).rows[0].verified,true);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[other]);
    assert.equal((await db.query('select * from public.game9k_publication_observations')).rows.length,0);
  } finally {await db.close()}
});

test('an inconsistent production observation produces an error and never writes a negative result',async()=>{
  const {handle}=await import('../supabase/functions/check-publication/index.ts');
  const {verifyPublication}=require('../lib/publication-verification');
  const merge='a'.repeat(40),sha='b'.repeat(40),newSha='c'.repeat(40),submission={id,status:'pr_merged',titolo:'Test',desc:'Description',url:'https://example.invalid/game',img:'https://example.invalid/img',categoria:'puzzle'};
  const game={...submission,id:`studio-${id}`};let reads=0,writes=0;
  let mode='sha';
  const manifestFetch=async()=>{reads++;return Response.json({deployment:{id:mode==='id'&&reads===2?'dpl_another123':'dpl_fictional123',environment:'production',branch:'main',sha:mode==='sha'&&reads===2?newSha:sha},game})};
  const mock=async(url)=>{
    if(url.startsWith('https://game9k-play.vercel.app/')){try{return json(await verifyPublication(submission,async()=>({status:'pr_merged',mergeCommitSha:merge}),async()=> 'ahead',manifestFetch))}catch{return json({error:'Verification unavailable'},503)}}
    writes++;return json({verified:false,checked_at:new Date().toISOString()});
  };
  for(mode of ['sha','id']){reads=0;const result=await handle(req({id}),env,mock);assert.equal(result.status,503);assert.equal(reads,2);assert.equal(writes,0);}
});

test('late older positive verification does not overwrite newer negative observation',async()=>{
  const {handle}=await import('../supabase/functions/check-publication/index.ts');
  let release,started;const blocked=new Promise(r=>release=r),began=new Promise(r=>started=r);let current=null;const writes=[];
  const mock=async(url,opts)=>{
    if(url.startsWith('https://game9k-play.vercel.app/')){
      if(opts.headers.authorization==='Bearer older'){started();await blocked;return json({verified:true,checkedAt:new Date().toISOString()})}
      return json({verified:false});
    }
    const row=JSON.parse(opts.body);writes.push(row);
    if(!current || Date.parse(row.p_checked_at)>Date.parse(current.checked_at))current={verified:row.p_verified,checked_at:row.p_checked_at};
    return json(current);
  };
  const older=handle(req({id},'Bearer older'),env,mock);await began;await new Promise(r=>setTimeout(r,20));
  const newer=await handle(req({id},'Bearer newer'),env,mock);assert.equal((await newer.json()).verified,false);
  release();const oldResult=await older;assert.equal((await oldResult.json()).verified,false);
  assert.equal(writes.length,2);assert.equal(writes[0].p_verified,false);assert.equal(writes[1].p_verified,true);assert.ok(Date.parse(writes[0].p_checked_at)>Date.parse(writes[1].p_checked_at));
});

test('malformed production manifest cannot be persisted as a negative observation',async()=>{
 const {handle}=await import('../supabase/functions/check-publication/index.ts');const {verifyPublication}=require('../lib/publication-verification');
 const submission={id,status:'pr_merged',titolo:'Test',desc:'Description',url:'https://example.invalid/game',img:'https://example.invalid/img',categoria:'puzzle'};let writes=0;
 const mock=async(url)=>{if(url.startsWith('https://game9k-play.vercel.app/')){try{return json(await verifyPublication(submission,async()=>{throw Error('unexpected')},async()=>{throw Error('unexpected')},async()=>Response.json({})))}catch{return json({error:'Verification unavailable'},503)}}writes++;return json({});};
 const response=await handle(req({id}),env,mock);assert.equal(response.status,503);assert.equal(writes,0);
});
