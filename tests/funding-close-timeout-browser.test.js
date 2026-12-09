'use strict';
// Fictional intercepted data and requests; no production round is closed.
const {test}=require('node:test'),assert=require('node:assert/strict');const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',round='22222222-2222-4222-8222-222222222222';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('close waits are bounded and a previous session cannot update a later session',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,held,started;let sent=new Promise(resolve=>started=resolve);
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
   if(u.pathname==='/rest/v1/game9k_funding_rounds')return json([{id:round,studio_name:'Studio',game_title:'Game',version:'v1',description:'Sample',status:'open',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/rpc/game9k_close_funding_round'){writes++;held=route;started();return}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');async function signIn(){await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click()};await signIn();
  const card=page.locator('.funding-round'),close=card.getByRole('button',{name:'Đóng đăng ký quan tâm'});await close.waitFor();await page.clock.install();page.once('dialog',d=>d.accept());await close.click();await sent;assert.equal(writes,1);assert.equal(await close.isDisabled(),true);await page.clock.fastForward(20001);await card.getByText('Chưa xác định kết quả',{exact:false}).waitFor();assert.equal(await close.isEnabled(),true);await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},body:'null'}).catch(()=>{});assert.equal(await card.getByText('Chưa xác định kết quả',{exact:false}).count(),1);assert.equal(writes,1);
  // Explicit fictional second attempt; logout while it is held.
  sent=new Promise(resolve=>started=resolve);page.once('dialog',d=>d.accept());await close.click();await sent;assert.equal(writes,2);await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},body:'null'}).catch(()=>{});await signIn();await close.waitFor();assert.equal(await close.isEnabled(),true);assert.equal(await card.getByText('Đã gửi lệnh đóng.',{exact:false}).count(),0);assert.equal(await card.getByText('Chưa xác định kết quả',{exact:false}).count(),0);assert.equal(writes,2);
 }finally{await context?.close();await browser.close()}
});
