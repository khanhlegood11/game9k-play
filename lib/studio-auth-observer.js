'use strict';
// Coordinates local UI state only; backend authorization still relies on RLS
// and server-verified credentials, not the user object from the session.
function observeStudioSession({auth,onSession,onError,load,schedule=fn=>setTimeout(fn,0)}={}){
 if(!auth||typeof auth.onAuthStateChange!=='function'||typeof auth.getSession!=='function'||typeof onSession!=='function'||typeof onError!=='function'||typeof load!=='function'||typeof schedule!=='function')throw Error('Session unavailable');
 let disposed=false,revision=0,subscription;
 function accept(session){
  if(disposed)return;const observed=++revision,user=session?.user||null;
  onSession(user);
  // Do not run Supabase calls inside the auth callback, which can hold a lock.
  schedule(()=>{if(!disposed&&revision===observed)load(user)});
 }
 try{
  const response=auth.onAuthStateChange((_event,session)=>accept(session));subscription=response?.data?.subscription;
  if(!subscription||typeof subscription.unsubscribe!=='function')throw Error('Session unavailable');
  // Auth event wins over a late bootstrap read, including a SIGNED_OUT event.
  Promise.resolve().then(()=>auth.getSession()).then(({data,error})=>{
   if(disposed||revision!==0)return;if(error)throw error;accept(data?.session||null);
  }).catch(error=>{if(!disposed&&revision===0)onError(error)});
 }catch(error){disposed=true;try{subscription?.unsubscribe()}catch{}throw error}
 return ()=>{if(disposed)return;disposed=true;revision++;try{subscription.unsubscribe()}catch{}};
}
module.exports={observeStudioSession};
