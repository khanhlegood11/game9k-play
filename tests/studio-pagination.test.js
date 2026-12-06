const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {pageSlice, prLabel, PAGE_SIZE} = require('../lib/studio-pagination');
test('pagination handles empty, boundaries, and shrinking lists', () => {
  const items = Array.from({length:17},(_,i)=>i+1);
  assert.equal(PAGE_SIZE,8);
  assert.deepEqual(pageSlice([], 5), {pages:1,current:1,items:[]});
  assert.deepEqual(pageSlice(items,1).items, items.slice(0,8));
  assert.deepEqual(pageSlice(items,2).items, items.slice(8,16));
  assert.deepEqual(pageSlice(items,99), {pages:3,current:3,items:[17]});
  assert.deepEqual(pageSlice(items.slice(0,2),3), {pages:1,current:1,items:[1,2]});
  assert.equal(pageSlice(items,-4).current,1);
});
test('PR links show only verified repository PR numbers', () => {
  assert.equal(prLabel('https://github.com/khanhlegood2/giochi-playcombo/pull/27'),'Xem PR #27');
  for (const value of [null,'','https://evil.example/pull/27','https://github.com/khanhlegood2/giochi-playcombo/pull/abc']) assert.equal(prLabel(value),'Xem PR');
});
test('studio, admin and funding lists use separate paginated lists', () => {
  const source=fs.readFileSync('app/components/studio-client.js','utf8');
  assert.equal((source.match(/<PaginatedList items=/g) || []).length,5);
  assert.ok(source.includes('prLabel(i.pr_url)'));
});
test('fetchAllPages requests successive stable batches and reports errors without partial data', async () => {
  const {fetchAllPages} = require('../lib/studio-pagination');
  const all = Array.from({length:1201},(_,i)=>i), ranges=[];
  const result=await fetchAllPages(async (start,end)=>{ranges.push([start,end]);return {data:all.slice(start,end+1),error:null};});
  assert.deepEqual(result.data, all);
  assert.deepEqual(ranges,[[0,499],[500,999],[1000,1499]]);
  const failure=await fetchAllPages(async (start)=>start ? {data:null,error:{message:'failure'}} : {data:[1,2],error:null},2);
  assert.equal(failure.data,null);
  assert.equal(failure.error.message,'failure');
});
