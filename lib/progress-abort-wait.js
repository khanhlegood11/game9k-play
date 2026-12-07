'use strict';
// Stop a local wait when the caller signals cancellation. This is not a
// transaction cancellation guarantee and provides no deadline by itself.
function usableSignal(signal){
 return !!signal && typeof signal.aborted==='boolean' && !signal.aborted && typeof signal.addEventListener==='function' && typeof signal.removeEventListener==='function';
}
async function waitForAbortable(signal,operation){
 if(!usableSignal(signal)||typeof operation!=='function')throw Error('Unavailable');
 let onAbort;
 try{
  const aborted=new Promise((_,reject)=>{onAbort=()=>reject(Error('Aborted'));signal.addEventListener('abort',onAbort,{once:true})});
  aborted.catch(()=>{});
  if(signal.aborted)throw Error('Aborted');
  const work=Promise.resolve().then(()=>{if(signal.aborted)throw Error('Aborted');return operation()});
  const result=await Promise.race([work,aborted]);
  if(signal.aborted)throw Error('Aborted');
  return result;
 }finally{if(onAbort)signal.removeEventListener('abort',onAbort)}
}
module.exports={usableSignal,waitForAbortable};
