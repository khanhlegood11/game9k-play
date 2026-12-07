'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');const {createCuratedCatalogView}=require('../lib/family-curated-catalog-view');
const user='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',link='33333333-3333-4333-8333-333333333333',curation='44444444-4444-4444-8444-444444444444',rev='55555555-5555-4555-8555-555555555555',sha='a'.repeat(40);
const row=i=>({game_id:`game${String(i).padStart(2,'0')}`,curation_epoch:curation,review_revision:rev,catalog_sha:sha});
function fixture(fetch){let context={enabled:true,userId:user,epoch,revision:0},callbacks=[],stops=0,calls=[];const sub=fn=>{callbacks.push(fn);return()=>stops++};const client={rpc:(name,args)=>({abortSignal:signal=>{calls.push(args);return fetch(args,signal)}})};const options={client,linkId:link,getContext:()=>context,subscribe:sub,subscribeLink:sub,subscribeCatalog:sub};return {options,emit:i=>callbacks[i](),setContext:x=>context=x,get stops(){return stops},calls}}
const success=async args=>({data:args.p_after_game_id===null?Array.from({length:8},(_,i)=>row(i)):Array.from({length:2},(_,i)=>row(i+8))});
test('forward and backward fetch clear the displayed page and use the private cursor',async()=>{
 const f=fixture(success),view=createCuratedCatalogView(f.options);assert.equal(view.getSnapshot().status,'hidden');assert.equal(await view.first(),true);let page=view.getSnapshot();assert.equal(page.status,'ready');assert.equal(page.items.length,8);assert.equal(page.hasPrevious,false);assert.equal(page.hasNext,true);assert.ok(Object.isFrozen(page));
 assert.equal(await view.next(),true);page=view.getSnapshot();assert.deepEqual(page.items.map(x=>x.gameId),['game08','game09']);assert.equal(page.hasPrevious,true);assert.equal(page.hasNext,false);assert.equal(f.calls[1].p_after_game_id,'game07');assert.equal(f.calls[1].p_expected_catalog_epoch,curation);assert.equal(await view.next(),false);assert.equal(await view.previous(),true);assert.equal(f.calls[2].p_after_game_id,null);view.dispose();assert.equal(view.getSnapshot().status,'hidden');assert.equal(f.stops,3);
});
test('invalidation settles a transport that ignores abort and late results stay hidden', {timeout:5000},async()=>{
 for(let n=0;n<3;n++){let resolve,entered;const started=new Promise(r=>entered=r),f=fixture(()=>{entered();return new Promise(r=>resolve=r)}),view=createCuratedCatalogView(f.options);const pending=view.first();await started;assert.equal(view.getSnapshot().status,'loading');f.emit(n);assert.equal(view.getSnapshot().status,'hidden');assert.equal(await pending,false);resolve({data:[row(0)]});await new Promise(r=>setImmediate(r));assert.equal(view.getSnapshot().status,'hidden');assert.equal(await view.first(),false);assert.equal(f.stops,3)}
});
test('new requests supersede old ones, and no previous page is kept during loading or error',async()=>{
 let resolve;const f=fixture(async()=>({data:[row(0)]})),view=createCuratedCatalogView(f.options);assert.equal(await view.first(),true);f.options.client.rpc=()=>({abortSignal:()=>new Promise(r=>resolve=r)});const old=view.first();assert.equal(view.getSnapshot().status,'loading');await new Promise(r=>setImmediate(r));f.options.client.rpc=()=>({abortSignal:async()=>({error:{message:'secret'}})});const fresh=view.first();assert.equal(await old,false);assert.equal(await fresh,false);assert.deepEqual(view.getSnapshot(),{status:'unavailable'});resolve({data:[row(0)]});await new Promise(r=>setImmediate(r));assert.deepEqual(view.getSnapshot(),{status:'unavailable'});view.dispose();
});
test('context changes and synchronous subscription invalidations fail closed',async()=>{
 const f=fixture(success),view=createCuratedCatalogView(f.options);await view.first();f.setContext({enabled:true,userId:user,epoch,revision:1});assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.equal(f.stops,3);
 const g=fixture(success);g.options.subscribeLink=fn=>{fn();return()=>{}};assert.throws(()=>createCuratedCatalogView(g.options),/Catalog view unavailable/);assert.equal(g.stops,1);
});
test('reentrant observer cannot publish an older request over a newer one',async()=>{
 const f=fixture(success),view=createCuratedCatalogView(f.options);let nested;const unsub=view.subscribe(()=>{if(!nested&&view.getSnapshot().status==='loading'){nested=true;view.first()}});assert.equal(await view.first(),false);await new Promise(r=>setImmediate(r));assert.equal(view.getSnapshot().status,'ready');assert.equal(f.calls.length,1);unsub();view.dispose();
});
test('cursor history is bounded, reports the cap and can still navigate back', {timeout:15000},async()=>{
 const make=i=>({...row(i),game_id:`g${String(i).padStart(6,'0')}`});
 const f=fixture(async args=>{const start=args.p_after_game_id?Number(args.p_after_game_id.slice(1))+1:0;return {data:Array.from({length:8},(_,i)=>make(start+i))}}),view=createCuratedCatalogView(f.options);assert.equal(await view.first(),true);
 for(let n=1;n<1250;n++)assert.equal(await view.next(),true);
 const last=view.getSnapshot();assert.equal(last.items[7].gameId,'g009999');assert.equal(last.hasNext,false);assert.equal(last.limitReached,true);assert.equal(await view.next(),false);assert.equal(f.calls.length,1250);
 assert.equal(await view.previous(),true);assert.equal(view.getSnapshot().limitReached,false);assert.equal(view.getSnapshot().hasNext,true);view.dispose();
});
