'use strict';
// Optional local-only browser test; fictional in-memory transport, no external traffic.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_INVITE_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
test('fictional invitation preview suppresses old account replies and lifecycle hides it',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.ok(origin.port);assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext();const external=[];await context.route('**/*',route=>{if(new URL(route.request().url()).origin===origin.origin)return route.continue();external.push(route.request().url());return route.abort()});
  const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/family-invite-demo/');await page.getByRole('heading',{name:'Xem trước lời mời gia đình'}).waitFor();
  await page.getByLabel('Giữ phản hồi mẫu').check();await page.getByRole('button',{name:'Xem lời mời mẫu'}).click();await page.getByText('Đang chờ phản hồi mẫu…').waitFor();
  await page.getByRole('button',{name:/Đổi tài khoản giả/}).click();await page.getByRole('button',{name:'Trả phản hồi mẫu'}).click();await page.getByText('Không có bản xem trước.').waitFor();assert.equal(await page.getByText('Phụ huynh mẫu').count(),0);
  await page.getByLabel('Giữ phản hồi mẫu').uncheck();await page.getByRole('button',{name:'Xem lời mời mẫu'}).click();await page.getByText('Phụ huynh mẫu').waitFor();
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));await page.getByText('Không có bản xem trước.').waitFor();await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));assert.equal(await page.getByText('Phụ huynh mẫu').count(),0);
  await page.getByRole('button',{name:'Xem lời mời mẫu'}).click();await page.getByText('Phụ huynh mẫu').waitFor();const confirm=page.getByRole('button',{name:'Xác nhận liên kết mẫu'});assert.equal(await confirm.isDisabled(),true);await page.getByLabel('Tôi hiểu và đồng ý thử liên kết mẫu').check();await confirm.click();await page.getByText('Đã xác nhận liên kết mẫu. Không có dữ liệu thật được thay đổi.').waitFor();
  await page.getByRole('button',{name:'Xem lời mời mẫu'}).click();await page.getByText('Phụ huynh mẫu').waitFor();await page.getByLabel('Giữ phản hồi mẫu').check();await page.getByLabel('Tôi hiểu và đồng ý thử liên kết mẫu').check();await confirm.click();await page.getByText('Đang chờ phản hồi mẫu…').waitFor();await page.getByRole('button',{name:/Đổi tài khoản giả/}).click();await page.getByRole('button',{name:'Trả phản hồi mẫu'}).click();await page.getByText('Không rõ kết quả mẫu; đừng tự động gửi lại.').waitFor();assert.equal(await page.getByText('Đã xác nhận liên kết mẫu. Không có dữ liệu thật được thay đổi.').count(),0);assert.deepEqual(external,[]);
 }finally{await context?.close();await browser.close()}
});
