'use strict';
// Optional local browser test; Supabase calls are fully intercepted.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('same-item verification and reconciliation cannot overlap in one component',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext();let checks=0,reconciles=0,held,start;const began=new Promise(r=>{start=r});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const u=new URL(route.request().url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token'){const user={id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user}})}
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,body:'false'});
   if(u.pathname==='/rest/v1/game9k_submissions')return route.fulfill({status:200,headers,json:[{id:'a-item',studio_name:'Studio A',titolo:'Game A',url:'https://example.invalid/game',img:'https://example.invalid/img',desc:'Test',categoria:'puzzle',status:'pr_merged',created_at:'2026-01-01T00:00:00Z'}]});
   if(u.pathname==='/functions/v1/check-publication'){checks++;held=route;start();return}
   if(u.pathname==='/functions/v1/reconcile-submission'){reconciles++;return route.fulfill({status:200,headers,json:{status:'pr_merged'}})}
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,body:'[]'});return route.fulfill({status:404,headers,body:'{}'});
  });
  const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.getByRole('heading',{name:'Game A'}).waitFor();await page.waitForFunction(()=>!document.querySelector('.publication-check button')?.disabled);
  await page.evaluate(()=>{const p=document.querySelector('.publication-check button'),r=document.querySelector('.reconciliation-check button');p.click();r.click();p.click()});await began;const check=page.locator('.publication-check button'),reconcile=page.locator('.reconciliation-check button');assert.equal(await check.isDisabled(),true);assert.equal(await reconcile.isDisabled(),true);assert.equal(checks,1);assert.equal(reconciles,0);
  await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:{verified:true,checkedAt:'2026-01-01T00:00:00Z'}});await page.getByText('Đã xác nhận có trên production lúc',{exact:false}).waitFor();await reconcile.click();await page.getByText('Đã đối soát trạng thái từ GitHub.').waitFor();assert.equal(checks,1);assert.equal(reconciles,1);
 }finally{await context?.close();await browser.close()}
});
