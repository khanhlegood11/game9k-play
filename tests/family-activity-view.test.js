const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createFamilyActivityView}=require('../lib/family-activity-view');
const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333',link='44444444-4444-4444-8444-444444444444',link2='66666666-6666-4666-8666-666666666666',version='55555555-5555-4555-8555-555555555555';
const payload={participation_points:'7',starts:[{game_id:'game1',play_date:'2026-12-05'}]};
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function harness(){
 let userContext={enabled:true,userId:user,epoch,revision:1},time=100,ids=0,authCalls=0,linkStops=0,authStops=0,linkHandler=null,linkReaders=[],rpcReaders=[];
 const authListeners=new Set(),timers=new Map();
 const context={getContext:()=>userContext,subscribe:fn=>{authListeners.add(fn);authCalls++;return ()=>{authListeners.delete(fn);authStops++}}};
 const client={from:table=>{assert.equal(table,'game9k_family_links');return {select:fields=>{assert.equal(fields,'id,parent_id,activity_sharing_enabled,activity_sharing_version');return {eq:(key,id)=>{assert.equal(key,'id');return {maybeSingle:()=>({abortSignal:async signal=>{linkReaders.push({id,signal});return h.linkRead?h.linkRead(id,signal):{data:{id,parent_id:user,activity_sharing_enabled:true,activity_sharing_version:version},error:null}}})}}}}}},rpc:(name,args)=>({abortSignal:async signal=>{assert.equal(name,'game9k_read_family_activity');rpcReaders.push({args,signal});return h.rpcRead?h.rpcRead(args,signal):{data:payload,error:null}}})};
 const h={context,client,linkRead:null,rpcRead:null,linkReaders,rpcReaders,options:{client,context,subscribeLink:(id,fn)=>{linkHandler=fn;return ()=>{linkStops++}},now:()=>time,setTimer:(fn,ms)=>{const id=++ids;timers.set(id,{fn,ms});return id},clearTimer:id=>timers.delete(id),leaseMs:10000},setContext:value=>{userContext=value},emitAuth:()=>{for(const fn of [...authListeners])fn()},emitLink:()=>linkHandler(),getLinkHandler:()=>linkHandler,advance:ms=>{time+=ms},setTime:n=>{time=n},fireTimers:()=>{for(const [id,item] of [...timers]){timers.delete(id);item.fn()}},get counters(){return {authCalls,linkStops,authStops,timers:timers.size}}};return h;
}

test('view stays hidden until verified read and expires without retaining data',async()=>{
 const h=harness(),view=createFamilyActivityView(h.options);let notifications=0;view.subscribe(()=>notifications++);
 assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.equal(view.selectLink(link),true);assert.equal(await view.refresh(),true);
 assert.equal(view.getSnapshot().points,'7');assert.equal(view.getSnapshot().linkId,link);assert.equal(h.counters.timers,1);
 h.advance(9999);assert.equal(view.getSnapshot().status,'ok');h.advance(1);
 // Even if a browser timer is delayed, reading the snapshot fails closed.
 assert.deepEqual(view.getSnapshot(),{status:'hidden'});h.fireTimers();assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.ok(notifications>1);
 view.dispose();assert.equal(h.counters.authStops,2);assert.equal(h.counters.linkStops,1);assert.equal(h.counters.timers,0);
});
test('session, selection and link notifications synchronously clear and abort stale reads',async()=>{
 for(const kind of ['auth','link','selection','manual','dispose']){
  const h=harness(),view=createFamilyActivityView(h.options);view.selectLink(link);assert.equal(await view.refresh(),true);
  const d=deferred();h.rpcRead=()=>d.promise;const pending=view.refresh();await new Promise(r=>setImmediate(r));
  if(kind==='auth'){h.setContext({enabled:true,userId:other,epoch,revision:2});h.emitAuth()}
  if(kind==='link')h.emitLink();if(kind==='selection')view.selectLink(link2);if(kind==='manual')view.invalidate();if(kind==='dispose')view.dispose();
  assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.equal(h.rpcReaders.at(-1).signal.aborted,true);
  d.resolve({data:payload,error:null});assert.equal(await pending,false);assert.deepEqual(view.getSnapshot(),{status:'hidden'});view.dispose();
 }
});
test('old subscription callbacks and out-of-order responses cannot replace selected link',async()=>{
 const h=harness(),view=createFamilyActivityView(h.options);view.selectLink(link);const oldHandler=h.getLinkHandler();const d=deferred();h.linkRead=()=>d.promise;
 const pending=view.refresh();view.selectLink(link2);h.linkRead=null;assert.equal(await view.refresh(),true);oldHandler();assert.equal(view.getSnapshot().linkId,link2);
 d.resolve({data:{id:link,parent_id:user,activity_sharing_enabled:true,activity_sharing_version:version},error:null});assert.equal(await pending,false);assert.equal(view.getSnapshot().linkId,link2);view.dispose();
});
test('wrong account, disabled link, invalid state, transport failures and elapsed requests stay hidden',async()=>{
 for(const row of [null,{id:link,parent_id:other,activity_sharing_enabled:true,activity_sharing_version:version},{id:link,parent_id:user,activity_sharing_enabled:false,activity_sharing_version:version},{id:link,parent_id:user,activity_sharing_enabled:true,activity_sharing_version:'bad'}]){
  const h=harness();h.linkRead=()=>({data:row,error:null});const view=createFamilyActivityView(h.options);view.selectLink(link);assert.equal(await view.refresh(),false);assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.equal(h.rpcReaders.length,0);view.dispose();
 }
 const h=harness();const d=deferred();h.rpcRead=()=>d.promise;const view=createFamilyActivityView(h.options);view.selectLink(link);const pending=view.refresh();await new Promise(r=>setImmediate(r));h.advance(10000);d.resolve({data:payload,error:null});assert.equal(await pending,false);assert.deepEqual(view.getSnapshot(),{status:'hidden'});view.dispose();
 const f=harness();f.options.setTimer=()=>{throw Error('clock failed')};const broken=createFamilyActivityView(f.options);broken.selectLink(link);assert.equal(await broken.refresh(),false);assert.deepEqual(broken.getSnapshot(),{status:'hidden'});broken.dispose();
});
test('external lifecycle invalidation requires a new authorized read',async()=>{
 const h=harness(),view=createFamilyActivityView(h.options);view.selectLink(link);assert.equal(await view.refresh(),true);view.invalidate();assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.equal(await view.refresh(),false);view.selectLink(link);
 h.linkRead=id=>({data:{id,parent_id:user,activity_sharing_enabled:false,activity_sharing_version:version},error:null});assert.equal(await view.refresh(),false);assert.deepEqual(view.getSnapshot(),{status:'hidden'});
 h.linkRead=null;assert.equal(await view.refresh(),true);assert.equal(view.getSnapshot().status,'ok');h.setTime(1);assert.deepEqual(view.getSnapshot(),{status:'hidden'});view.dispose();
});
test('configuration and subscription failures do not expose a view',()=>{
 const h=harness();for(const args of [{...h.options,leaseMs:0},{...h.options,leaseMs:30001},{...h.options,subscribeLink:null},{...h.options,context:null}])assert.throws(()=>createFamilyActivityView(args),/Activity view unavailable/);
 const broken=harness();broken.options.subscribeLink=()=>{throw Error('private')};const view=createFamilyActivityView(broken.options);assert.equal(view.selectLink(link),false);assert.deepEqual(view.getSnapshot(),{status:'hidden'});view.dispose();
});
test('actual Supabase request builders use fixed minimal fields and captured identifiers',async()=>{
 const {createClient}=require('@supabase/supabase-js');const seen=[];
 const client=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-user-jwt',global:{fetch:async(url,opts)=>{seen.push({url:String(url),method:opts.method,body:opts.body&&JSON.parse(opts.body)});if(String(url).includes('/rest/v1/game9k_family_links'))return Response.json({id:link,parent_id:user,activity_sharing_enabled:true,activity_sharing_version:version});return Response.json(payload)}}});
 const h=harness();h.options.client=client;const view=createFamilyActivityView(h.options);view.selectLink(link);assert.equal(await view.refresh(),true);assert.equal(view.getSnapshot().points,'7');
 const linkURL=new URL(seen[0].url);assert.equal(linkURL.pathname,'/rest/v1/game9k_family_links');assert.equal(linkURL.searchParams.get('select'),'id,parent_id,activity_sharing_enabled,activity_sharing_version');assert.equal(linkURL.searchParams.get('id'),`eq.${link}`);
 assert.equal(new URL(seen[1].url).pathname,'/rest/v1/rpc/game9k_read_family_activity');assert.deepEqual(seen[1].body,{p_link_id:link,p_expected_user_id:user,p_progress_epoch:epoch,p_sharing_version:version});view.dispose();
});

test('invalid selections and auth changes discard both data and old subscriptions',async()=>{
 const h=harness(),view=createFamilyActivityView(h.options);view.selectLink(link);assert.equal(await view.refresh(),true);
 assert.equal(view.selectLink('bad'),false);assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.equal(await view.refresh(),false);
 view.selectLink(link);assert.equal(await view.refresh(),true);const stale=h.getLinkHandler();
 h.emitAuth();assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.equal(await view.refresh(),false);assert.ok(h.counters.linkStops>=2);
 view.selectLink(link);assert.equal(await view.refresh(),true);stale();assert.equal(view.getSnapshot().status,'ok');view.dispose();
});
test('missing link notifications do not extend the lease or guarantee revocation',async()=>{
 const h=harness(),view=createFamilyActivityView(h.options);view.selectLink(link);assert.equal(await view.refresh(),true);
 // Simulate a remote pause without delivering any callback: the cached result
 // can remain until the lease ends. This is not real-time revocation.
 h.linkRead=id=>({data:{id,parent_id:user,activity_sharing_enabled:false,activity_sharing_version:version},error:null});
 assert.equal(view.getSnapshot().status,'ok');h.advance(10000);assert.deepEqual(view.getSnapshot(),{status:'hidden'});h.fireTimers();
 assert.equal(await view.refresh(),false);view.selectLink(link);assert.equal(await view.refresh(),false);view.dispose();
});

test('synchronous subscription invalidation cannot leak or re-enable an obsolete selection',async()=>{
 const h=harness();let stops=0;h.options.subscribeLink=(_,fn)=>{fn();return ()=>stops++};
 const view=createFamilyActivityView(h.options);assert.equal(view.selectLink(link),false);assert.equal(stops,1);assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.equal(await view.refresh(),false);view.dispose();
});
test('a reentrant newer selection wins over an older selection request',async()=>{
 const h=harness(),view=createFamilyActivityView(h.options);let once=true;
 view.subscribe(()=>{if(once){once=false;view.selectLink(link2)}});
 assert.equal(view.selectLink(link),false);assert.equal(await view.refresh(),true);assert.equal(view.getSnapshot().linkId,link2);view.dispose();
});

test('link and activity requests settle hidden immediately after invalidation without transport cooperation',async()=>{
 for(const stage of ['link','activity']){
  const h=harness(),view=createFamilyActivityView(h.options);view.selectLink(link);let reject,entered;const started=new Promise(r=>entered=r);
  const hang=()=>{entered();return new Promise((_,r)=>reject=r)};if(stage==='link')h.linkRead=hang;else h.rpcRead=hang;
  const pending=view.refresh();await started;h.emitLink();assert.equal(await pending,false);assert.deepEqual(view.getSnapshot(),{status:'hidden'});
  reject(Error('private'));await new Promise(r=>setImmediate(r));assert.deepEqual(view.getSnapshot(),{status:'hidden'});view.dispose();
 }
});
test('reentrant refresh invalidation preserves the newer request',async()=>{
 const h=harness(),view=createFamilyActivityView(h.options);view.selectLink(link);let inner,once=true;
 const unsub=view.subscribe(()=>{if(once){once=false;inner=view.refresh()}});
 try{assert.equal(await view.refresh(),false);assert.equal(await inner,true);assert.equal(view.getSnapshot().linkId,link);assert.equal(h.linkReaders.length,1)}finally{unsub();view.dispose()}
});
test('refresh reports failure if a listener immediately invalidates its displayed result',async()=>{
 const h=harness(),view=createFamilyActivityView(h.options);view.selectLink(link);const unsub=view.subscribe(()=>{if(view.getSnapshot().status==='ok')view.invalidate()});
 try{assert.equal(await view.refresh(),false);assert.deepEqual(view.getSnapshot(),{status:'hidden'})}finally{unsub();view.dispose()}
});
