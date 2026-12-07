const {test}=require('node:test');
const assert=require('node:assert/strict');
const {SAMPLE_GAMES,addSampleStart}=require('../lib/family-demo-plays');
test('sample starts count each of the three sample games once, without mutating prior state',()=>{
 const initial=[];let current=initial;
 for(const game of SAMPLE_GAMES){const previous=current;current=addSampleStart(current,game);assert.notEqual(current,previous);assert.equal(addSampleStart(current,game),current)}
 assert.deepEqual(initial,[]);assert.deepEqual(current,SAMPLE_GAMES);assert.equal(3+current.length,6);
 assert.equal(addSampleStart(current,'unknown'),current);assert.throws(()=>addSampleStart(['unknown'],'Merge Royal'),TypeError);assert.throws(()=>addSampleStart(['Merge Royal','Merge Royal'],'Falling Fruits'),TypeError);
});
