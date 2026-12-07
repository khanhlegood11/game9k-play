#!/usr/bin/env node
'use strict';
// Read-only diagnostic. A self-reported manifest is NOT deployment attestation.
const {readProductionCatalogLabelManifest,readGithubSourceCatalogWithTitles,verifyGithubLabelProducer}=require('../lib/progress-catalog-readers');
const {createProgressCatalogLabelManifest}=require('../lib/progress-catalog-label-provenance');
const {waitForAbortable}=require('../lib/progress-abort-wait');
const {createGithubCliFetch}=require('./check-family-catalog-source');
function snapshot(manifest){
 if(!manifest||typeof manifest!=='object'||Array.isArray(manifest)||Object.keys(manifest).sort().join(',')!=='deployment,games'||!manifest.deployment||typeof manifest.deployment!=='object'||Array.isArray(manifest.deployment)||Object.keys(manifest.deployment).sort().join(',')!=='branch,environment,id,sha'||!Array.isArray(manifest.games)||manifest.games.some(g=>!g||typeof g!=='object'||Array.isArray(g)||Object.keys(g).sort().join(',')!=='titolo,url'))throw Error('Catalog comparison unavailable');
 return createProgressCatalogLabelManifest(manifest.games,manifest.deployment);
}
function equal(a,b){return JSON.stringify(a)===JSON.stringify(b)}
/**
 * Server-controlled dependencies only; no URL or user information input.
 * Double reads cannot prove current alias, PROMOTED status or deployed bytes.
 */
async function compareFamilyCatalogManifest({fetchPublic=fetch,createSourceFetch=createGithubCliFetch,signal,timeoutMs=30000}={}){
 const controller=new AbortController();let timer,onAbort;
 try{
  if(typeof fetchPublic!=='function'||typeof createSourceFetch!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000||(signal!==undefined&&(!signal||typeof signal.aborted!=='boolean'||typeof signal.addEventListener!=='function'||typeof signal.removeEventListener!=='function'))||signal?.aborted)throw Error('Invalid configuration');
  if(signal){onAbort=()=>controller.abort();signal.addEventListener('abort',onAbort,{once:true});if(signal.aborted)controller.abort()}
  timer=setTimeout(()=>controller.abort(),timeoutMs);
  const phase=fn=>waitForAbortable(controller.signal,fn);
  const guarded=fetcher=>async(url,opts)=>{
   if(controller.signal.aborted)throw Error('Cancelled');const combined=AbortSignal.any([controller.signal,opts.signal]);
   const request=Promise.resolve().then(()=>{if(controller.signal.aborted)throw Error('Cancelled');return fetcher(url,{...opts,signal:combined})});
   request.then(response=>{if(controller.signal.aborted)try{response?.body?.cancel()?.catch(()=>{})}catch{}},()=>{});
   return phase(()=>request);
  };
  const first=snapshot(await phase(()=>readProductionCatalogLabelManifest(guarded(fetchPublic))));
  const sha=first.deployment.sha,sourceFetch=createSourceFetch(sha);if(typeof sourceFetch!=='function')throw Error('Invalid source');
  const [source]=await phase(()=>Promise.all([readGithubSourceCatalogWithTitles(sha,guarded(sourceFetch)),verifyGithubLabelProducer(sha,guarded(sourceFetch))]));
  const sourceManifest=createProgressCatalogLabelManifest(source,first.deployment);if(!equal(first,sourceManifest))throw Error('Mismatch');
  const second=snapshot(await phase(()=>readProductionCatalogLabelManifest(guarded(fetchPublic))));
  if(!equal(first,second)||controller.signal.aborted)throw Error('Changed');
  return {sha,count:source.length};
 }catch{throw Error('Catalog comparison unavailable')}
 finally{controller.abort();if(timer!==undefined)clearTimeout(timer);if(onAbort)try{signal.removeEventListener('abort',onAbort)}catch{}}
}
async function main(){
 if(process.argv.length!==2)throw Error('Invalid arguments');const result=await compareFamilyCatalogManifest();
 console.log(`Public manifest matched GitHub source twice: ${result.count} entries at self-reported ${result.sha}. This does not verify Vercel deployment, build attestation or game safety.`);
}
if(require.main===module)main().catch(()=>{console.error('Catalog comparison unavailable. Check manifest, network, gh access and source pins.');process.exitCode=1});
module.exports={compareFamilyCatalogManifest};
