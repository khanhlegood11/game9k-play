const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createFamilyActivityBrowserView}=require('../lib/family-activity-browser-view');
const user='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',link='33333333-3333-4333-8333-333333333333',version='44444444-4444-4444-8444-444444444444';
function target(){const listeners=new Map();return {addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn)},removeEventListener(type,fn){listeners.get(type)?.delete(fn)},emit(type){for(const fn of [...(listeners.get(type)||[])])fn()},count(){return [...listeners.values()].reduce((n,s)=>n+s.size,0)}}}
function setup(){
 const win=target(),doc=Object.assign(target(),{visibilityState:'visible'}),nav={onLine:true};let linkStops=0,reads=0,rpc=0;
 const context={getContext:()=>({enabled:true,userId:user,epoch,revision:1}),subscribe:()=>()=>{}};
 const client={from:()=>({select:()=>({eq:()=>({maybeSingle:()=>({abortSignal:async signal=>{reads++;return {data:{id:link,parent_id:user,activity_sharing_enabled:true,activity_sharing_version:version}}}})})})}),rpc:()=>({abortSignal:async signal=>{rpc++;return h.rpcRead?h.rpcRead(signal):{data:{participation_points:'2',starts:[]}}}})};
 const h={win,doc,nav,client,context,rpcRead:null,get counts(){return {linkStops,reads,rpc}},options:{window:win,document:doc,navigator:nav,client,context,subscribeLink:()=>()=>linkStops++}};return h;
}
async function show(view){assert.equal(view.selectLink(link),true);assert.equal(await view.refresh(),true);assert.equal(view.getSnapshot().points,'2')}

test('visibility, page cache, freeze and network transitions invalidate without automatic refresh',async()=>{
 for(const [targetName,hide,restore] of [['doc','visibilitychange','visibilitychange'],['win','pagehide','pageshow'],['doc','freeze','resume'],['win','offline','online']]){
  const h=setup(),view=createFamilyActivityBrowserView(h.options);await show(view);let notices=0;view.subscribe(()=>notices++);
  if(hide==='visibilitychange')h.doc.visibilityState='hidden';if(hide==='offline')h.nav.onLine=false;
  h[targetName].emit(hide);assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.equal(view.selectLink(link),false);assert.equal(await view.refresh(),false);assert.ok(notices>0);
  if(restore==='visibilitychange')h.doc.visibilityState='visible';if(restore==='online')h.nav.onLine=true;
  h[targetName].emit(restore);assert.equal(await view.refresh(),false);assert.equal(h.counts.reads,1);await show(view);assert.equal(h.counts.reads,2);
  view.dispose();assert.equal(h.win.count(),0);assert.equal(h.doc.count(),0);assert.deepEqual(view.getSnapshot(),{status:'hidden'});
 }
});
test('missing lifecycle events cannot bypass current visibility or offline checks',async()=>{
 const h=setup(),view=createFamilyActivityBrowserView(h.options);await show(view);h.doc.visibilityState='hidden';assert.deepEqual(view.getSnapshot(),{status:'hidden'});h.doc.visibilityState='visible';assert.equal(await view.refresh(),false);
 h.nav.onLine=false;assert.equal(view.selectLink(link),false);h.nav.onLine=true;assert.equal(await view.refresh(),false);view.dispose();
});
test('an in-flight response is ignored after pagehide even if request cannot be aborted',async()=>{
 const h=setup(),view=createFamilyActivityBrowserView(h.options);let resolve,signal;h.rpcRead=s=>{signal=s;return new Promise(r=>resolve=r)};
 view.selectLink(link);const pending=view.refresh();await new Promise(r=>setImmediate(r));h.win.emit('pagehide');assert.equal(signal.aborted,true);h.win.emit('pageshow');resolve({data:{participation_points:'2',starts:[]}});assert.equal(await pending,false);assert.deepEqual(view.getSnapshot(),{status:'hidden'});view.dispose();
});
test('reentrant listeners cannot select during lifecycle transition',async()=>{
 const h=setup(),view=createFamilyActivityBrowserView(h.options);await show(view);let attempts=0;view.subscribe(()=>{attempts++;assert.equal(view.selectLink(link),false)});
 h.win.emit('pageshow');assert.ok(attempts);assert.equal(await view.refresh(),false);view.dispose();
});
test('registration failure cleans up and initial hidden state fails closed',async()=>{
 const h=setup();h.doc.visibilityState='hidden';const view=createFamilyActivityBrowserView(h.options);assert.equal(view.selectLink(link),false);assert.equal(await view.refresh(),false);view.dispose();
 const x=setup(),add=x.win.addEventListener;x.win.addEventListener=function(type,fn){if(type==='offline')throw Error('failure');return add.call(this,type,fn)};
 assert.throws(()=>createFamilyActivityBrowserView(x.options),/unavailable/);assert.equal(x.win.count(),0);assert.equal(x.doc.count(),0);
 assert.throws(()=>createFamilyActivityBrowserView({}),/unavailable/);
});
