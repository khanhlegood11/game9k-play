'use strict';
// Experimental, in-memory single-link pager. Not connected to UI or production.
const {readCuratedFamilyCatalog}=require('./family-curated-catalog-reader');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PAGES=1250; // Matches the prototype catalog's 10,000-item bound.
const HIDDEN=Object.freeze({status:'hidden'}),LOADING=Object.freeze({status:'loading'}),UNAVAILABLE=Object.freeze({status:'unavailable'});
function capture(get){try{const c=get();if(!c||c.enabled!==true||typeof c.userId!=='string'||!UUID.test(c.userId)||typeof c.epoch!=='string'||!UUID.test(c.epoch)||!Number.isSafeInteger(c.revision)||c.revision<0)return null;return {userId:c.userId,epoch:c.epoch,revision:c.revision}}catch{return null}}
const same=(a,b)=>!!a&&!!b&&a.userId===b.userId&&a.epoch===b.epoch&&a.revision===b.revision;
/**
 * Caller verifies and selects the parent link under RLS, and supplies three
 * synchronous subscriptions (account/consent, link/selection, catalog/review).
 * Any hint permanently closes this view; host creates another after reverifying.
 * Host must invalidate on hidden/offline/pagehide and before resume, render only
 * getSnapshot(), clear its own copies and treat hints as lossy. No remote
 * revocation, timeout, UI, persistence, verified catalog, or safety guarantee.
 */
function createCuratedCatalogView({client,linkId,getContext,subscribe,subscribeLink,subscribeCatalog}={}){
 if(!client||typeof client.rpc!=='function'||typeof linkId!=='string'||!UUID.test(linkId)||[getContext,subscribe,subscribeLink,subscribeCatalog].some(x=>typeof x!=='function'))throw Error('Catalog view unavailable');
 const initial=capture(getContext);if(!initial)throw Error('Catalog view unavailable');
 let closed=false,generation=0,controller=null,snapshot=HIDDEN,stack=[],stops=[],activeCursor=null,nextCursor=null;const listeners=new Set();
 function notify(){for(const fn of [...listeners])try{fn()}catch{}}
 function shutdown(){
  if(closed)return;closed=true;generation++;if(controller){controller.abort();controller=null}snapshot=HIDDEN;stack=[];activeCursor=null;nextCursor=null;
  for(const stop of stops.splice(0).reverse())try{stop()}catch{}
  notify();
 }
 const valid=()=>!closed&&same(initial,capture(getContext));
 // Handle subscriptions that invoke the callback while being registered.
 try{
  for(const subscribeSource of [subscribe,subscribeLink,subscribeCatalog]){
   if(!valid())throw Error('Context changed');
   const stop=subscribeSource(shutdown);if(typeof stop!=='function')throw Error('Invalid subscription');
   if(!valid()){try{stop()}catch{}throw Error('Context changed')}stops.push(stop);
  }
 }catch{shutdown();throw Error('Catalog view unavailable')}
 function getSnapshot(){if(!valid()){shutdown();return HIDDEN}return snapshot}
 function onChange(fn){if(closed||typeof fn!=='function')throw Error('Catalog view unavailable');listeners.add(fn);return ()=>listeners.delete(fn)}
 function localSubscribe(signal){return fn=>{
  if(signal.aborted){fn();return ()=>{}}
  signal.addEventListener('abort',fn,{once:true});return ()=>signal.removeEventListener('abort',fn);
 }}
 async function load(cursor,nextStack){
  if(!valid()){shutdown();return false}
  const request=++generation;if(controller)controller.abort();const local=new AbortController();controller=local;
  snapshot=LOADING;stack=[];activeCursor=null;nextCursor=null;notify();
  const current=()=>valid()&&generation===request&&!local.signal.aborted;
  if(!current()){if(!valid())shutdown();return false}
  try{
   const localSub=localSubscribe(local.signal);
   const page=await readCuratedFamilyCatalog({client,linkId,cursor,getContext,subscribe:localSub,subscribeLink:localSub,subscribeCatalog:localSub});
   if(!current()){if(!valid())shutdown();return false}
   if(page.status!=='ok'||page.userId!==initial.userId||page.epoch!==initial.epoch||page.revision!==initial.revision||page.linkId!==linkId){snapshot=UNAVAILABLE;notify();return false}
   stack=nextStack;const limitReached=stack.length+1>=MAX_PAGES&&page.nextCursor!==null;
   snapshot=Object.freeze({status:'ready',items:page.items,hasPrevious:stack.length>0,hasNext:page.nextCursor!==null&&!limitReached,limitReached});
   // Cursor is private; a consumer cannot forge it via the public snapshot.
   activeCursor=cursor;nextCursor=page.nextCursor;notify();return current()&&snapshot.status==='ready';
  }catch{
   if(current()){snapshot=UNAVAILABLE;notify()}else if(!valid())shutdown();return false;
  }finally{if(controller===local)controller=null}
 }
 function first(){return load(null,[])}
 function next(){if(!valid()){shutdown();return Promise.resolve(false)}if(snapshot.status!=='ready'||!snapshot.hasNext||nextCursor===null)return Promise.resolve(false);return load(nextCursor,[...stack,activeCursor])}
 function previous(){if(!valid()){shutdown();return Promise.resolve(false)}if(snapshot.status!=='ready'||stack.length===0)return Promise.resolve(false);return load(stack[stack.length-1],stack.slice(0,-1))}
 return {first,next,previous,getSnapshot,subscribe:onChange,invalidate:shutdown,dispose:shutdown};
}
module.exports={createCuratedCatalogView};
