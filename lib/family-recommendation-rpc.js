'use strict';
// Experimental local wait only: abort is not evidence of server rollback.
const {usableSignal}=require('./progress-abort-wait');
async function recommendationRpc(client,name,args,signal){
 if(!client||typeof client.rpc!=='function'||!usableSignal(signal))throw Error('Recommendation unavailable');
 let onAbort;
 try{
  const aborted=new Promise((_,reject)=>{onAbort=()=>reject(Error('Aborted'));signal.addEventListener('abort',onAbort,{once:true})});
  aborted.catch(()=>{});
  if(signal.aborted)throw Error('Aborted');
  const request=client.rpc(name,args);
  if(!request||typeof request.abortSignal!=='function'||signal.aborted)throw Error('Unavailable');
  const result=await Promise.race([request.abortSignal(signal),aborted]);
  if(signal.aborted||result?.error)throw Error('Unavailable');
  return result?.data;
 }catch{throw Error('Recommendation unavailable')}finally{if(onAbort)signal.removeEventListener('abort',onAbort)}
}
module.exports={ready:usableSignal,recommendationRpc};
