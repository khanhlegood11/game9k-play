const {test}=require('node:test');
const assert=require('node:assert/strict');
const {SAMPLE_MILESTONES,getSampleMilestoneProgress:get}=require('../lib/family-demo-milestones');

test('sample participation milestones have explicit boundaries and no rewards',()=>{
 assert.deepEqual(SAMPLE_MILESTONES,[4,10,25,50]);assert.ok(Object.isFrozen(SAMPLE_MILESTONES));
 for(const [points,achieved,next] of [[0,null,4],[3,null,4],[4,4,10],[9,4,10],[10,10,25],[24,10,25],[25,25,50],[49,25,50],[50,50,null],[Number.MAX_SAFE_INTEGER,50,null]]){
  const value=get(points);assert.deepEqual(value,{achieved,next});assert.ok(Object.isFrozen(value));
 }
});
test('sample milestones reject non-integer, negative, untrusted and imprecise values',()=>{
 for(const value of [-1,0.5,NaN,Infinity,'4',null,undefined,1n,Number.MAX_SAFE_INTEGER+1]) assert.throws(()=>get(value),RangeError);
});
