'use strict';
// Experimental server-only composition: no endpoint, job, writes or cache.
const {resolveProgressDeployment,PROGRESS_DEPLOYMENT_TARGET}=require('./progress-vercel-resolver');
const {readGithubSourceCatalogWithTitles,readProductionCatalogLabelManifest}=require('./progress-catalog-readers');
const {verifyProgressCatalogLabels}=require('./progress-catalog-label-provenance');
/**
 * A future trusted server must acquire a least-privilege Vercel read credential
 * from a server-side secret store. Do not accept token or fetchImpl from browser
 * requests, URLs or untrusted callers; never log them. The label-manifest route
 * is not deployed or verified by this module. Successful comparisons rely on authenticated
 * Vercel/GitHub transport, trust in the producer, and independent review of
 * provider semantics. A pair of observations is not an atomic lease. Returned
 * URLs are for server-side matching only; never fetch games or expose secrets.
 * This prototype has no live API validation or operational timeout guarantee
 * if a transport ignores its AbortSignal.
 */
async function readVerifiedProgressCatalogLabels({token,fetchImpl=fetch}={}){
 try{
  if(typeof fetchImpl!=='function')throw Error('Invalid configuration');
  return await verifyProgressCatalogLabels({expected:PROGRESS_DEPLOYMENT_TARGET,
   resolveDeployment:()=>resolveProgressDeployment({token,fetchImpl}),
   fetchManifest:()=>readProductionCatalogLabelManifest(fetchImpl),
   fetchSourceCatalog:sha=>readGithubSourceCatalogWithTitles(sha,fetchImpl)});
 }catch{throw Error('Catalog label verification unavailable')}
}
module.exports={readVerifiedProgressCatalogLabels};
