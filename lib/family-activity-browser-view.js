'use strict';
// Experimental browser lifecycle adapter. It owns its view; not wired to UI.
const {createFamilyActivityView}=require('./family-activity-view');
const HIDDEN=Object.freeze({status:'hidden'});

function createFamilyActivityBrowserView({window:win,document:doc,navigator:nav,...options}={}){
 if(!win||typeof win.addEventListener!=='function'||typeof win.removeEventListener!=='function'||
    !doc||typeof doc.addEventListener!=='function'||typeof doc.removeEventListener!=='function'||
    !nav||typeof nav.onLine!=='boolean')throw Error('Browser activity view unavailable');
 const view=createFamilyActivityView(options), registrations=[];
 let disposed=false,pageHidden=false,frozen=false,offline=nav.onLine===false,transitioning=false;
 // onLine and lifecycle events are hints only; neither proves a working network
 // nor that the remote sharing state has not changed.
 function eligible(){try{return !disposed&&!transitioning&&!pageHidden&&!frozen&&!offline&&nav.onLine!==false&&doc.visibilityState==='visible'}catch{return false}}
 function invalidateTransition(change){
  if(disposed)return;
  transitioning=true;
  try{change();view.invalidate()}finally{transitioning=false}
 }
 function listen(target,type,fn){target.addEventListener(type,fn);registrations.push([target,type,fn])}
 try{
  listen(doc,'visibilitychange',()=>invalidateTransition(()=>{}));
  listen(doc,'freeze',()=>invalidateTransition(()=>{frozen=true}));
  listen(doc,'resume',()=>invalidateTransition(()=>{frozen=false}));
  listen(win,'pagehide',()=>invalidateTransition(()=>{pageHidden=true}));
  listen(win,'pageshow',()=>invalidateTransition(()=>{pageHidden=false}));
  listen(win,'offline',()=>invalidateTransition(()=>{offline=true}));
  listen(win,'online',()=>invalidateTransition(()=>{offline=false}));
 }catch(error){
  for(const [target,type,fn] of registrations.reverse())try{target.removeEventListener(type,fn)}catch{}
  view.dispose();throw Error('Browser activity view unavailable');
 }
 function invalidate(){if(!disposed)view.invalidate()}
 function selectLink(id){if(!eligible()){invalidate();return false}return view.selectLink(id)}
 async function refresh(){if(!eligible()){invalidate();return false}const ok=await view.refresh();if(!eligible()){invalidate();return false}return ok}
 function getSnapshot(){if(!eligible()){invalidate();return HIDDEN}return view.getSnapshot()}
 function dispose(){
  if(disposed)return;disposed=true;
  for(const [target,type,fn] of registrations.reverse())try{target.removeEventListener(type,fn)}catch{}
  view.dispose();
 }
 return {selectLink,refresh,getSnapshot,subscribe:fn=>view.subscribe(fn),invalidate,dispose};
}
module.exports={createFamilyActivityBrowserView};
