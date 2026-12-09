'use strict';
// Development-only demo, fictional state; all external traffic is blocked.
const {test}=require('node:test'),assert=require('node:assert/strict'),copy=require('../data/family-demo-translations.json');
const endpoint=process.env.FAMILY_TEST_INVITE_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
for(const lang of ['vi','en','ar'])test(`${lang} sample progress requires a fresh age declaration after switching roles`,{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.ok(origin.port);assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext({viewport:{width:390,height:844}});const external=[];await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():(external.push(route.request().url()),route.abort()));
  const page=await context.newPage();await page.addInitScript(value=>localStorage.setItem('playcombo-language',value),lang);await page.goto(origin.origin+'/family-demo/');const t=copy[lang];await page.getByRole('heading',{name:t[97]}).waitFor();
  await page.getByRole('button',{name:t[99],exact:true}).click();await page.getByRole('heading',{name:t[100]}).waitFor();await page.getByRole('button',{name:t[99],exact:true}).click();await page.getByRole('heading',{name:t[102]}).waitFor();
  const age=page.getByLabel(t[104]),enable=page.getByRole('button',{name:t[105]});assert.equal(await enable.isDisabled(),true);await age.check();assert.equal(await enable.isEnabled(),true);await page.getByRole('button',{name:t[5],exact:true}).click();assert.equal(await age.count(),0);await page.getByRole('button',{name:t[4],exact:true}).click();assert.equal(await age.isChecked(),false);assert.equal(await enable.isDisabled(),true);
  await age.check();await enable.click();await page.getByText(t[106],{exact:false}).first().waitFor();assert.equal(await page.getByRole('heading',{name:t[102]}).count(),0);assert.deepEqual(external,[]);
 }finally{await context?.close();await browser.close()}
});
