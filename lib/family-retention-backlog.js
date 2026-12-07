'use strict';
// Experimental server-only read. No scheduler, credentials or production use.
// This aggregate is sensitive operational data; never expose it to browsers.
function valid(data){
 if(!data||Array.isArray(data)||typeof data!=='object'||Object.keys(data).sort().join(',')!=='history_at_least,history_capped,invitations_at_least,invitations_capped')return false;
 for(const kind of ['history','invitations']){
  const n=data[`${kind}_at_least`],c=data[`${kind}_capped`];
  if(!Number.isInteger(n)||n<0||n>1000||typeof c!=='boolean'||(c&&n!==1000))return false;
 }
 return true;
}
async function readFamilyRetentionBacklog({client,signal,timeoutMs=10000}={}){
 if(typeof window!=='undefined'||!client||typeof client.rpc!=='function'||!(signal instanceof AbortSignal)||!Number.isInteger(timeoutMs)||timeoutMs<50||timeoutMs>60000)throw Error('Retention unavailable');
 if(signal.aborted)return {status:'unavailable'};
 const controller=new AbortController(),abort=()=>controller.abort();signal.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,timeoutMs);let onAbort;
 try{
  const aborted=new Promise((_,reject)=>{onAbort=()=>reject(Error('Aborted'));controller.signal.addEventListener('abort',onAbort,{once:true})});aborted.catch(()=>{});
  const request=client.rpc('game9k_retention_backlog',{});if(!request||typeof request.abortSignal!=='function'||controller.signal.aborted)throw Error('Unavailable');
  const result=await Promise.race([request.abortSignal(controller.signal),aborted]);
  if(controller.signal.aborted||result?.error||!valid(result?.data))throw Error('Unavailable');
  const d=result.data;return Object.freeze({status:'observed',historyAtLeast:d.history_at_least,historyCapped:d.history_capped,invitationsAtLeast:d.invitations_at_least,invitationsCapped:d.invitations_capped});
 }catch{return {status:'unavailable'}}finally{if(onAbort)controller.signal.removeEventListener('abort',onAbort);clearTimeout(timer);signal.removeEventListener('abort',abort)}
}
module.exports={readFamilyRetentionBacklog};
