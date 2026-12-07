'use strict';
// Experimental composition only. The host must verify catalog provenance.
const {createCuratedCatalogBrowserView}=require('./family-curated-catalog-browser-view');
const {labelCuratedCatalogPage}=require('./family-curated-catalog-labels');
const {waitForAbortable}=require('./progress-abort-wait');
const HIDDEN=Object.freeze({status:'hidden'}),LOADING=Object.freeze({status:'loading'}),UNAVAILABLE=Object.freeze({status:'unavailable'}),SHA=/^[0-9a-f]{40}$/;
/**
 * The host verifies the catalog's immutable SHA and full contents independently,
 * verifies the selected link under user RLS, and supplies the subscriptions and
 * browser objects required by the wrapped view. No external request is made to
 * game URLs. Read only getSnapshot(), discard copies on invalidation, and render
 * titles as text. Events are lossy; this cannot revoke data already delivered or
 * guarantee a live review. Label hashing is not cancellable; stale results are
 * ignored. No UI, service credential, timeout, or production wiring is included.
 */
function createCuratedLabeledBrowserView({catalogSha,games,cryptoApi=globalThis.crypto,...options}={}){
 if(typeof catalogSha!=='string'||!SHA.test(catalogSha)||!Array.isArray(games)||games.length<1||games.length>10000||!cryptoApi?.subtle)throw Error('Labeled catalog unavailable');
 // Copy scalar fields before retaining the catalog; label helper validates them.
 const catalog=games.map(game=>Object.freeze({url:game?.url,titolo:game?.titolo}));Object.freeze(catalog);
 const pager=createCuratedCatalogBrowserView(options),listeners=new Set();
 let snapshot=HIDDEN,closed=false,generation=0,task=null,labelController=null,stopPager=null;
 function notify(){for(const fn of [...listeners])try{fn()}catch{}}
 function close(){if(closed)return;closed=true;generation++;snapshot=HIDDEN;task=null;if(labelController){labelController.abort();labelController=null}if(stopPager){try{stopPager()}catch{}stopPager=null}pager.dispose();notify()}
 function changed(){
  if(closed)return;
  const page=pager.getSnapshot();if(page.status==='hidden'){close();return}
  const id=++generation;task=null;if(labelController){labelController.abort();labelController=null}
  if(page.status==='loading'){snapshot=LOADING;notify();return}
  if(page.status!=='ready'){snapshot=UNAVAILABLE;notify();return}
  // Do not retain or expose the prior page while hashing the new one.
  snapshot=LOADING;notify();if(closed||generation!==id)return;
  const controller=new AbortController();labelController=controller;
  const pending=waitForAbortable(controller.signal,()=>labelCuratedCatalogPage({page:{status:'ok',items:page.items},catalogSha,games:catalog,cryptoApi})).then(items=>{
   if(closed||generation!==id)return false;
   if(pager.getSnapshot()!==page){if(!closed){snapshot=HIDDEN;notify()}return false}
   snapshot=Object.freeze({status:'ready',items,hasPrevious:page.hasPrevious,hasNext:page.hasNext,limitReached:page.limitReached});notify();
   return !closed&&generation===id&&snapshot.status==='ready';
  }).catch(()=>{if(!closed&&generation===id){snapshot=UNAVAILABLE;notify()}return false}).finally(()=>{if(labelController===controller)labelController=null});
  task=pending;
 }
 try{stopPager=pager.subscribe(changed)}catch{pager.dispose();throw Error('Labeled catalog unavailable')}
 function getSnapshot(){if(closed)return HIDDEN;const underlying=pager.getSnapshot();if(underlying.status==='hidden'&&snapshot.status!=='hidden')close();return closed?HIDDEN:snapshot}
 function subscribe(fn){if(closed||typeof fn!=='function')throw Error('Labeled catalog unavailable');listeners.add(fn);return ()=>listeners.delete(fn)}
 async function navigate(method){
  if(closed)return false;
  if(method!=='first'&&getSnapshot().status!=='ready')return false;
  const ok=await pager[method]();if(!ok||closed)return false;
  const pending=task;if(!pending)return false;
  const done=await pending;return done&&!closed&&pending===task&&getSnapshot().status==='ready';
 }
 return {first:()=>navigate('first'),next:()=>navigate('next'),previous:()=>navigate('previous'),getSnapshot,subscribe,invalidate:close,dispose:close};
}
module.exports={createCuratedLabeledBrowserView};
