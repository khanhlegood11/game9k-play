'use strict';
// Experimental browser lifecycle adapter; not connected to UI or production.
const {createCuratedCatalogView}=require('./family-curated-catalog-view');
const HIDDEN=Object.freeze({status:'hidden'});
function createCuratedCatalogBrowserView({window:win,document:doc,navigator:nav,...options}={}){
 if(!win||typeof win.addEventListener!=='function'||typeof win.removeEventListener!=='function'||!doc||typeof doc.addEventListener!=='function'||typeof doc.removeEventListener!=='function'||!nav||typeof nav.onLine!=='boolean')throw Error('Catalog browser view unavailable');
 let closed=false,view=null,stopView=null;const registrations=[];
 function eligible(){try{return !closed&&doc.visibilityState==='visible'&&nav.onLine===true}catch{return false}}
 function close(){
  if(closed)return;closed=true;
  // Remove browser events before notifying view listeners to prevent reentry.
  for(const [target,type,fn] of registrations.splice(0).reverse())try{target.removeEventListener(type,fn)}catch{}
  if(stopView){try{stopView()}catch{}stopView=null}
  if(view)view.dispose();
 }
 function listen(target,type){
  const fn=()=>close();
  try{target.addEventListener(type,fn)}catch(error){try{target.removeEventListener(type,fn)}catch{}throw error}
  // The host may invoke a listener synchronously during registration.
  if(closed){try{target.removeEventListener(type,fn)}catch{}throw Error('Lifecycle changed')}
  registrations.push([target,type,fn]);
 }
 try{
  if(!eligible())throw Error('Not eligible');
  for(const type of ['visibilitychange','freeze','resume'])listen(doc,type);
  for(const type of ['pagehide','pageshow','offline','online'])listen(win,type);
  if(!eligible())throw Error('Not eligible');
  view=createCuratedCatalogView(options);
  if(!eligible()){view.dispose();throw Error('Not eligible')}
  stopView=view.subscribe(()=>{if(view.getSnapshot().status==='hidden')close()});
  if(!eligible()||view.getSnapshot().status!=='hidden')throw Error('Invalid initial state');
 }catch{close();throw Error('Catalog browser view unavailable')}
 function getSnapshot(){if(!eligible()){close();return HIDDEN}return view.getSnapshot()}
 async function run(method){
  if(!eligible()){close();return false}
  const result=await view[method]();
  if(!eligible()){close();return false}
  return result&&view.getSnapshot().status==='ready';
 }
 function subscribe(fn){if(!eligible()){close();throw Error('Catalog browser view unavailable')}return view.subscribe(fn)}
 return {first:()=>run('first'),next:()=>run('next'),previous:()=>run('previous'),getSnapshot,subscribe,invalidate:close,dispose:close};
}
module.exports={createCuratedCatalogBrowserView};
