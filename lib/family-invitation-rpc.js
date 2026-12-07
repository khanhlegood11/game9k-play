'use strict';
// Shared only by unwired invitation adapters. Abort stops local waiting; it is
// never evidence of server rollback and does not create a deadline by itself.
const ready=signal=>signal&&typeof signal.aborted==='boolean'&&!signal.aborted&&typeof signal.addEventListener==='function'&&typeof signal.removeEventListener==='function';
async function invitationRpc(client,name,args,signal){
 if(!client||typeof client.rpc!=='function'||!ready(signal))throw Error('Invitation unavailable');
 let onAbort;
 try{
  const aborted=new Promise((_,reject)=>{onAbort=()=>reject(Error('Aborted'));signal.addEventListener('abort',onAbort,{once:true})});
  aborted.catch(()=>{}); // A synchronous client failure may bypass the race.
  if(signal.aborted)throw Error('Invitation unavailable');
  const request=client.rpc(name,args);
  if(!request||typeof request.abortSignal!=='function'||signal.aborted)throw Error('Invitation unavailable');
  const result=await Promise.race([request.abortSignal(signal),aborted]);
  if(signal.aborted||result?.error)throw Error('Invitation unavailable');
  return result?.data;
 }catch{throw Error('Invitation unavailable')}finally{if(onAbort)signal.removeEventListener('abort',onAbort)}
}
module.exports={ready,invitationRpc};
