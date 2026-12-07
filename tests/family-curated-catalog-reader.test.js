'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {readCuratedFamilyCatalog}=require('../lib/family-curated-catalog-reader');
const user='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',link='33333333-3333-4333-8333-333333333333',version='44444444-4444-4444-8444-444444444444',review='55555555-5555-4555-8555-555555555555';
const row=id=>({game_id:id,curation_epoch:version,review_revision:review,catalog_sha:'a'.repeat(40)});
function setup(data){
 let context={enabled:true,userId:user,epoch,revision:1},auth,linkFn,catalog,stops=0,calls=0;
 const client={rpc:(name,args)=>({abortSignal:async signal=>{calls++;assert.equal(name,'game9k_family_curated_catalog');assert.equal(args.p_link_id,link);return typeof data==='function'?data(signal):{data,error:null}}})};
 const params={client,linkId:link,getContext:()=>context,subscribe:fn=>{auth=fn;return()=>stops++},subscribeLink:fn=>{linkFn=fn;return()=>stops++},subscribeCatalog:fn=>{catalog=fn;return()=>stops++}};
 return {params,emit:{auth:()=>auth(),link:()=>linkFn(),catalog:()=>catalog()},setContext:v=>context=v,get stops(){return stops},get calls(){return calls}};
}
test('reader validates, scopes and freezes a page; a full page provides only a tentative cursor',async()=>{
 const f=setup(Array.from({length:8},(_,i)=>row(`game${i}`)));const r=await readCuratedFamilyCatalog(f.params);
 assert.equal(r.status,'ok');assert.equal(r.userId,user);assert.equal(r.epoch,epoch);assert.equal(r.linkId,link);assert.deepEqual(r.nextCursor,{afterGameId:'game7',curationEpoch:version});assert.ok(Object.isFrozen(r.nextCursor));assert.equal(r.items.length,8);assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.items)&&Object.isFrozen(r.items[0]));assert.equal(f.stops,3);
 const short=await readCuratedFamilyCatalog(setup([row('game1')]).params);assert.equal(short.nextCursor,null);
});
test('malformed, unbounded, unordered, extra-field and cross-epoch responses fail closed',async()=>{
 const bad=[null,{},Array(9).fill(row('x')),[row('x'),row('x')],[row('z'),row('a')],[{...row('x'),private:'x'}],[row('x'),{...row('y'),curation_epoch:epoch}],[row('x'),{...row('y'),catalog_sha:'b'.repeat(40)}],[{...row('https://x')}],[{...row('x'),review_revision:'bad'}]];
 for(const data of bad)assert.deepEqual(await readCuratedFamilyCatalog(setup(data).params),{status:'unavailable'});
 const mismatch=setup([row('b')]);assert.deepEqual(await readCuratedFamilyCatalog({...mismatch.params,cursor:{afterGameId:'a',curationEpoch:epoch}}),{status:'unavailable'});
 const f=setup([row('a')]);assert.deepEqual(await readCuratedFamilyCatalog({...f.params,cursor:{afterGameId:'a',curationEpoch:version}}),{status:'unavailable'});assert.deepEqual(await readCuratedFamilyCatalog({...f.params,cursor:{afterGameId:'https://x',curationEpoch:version}}),{status:'unavailable'});
});
test('auth, link and catalog invalidation stop waits without transport cooperation', {timeout:5000},async()=>{
 for(const name of ['auth','link','catalog']){let reject,started;const entered=new Promise(r=>started=r);const f=setup(()=>{started();return new Promise((_,r)=>reject=r)});const pending=readCuratedFamilyCatalog(f.params);await entered;f.emit[name]();assert.deepEqual(await pending,{status:'cancelled'});assert.equal(f.stops,3);reject(Error('private'));await new Promise(r=>setImmediate(r));assert.equal(f.calls,1)}
});
test('stale context and failed subscriptions never dispatch or reveal data',async()=>{
 const f=setup([row('x')]);f.params.subscribeCatalog=fn=>{f.setContext({enabled:true,userId:user,epoch,revision:2});return ()=>{}};assert.deepEqual(await readCuratedFamilyCatalog(f.params),{status:'cancelled'});assert.equal(f.calls,0);
 const broken=setup([row('x')]);broken.params.subscribeCatalog=()=>{throw Error('private')};assert.deepEqual(await readCuratedFamilyCatalog(broken.params),{status:'unavailable'});assert.equal(broken.stops,2);
 const c=setup([row('x')]);c.params.subscribeLink=fn=>{fn();return ()=>{}};assert.deepEqual(await readCuratedFamilyCatalog(c.params),{status:'cancelled'});assert.equal(c.calls,0);
});
test('a cursor is captured before asynchronous work and an empty final page is valid',async()=>{
 const cursor={afterGameId:'game7',curationEpoch:version};let resolve,captured;const f=setup([]);f.params.client={rpc:(name,args)=>({abortSignal:()=>{captured=args;return new Promise(r=>resolve=r)}})};
 const pending=readCuratedFamilyCatalog({...f.params,cursor});await new Promise(r=>setImmediate(r));cursor.afterGameId='changed';cursor.curationEpoch=epoch;assert.equal(captured.p_after_game_id,'game7');assert.equal(captured.p_expected_catalog_epoch,version);
 resolve({data:[]});const page=await pending;assert.equal(page.status,'ok');assert.deepEqual(page.items,[]);assert.equal(page.catalogEpoch,version);assert.equal(page.nextCursor,null);
});
