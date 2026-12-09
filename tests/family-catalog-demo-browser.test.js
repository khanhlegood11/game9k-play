'use strict';
// Optional local-only fictional demo; intercept all external requests.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_INVITE_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
test('sample suggestions can be removed only after confirmation and stale prompts do not apply',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.ok(origin.port);assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext();const external=[];await context.route('**/*',route=>{if(new URL(route.request().url()).origin===origin.origin)return route.continue();external.push(route.request().url());return route.abort()});
  const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/family-catalog-demo/');await page.getByRole('heading',{name:'Danh sách đã duyệt mẫu'}).waitFor();
  await page.getByRole('button',{name:'Xem trước gợi ý: Game mẫu 01'}).click();await page.getByRole('heading',{name:'Xác nhận gợi ý mẫu'}).waitFor();await page.getByRole('button',{name:'Xác nhận',exact:true}).click();await page.getByText('Đã ghi gợi ý mẫu trong trang này.').waitFor();
  const remove=page.getByRole('button',{name:'Xóa gợi ý mẫu: Game mẫu 01'});await remove.click();const heading=page.getByRole('heading',{name:'Xác nhận xóa gợi ý mẫu'});await heading.waitFor();assert.equal(await heading.evaluate(el=>el===document.activeElement),true);await page.getByRole('button',{name:'Hủy',exact:true}).click();assert.equal(await remove.evaluate(el=>el===document.activeElement),true);assert.equal(await remove.count(),1);
  await remove.click();await page.getByRole('button',{name:'Thu hồi duyệt mẫu game 01'}).click();await page.getByRole('button',{name:'Xác nhận',exact:true}).click();await page.getByText('Trạng thái đã đổi; hãy chọn lại.').waitFor();assert.equal(await remove.count(),0);
  await page.getByRole('button',{name:'Khôi phục duyệt mẫu game 01'}).click();await page.getByRole('button',{name:'Xem trước gợi ý: Game mẫu 01'}).click();await page.getByRole('button',{name:'Xác nhận',exact:true}).click();await remove.click();await page.getByRole('button',{name:'Xác nhận',exact:true}).click();await page.getByText('Đã xóa gợi ý mẫu trong trang này.').waitFor();assert.equal(await remove.count(),0);assert.equal(await page.getByRole('heading',{name:'Các gợi ý mẫu'}).evaluate(el=>el===document.activeElement),true);assert.deepEqual(external,[]);
 }finally{await context?.close();await browser.close()}
});
