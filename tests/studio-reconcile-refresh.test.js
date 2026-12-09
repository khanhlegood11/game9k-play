'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{hasMatchingSubmission,retainUnconfirmed,recordUnconfirmed}=require('../lib/studio-reconcile-refresh');
test('unconfirmed status survives failures, mismatches, missing and duplicate items',()=>{
 const a={id:'a',status:'pr_merged'},b={id:'b',status:'pr_closed'},warnings=[a,b];
 for(const rows of [null,undefined,[],[{id:'a',status:'pr_open'}],[a,a]])assert.deepEqual(retainUnconfirmed(warnings,rows),warnings);
 assert.equal(hasMatchingSubmission([a,a],'a','pr_merged'),false);assert.deepEqual(retainUnconfirmed(warnings,[a]),[b]);assert.deepEqual(retainUnconfirmed(warnings,[a,b]),[]);
 assert.deepEqual(recordUnconfirmed(warnings,'a','pr_closed'),[b,{id:'a',status:'pr_closed'}]);assert.deepEqual(warnings,[a,b]);
});
