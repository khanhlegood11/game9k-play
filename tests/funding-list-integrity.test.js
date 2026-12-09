'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');const {validateFundingList:v}=require('../lib/funding-list-integrity');
test('funding lists reject detectable duplicate or malformed IDs without passing partial rows',()=>{
 const good={data:[{id:'a'},{id:'b'}],error:null},empty={data:[],error:null},err={data:null,error:{message:'read error'}};
 assert.equal(v(good),good);assert.equal(v(empty),empty);assert.equal(v(err),err);
 for(const input of [null,{}, {data:null}, {data:[null]},{data:[{}]},{data:[{id:''}]},{data:[{id:2}]},{data:[{id:'a'},{id:'a'}]}]){const r=v(input);assert.equal(r.data,null);assert.ok(r.error)}
});
