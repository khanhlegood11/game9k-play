'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');const {createCuratedSuggestionView}=require('../lib/family-curated-suggestion-view');
const user='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',linkId='33333333-3333-4333-8333-333333333333',version='44444444-4444-4444-8444-444444444444',curation='55555555-5555-4555-8555-555555555555',review='66666666-6666-4666-8666-666666666666',game='a'.repeat(64);
function setup(){let ctx={enabled:true,userId:user,epoch,revision:0},linked={id:linkId,parentId:user,version},shown=Object.freeze({status:'ready',items:Object.freeze([Object.freeze({gameId:game,title:'Sample',curationEpoch:curation,reviewRevision:review,catalogSha:'b'.repeat(40)})])}),callbacks={},stops=0,calls=[],rpc=async()=>({data:null});const register=k=>fn=>{callbacks[k]=fn;return()=>stops++};
 const page={getSnapshot:()=>shown,subscribe:register('page')},client={rpc:(name,args)=>({abortSignal:signal=>{calls.push({name,args,signal});return rpc(name,args,signal)}})};return {options:{client,page,getContext:()=>ctx,getLink:()=>linked,subscribe:register('auth'),subscribeLink:register('link')},calls,emit:k=>callbacks[k](),setCtx:x=>ctx=x,setLink:x=>linked=x,setPage:x=>shown=x,setRpc:x=>rpc=x,get stops(){return stops}};
}
test('only an explicit preview and confirmation sends captured review and link tokens',async()=>{
 const f=setup(),v=createCuratedSuggestionView(f.options);assert.deepEqual(await v.confirm(),{status:'unavailable'});assert.equal(v.preview(game,'gentle'),true);assert.deepEqual(v.getSnapshot(),{status:'preview',gameId:game,title:'Sample',presentation:'gentle'});assert.equal(f.calls.length,0);const result=await v.confirm();assert.equal(result.status,'confirmed');assert.equal(v.getSnapshot().status,'confirmed');assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0].args,{p_link_id:linkId,p_expected_user_id:user,p_progress_epoch:epoch,p_game_id:game,p_presentation:'gentle',p_suggestion_version:version,p_curation_epoch:curation,p_review_revision:review});assert.deepEqual(await v.confirm(),{status:'unavailable'});v.dispose();assert.equal(f.stops,3);
});
test('changing page, account or link invalidates preview and prevents dispatch',async()=>{
 for(const key of ['page','auth','link']){const f=setup(),v=createCuratedSuggestionView(f.options);assert.equal(v.preview(game,'direct'),true);f.emit(key);assert.equal(v.getSnapshot().status,'idle');assert.deepEqual(await v.confirm(),{status:'unavailable'});assert.equal(f.calls.length,0);v.dispose()}
 for(const mutate of [f=>f.setCtx({enabled:true,userId:user,epoch,revision:1}),f=>f.setLink({id:linkId,parentId:user,version:review}),f=>f.setPage({status:'ready',items:[]})]){const f=setup(),v=createCuratedSuggestionView(f.options);v.preview(game,'direct');mutate(f);assert.deepEqual(await v.confirm(),{status:'cancelled'});assert.equal(f.calls.length,0);v.dispose()}
});
test('invalid selection, wrong parent, disabled page and cancel never send',async()=>{
 const f=setup(),v=createCuratedSuggestionView(f.options);assert.equal(v.preview('fake','direct'),false);assert.equal(v.preview(game,'other'),false);f.setLink({id:linkId,parentId:review,version});assert.equal(v.preview(game,'direct'),false);f.setLink({id:linkId,parentId:user,version});assert.equal(v.preview(game,'direct'),true);assert.equal(v.cancel(),true);assert.equal(f.calls.length,0);f.setPage({status:'loading'});assert.equal(v.preview(game,'direct'),false);v.dispose();
});
test('aborted in-flight decision remains unknown, closes view and requires explicit fence',{timeout:5000},async()=>{
 const f=setup();let resolve;f.setRpc(()=>new Promise(r=>resolve=r));const v=createCuratedSuggestionView(f.options);v.preview(game,'gentle');const pending=v.confirm();assert.equal(v.getSnapshot().status,'pending');assert.equal(v.preview(game,'direct'),false);f.emit('link');const result=await pending;assert.equal(result.status,'unknown');assert.equal(v.getSnapshot().status,'hidden');assert.equal(f.calls[0].signal.aborted,true);assert.equal(f.calls.length,1);resolve({data:null});await new Promise(r=>setImmediate(r));assert.equal(v.preview(game,'direct'),false);
 f.setRpc(async()=>({data:true}));assert.deepEqual(await result.reconcile(new AbortController().signal),{status:'fenced',userId:user,linkId,available:true});assert.equal(f.calls[1].name,'game9k_fence_family_suggestions');assert.equal(f.stops,3);
});
test('reentrant invalidation during pending notification never dispatches',async()=>{
 const f=setup(),v=createCuratedSuggestionView(f.options);v.preview(game,'direct');v.subscribe(()=>{if(v.getSnapshot().status==='pending')v.invalidate()});assert.deepEqual(await v.confirm(),{status:'cancelled'});assert.equal(f.calls.length,0);v.dispose();
});
test('synchronous invalidation during preparation cannot revive a stale preview',async()=>{
 const f=setup(),v=createCuratedSuggestionView(f.options),original=f.options.page.getSnapshot;let triggered=false;f.options.page.getSnapshot=()=>{if(!triggered){triggered=true;f.emit('page')}return original()};assert.equal(v.preview(game,'direct'),false);assert.equal(f.calls.length,0);v.dispose();
});
test('reentrant invalidation while validating confirmation blocks dispatch',async()=>{
 const f=setup(),old=f.options.getContext;let trigger=false;f.options.getContext=()=>{if(trigger){trigger=false;f.emit('auth')}return old()};const v=createCuratedSuggestionView(f.options);assert.equal(v.preview(game,'direct'),true);trigger=true;assert.deepEqual(await v.confirm(),{status:'cancelled'});assert.equal(f.calls.length,0);v.dispose();
});
test('duplicate confirmation is blocked while one response is pending',async()=>{
 const f=setup();let resolve;f.setRpc(()=>new Promise(r=>resolve=r));const v=createCuratedSuggestionView(f.options);v.preview(game,'direct');const first=v.confirm();assert.deepEqual(await v.confirm(),{status:'unavailable'});assert.equal(f.calls.length,1);resolve({data:null});assert.equal((await first).status,'confirmed');v.dispose();
});
