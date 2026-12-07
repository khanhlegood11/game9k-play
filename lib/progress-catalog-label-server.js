'use strict';
// Experimental server-only composition: no job, writes or cache.
const {resolveProgressDeployment,PROGRESS_DEPLOYMENT_TARGET}=require('./progress-vercel-resolver');
const {readGithubSourceCatalogWithTitles,verifyGithubLabelProducer,readProductionCatalogLabelManifest}=require('./progress-catalog-readers');
const {verifyProgressCatalogLabels}=require('./progress-catalog-label-provenance');
const {waitForAbortable}=require('./progress-abort-wait');
/**
 * A future trusted server must acquire a least-privilege Vercel read credential
 * from a server-side secret store. Do not accept token, fetchImpl or timeoutMs
 * from browser requests, URLs or untrusted callers; never log them. This module
 * does not deploy or attest the manifest route. Successful comparisons depend
 * on authenticated Vercel/GitHub transport, trust in the producer, and review
 * of provider semantics. Observations are not an atomic lease. Returned URLs
 * are for server-side matching only; never fetch games or expose secrets.
 * The local deadline and caller signal bound waiting, not CPU execution, network
 * traffic already started, or resource release by an uncooperative transport.
 */
async function readVerifiedProgressCatalogLabels({token,fetchImpl=fetch,signal,timeoutMs=30000}={}){
 let timer,onAbort;const controller=new AbortController();
 try{
  if(typeof fetchImpl!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000||(signal!==undefined&&(!signal||typeof signal.aborted!=='boolean'||typeof signal.addEventListener!=='function'||typeof signal.removeEventListener!=='function')))throw Error('Invalid configuration');
  if(signal?.aborted)throw Error('Cancelled');
  if(signal){onAbort=()=>controller.abort();signal.addEventListener('abort',onAbort,{once:true});if(signal.aborted)controller.abort()}
  timer=setTimeout(()=>controller.abort(),timeoutMs);
  // Fence every phase as well as the transport. A late result after timeout must
  // not dispatch a new phase even when fetch or a body stream ignores abort.
  const guardedFetch=async(url,opts)=>{
   if(controller.signal.aborted)throw Error('Cancelled');
   const combined=AbortSignal.any([controller.signal,opts.signal]);
   const request=Promise.resolve().then(()=>{if(controller.signal.aborted)throw Error('Cancelled');return fetchImpl(url,{...opts,signal:combined})});
   // A response arriving after local cancellation is not consumed. Best-effort
   // cancellation may itself fail or stall and is deliberately not awaited.
   request.then(response=>{if(controller.signal.aborted)try{response?.body?.cancel()?.catch(()=>{})}catch{}},()=>{});
   return waitForAbortable(controller.signal,()=>request);
  };
  const phase=operation=>waitForAbortable(controller.signal,operation);
  const result=await phase(()=>verifyProgressCatalogLabels({expected:PROGRESS_DEPLOYMENT_TARGET,
   resolveDeployment:()=>phase(()=>resolveProgressDeployment({token,fetchImpl:guardedFetch})),
   fetchManifest:()=>phase(()=>readProductionCatalogLabelManifest(guardedFetch)),
   fetchSourceCatalog:sha=>phase(async()=>{const [,games]=await Promise.all([verifyGithubLabelProducer(sha,guardedFetch),readGithubSourceCatalogWithTitles(sha,guardedFetch)]);return games})}));
  if(controller.signal.aborted)throw Error('Cancelled');
  return result;
 }catch{throw Error('Catalog label verification unavailable')}
 finally{controller.abort();if(timer!==undefined)clearTimeout(timer);if(onAbort)try{signal.removeEventListener('abort',onAbort)}catch{}}
}
module.exports={readVerifiedProgressCatalogLabels};
