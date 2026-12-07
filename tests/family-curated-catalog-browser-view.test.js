'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');const {createCuratedCatalogBrowserView}=require('../lib/family-curated-catalog-browser-view');
const user='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',link='33333333-3333-4333-8333-333333333333',curation='44444444-4444-4444-8444-444444444444',rev='55555555-5555-4555-8555-555555555555';
const row={game_id:'game',curation_epoch:curation,review_revision:rev,catalog_sha:'a'.repeat(40)};
function target(){const m=new Map();return {addEventListener(k,f){if(!m.has(k))m.set(k,new Set());m.get(k).add(f)},removeEventListener(k,f){m.get(k)?.delete(f)},emit(k){for(const f of [...(m.get(k)||[])])f()},count(){return [...m.values()].reduce((n,s)=>n+s.size,0)}}}
function setup(){let callbacks=[],stops=0,calls=0,read=async()=>({data:[row]});const win=target(),doc=Object.assign(target(),{visibilityState:'visible'}),nav={onLine:true};const sub=fn=>{callbacks.push(fn);return()=>stops++};const options={window:win,document:doc,navigator:nav,client:{rpc:()=>({abortSignal:s=>{calls++;return read(s)}})},linkId:link,getContext:()=>({enabled:true,userId:user,epoch,revision:0}),subscribe:sub,subscribeLink:sub,subscribeCatalog:sub};return {win,doc,nav,options,emit:i=>callbacks[i](),setRead:fn=>read=fn,get stops(){return stops},get calls(){return calls}}}
test('all lifecycle transitions close the view and require fresh host verification',async()=>{
 for(const [name,event] of [['doc','visibilitychange'],['doc','freeze'],['doc','resume'],['win','pagehide'],['win','pageshow'],['win','offline'],['win','online']]){
  const h=setup(),view=createCuratedCatalogBrowserView(h.options);assert.equal(await view.first(),true);assert.equal(view.getSnapshot().items.length,1);let noticed=0;view.subscribe(()=>noticed++);h[name].emit(event);assert.equal(view.getSnapshot().status,'hidden');assert.equal(await view.first(),false);assert.ok(noticed);assert.equal(h.stops,3);assert.equal(h.win.count(),0);assert.equal(h.doc.count(),0);assert.equal(h.calls,1);view.dispose();
 }
});
test('hidden or offline state is checked even when browser events are missed',async()=>{
 for(const prop of ['visibilityState','onLine']){const h=setup(),view=createCuratedCatalogBrowserView(h.options);assert.equal(await view.first(),true);if(prop==='onLine')h.nav.onLine=false;else h.doc.visibilityState='hidden';assert.equal(view.getSnapshot().status,'hidden');if(prop==='onLine')h.nav.onLine=true;else h.doc.visibilityState='visible';assert.equal(await view.first(),false);assert.equal(h.stops,3)}
 const h=setup();h.doc.visibilityState='hidden';assert.throws(()=>createCuratedCatalogBrowserView(h.options),/unavailable/);assert.equal(h.win.count(),0);assert.equal(h.doc.count(),0);
});
test('pending transport ignoring abort is cancelled locally and cannot republish', {timeout:5000},async()=>{
 const h=setup();let resolve,signal,start;const started=new Promise(r=>start=r);h.setRead(s=>{signal=s;start();return new Promise(r=>resolve=r)});const view=createCuratedCatalogBrowserView(h.options),pending=view.first();await started;h.win.emit('pagehide');assert.equal(signal.aborted,true);assert.equal(await pending,false);resolve({data:[row]});await new Promise(r=>setImmediate(r));assert.equal(view.getSnapshot().status,'hidden');assert.equal(h.stops,3);
});
test('auth, link and catalog invalidation clean up browser listeners',async()=>{
 for(let i=0;i<3;i++){const h=setup(),view=createCuratedCatalogBrowserView(h.options);await view.first();h.emit(i);assert.equal(view.getSnapshot().status,'hidden');assert.equal(h.win.count(),0);assert.equal(h.doc.count(),0);assert.equal(h.stops,3)}
});
test('registration errors and synchronous events clean up; observers cannot reenter closed view',async()=>{
 const h=setup(),add=h.win.addEventListener;h.win.addEventListener=function(k,f){if(k==='offline'){add.call(this,k,f);throw Error('private')}return add.call(this,k,f)};assert.throws(()=>createCuratedCatalogBrowserView(h.options),/unavailable/);assert.equal(h.win.count(),0);assert.equal(h.doc.count(),0);
 const s=setup(),orig=s.doc.addEventListener;s.doc.addEventListener=function(k,f){orig.call(this,k,f);if(k==='freeze')f()};assert.throws(()=>createCuratedCatalogBrowserView(s.options),/unavailable/);assert.equal(s.doc.count(),0);
 const x=setup(),view=createCuratedCatalogBrowserView(x.options);await view.first();let attempt;view.subscribe(()=>{if(view.getSnapshot().status==='hidden')attempt=view.first()});x.win.emit('pagehide');assert.equal(await attempt,false);assert.equal(x.calls,1);assert.throws(()=>view.subscribe(()=>{}),/unavailable/);
});
