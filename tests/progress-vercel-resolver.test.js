const {test}=require('node:test');
const assert=require('node:assert/strict');
const {resolveProgressDeployment}=require('../lib/progress-vercel-resolver');
const {syncProgressCatalog}=require('../lib/progress-catalog-sync');
const {webcrypto}=require('node:crypto');
const token='mock-read-only-token', sha='a'.repeat(40);
const project='prj_hZnPV1tZXSslH47FeBGAiuEqhzdG', team='team_qwBoqvYG76EyIovfuBjjcseT', hostname='game9k-play.vercel.app';
const alias={alias:hostname,projectId:project,deploymentId:'dpl_123',deployment:{id:'dpl_123'},deletedAt:null};
const deployment={id:'dpl_123',projectId:project,ownerId:team,readyState:'READY',readySubstate:'PROMOTED',target:'production',source:'git',deletedAt:null,aliasAssigned:true,aliasError:null,alias:[hostname],gitSource:{type:'github',ref:'main',repoId:1484901745,sha},meta:{githubHost:'github.com',githubCommitOrg:'khanhlegood2',githubCommitRepo:'giochi-playcombo',githubCommitRepoId:'1484901745',githubCommitRef:'main',githubCommitSha:sha}};
const expected={id:'dpl_123',projectId:project,alias:hostname,state:'READY',environment:'production',branch:'main',sha};
const mock=(a=alias,d=deployment)=>async(url,opts)=>{
 assert.equal(opts.redirect,'error'); assert.equal(opts.cache,'no-store');assert.ok(opts.signal);
 assert.equal(opts.headers.Authorization,`Bearer ${token}`);assert.equal(opts.method,'GET');
 if(url===`https://api.vercel.com/v4/aliases/${hostname}?teamId=${team}&projectId=${project}`) return Response.json(a);
 assert.equal(url,`https://api.vercel.com/v13/deployments/dpl_123?teamId=${team}&withGitRepoInfo=true`); return Response.json(d);
};
test('resolves current alias and verifies actual project, promoted deployment and immutable source',async()=>{
 assert.deepEqual(await resolveProgressDeployment({token,fetchImpl:mock()}),expected);
 for(const bad of ['',null,'a\nb','a b']) await assert.rejects(resolveProgressDeployment({token:bad,fetchImpl:mock()}),/Vercel verification unavailable/);
});
test('rejects wrong, redirected or missing aliases without requesting a deployment',async()=>{
 const bad=[{...alias,alias:'wrong.invalid'},{...alias,projectId:'prj_other'},{...alias,deploymentId:'../../x'}, {...alias,deletedAt:123},{...alias,redirect:'other.invalid'}, {...alias,microfrontends:{}},{...alias,deployment:{id:'dpl_other'}}];
 for(const a of bad) {
  let count=0; await assert.rejects(resolveProgressDeployment({token,fetchImpl:async()=>{count++;return Response.json(a)}}),/Vercel verification unavailable/); assert.equal(count,1);
 }
});
test('rejects unpromoted, wrong project, identity, branch or mismatched source SHA',async()=>{
 const cases=[{id:'dpl_other'},{projectId:'prj_other'},{ownerId:'team_other'},{readyState:'BUILDING'},{readySubstate:'STAGED'},{target:'preview'},{source:'cli'},{deletedAt:1},{aliasAssigned:false},{aliasError:{code:'failure'}},{alias:[]},{gitSource:{...deployment.gitSource,type:'gitlab'}},{gitSource:{...deployment.gitSource,ref:'dev'}},{gitSource:{...deployment.gitSource,repoId:123}},{gitSource:{...deployment.gitSource,sha:'A'.repeat(40)}},{meta:{...deployment.meta,githubCommitOrg:'other'}},{meta:{...deployment.meta,githubHost:'example.invalid'}},{meta:{...deployment.meta,githubCommitSha:'b'.repeat(40)}},{meta:{...deployment.meta,githubCommitRepoId:'123'}}];
 for(const patch of cases) await assert.rejects(resolveProgressDeployment({token,fetchImpl:mock(alias,{...deployment,...patch})}),/Vercel verification unavailable/);
});
test('read failures are bounded, fail closed and never surface token or response contents',async()=>{
 const cases=[
  async()=>{throw new Error(`Network error: ${token}`)},
  async()=>new Response(`failure ${token}`,{status:403,headers:{'content-type':'application/json'}}),
  async()=>new Response('{',{headers:{'content-type':'application/json'}}),
  async()=>new Response('{}',{headers:{'content-type':'text/html'}}),
  async()=>new Response('{}',{headers:{'content-type':'application/json','content-length':'1048577'}}),
  async()=>new Response('x'.repeat(1048577),{headers:{'content-type':'application/json'}}),
 ];
 for(const fetchImpl of cases) await assert.rejects(resolveProgressDeployment({token,fetchImpl}),error=>error.message==='Vercel verification unavailable' && !error.stack.includes(token));
});
test('a changed alias between observations cannot reach the snapshot writer',async()=>{
 const games=[{url:'https://example.invalid/game'}];let resolution=0, writes=0;
 const result=syncProgressCatalog({expected:{projectId:project,alias:hostname},cryptoApi:webcrypto,now:()=>new Date('2026-01-01T00:00:00Z'),
  resolveDeployment:async()=>{resolution++; return resolveProgressDeployment({token,fetchImpl:mock(resolution===1?alias:{...alias,redirect:'other.invalid'})})},
  fetchManifest:async()=>({deployment:{...deployment,id:'dpl_123',sha,branch:'main',environment:'production'},games}),fetchSourceCatalog:async()=>games,
  applySnapshot:async()=>{writes++;return true}});
 await assert.rejects(result,/Vercel verification unavailable/);assert.equal(writes,0);assert.equal(resolution,2);
});
