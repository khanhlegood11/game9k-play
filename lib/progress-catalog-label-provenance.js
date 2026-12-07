'use strict';
// Experimental, dependency-injected verifier. No endpoint or job is wired.
const {validateProgressGameUrl}=require('./progress-game-key');
const SHA=/^[0-9a-f]{40}$/,DEPLOYMENT=/^dpl_[a-zA-Z0-9]+$/,PROJECT=/^prj_[a-zA-Z0-9]+$/;
const unavailable=()=>Error('Catalog labels unavailable');
function canonicalGames(games,strict=false){
 if(!Array.isArray(games)||games.length<1||games.length>10000)throw unavailable();
 const out=[],titles=new Map();
 for(const game of games){
  if(!game||typeof game!=='object'||Array.isArray(game)||(strict&&Object.keys(game).sort().join(',')!=='titolo,url'))throw unavailable();
  const url=validateProgressGameUrl(game.url),titolo=game.titolo;
  if(typeof titolo!=='string'||titolo.length>200||!titolo.trim()||/[\u0000-\u001f\u007f]/.test(titolo))throw unavailable();
  if(titles.has(url)&&titles.get(url)!==titolo)throw unavailable();
  titles.set(url,titolo);out.push({url,titolo});
 }
 out.sort((a,b)=>a.url<b.url?-1:a.url>b.url?1:a.titolo<b.titolo?-1:a.titolo>b.titolo?1:0);
 return out;
}
function deploymentInfo(d){
 if(!d||typeof d.id!=='string'||!DEPLOYMENT.test(d.id)||typeof d.sha!=='string'||!SHA.test(d.sha)||d.branch!=='main'||d.environment!=='production')throw unavailable();
 return {id:d.id,sha:d.sha,branch:'main',environment:'production'};
}
function expectedConfig(e){
 if(!e||typeof e.projectId!=='string'||!PROJECT.test(e.projectId)||typeof e.alias!=='string'||e.alias.length>253||!e.alias.split('.').every(label=>label.length<=63&&/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)))throw unavailable();
 return {projectId:e.projectId,alias:e.alias};
}
function observation(d,expected){
 const identity=deploymentInfo(d);
 if(d.projectId!==expected.projectId||d.alias!==expected.alias||d.state!=='READY')throw unavailable();
 return {...identity,projectId:d.projectId,alias:d.alias,state:d.state};
}
function same(a,b){return Object.keys(a).every(k=>a[k]===b[k])}
function createProgressCatalogLabelManifest(games,deployment){
 return {deployment:deploymentInfo(deployment),games:canonicalGames(games)};
}
/**
 * The returned fields are NOT independently authenticated by this helper.
 * The server-controlled expected project and alias must not come from a user.
 * resolveDeployment must authenticate the provider's API and resolve the current
 * canonical alias to a production PROMOTED deployment, including project and
 * main-branch commit; READY alone is insufficient. fetchManifest must read only
 * the fixed canonical HTTPS origin, without redirects/caching, with bounded
 * content and a deadline. fetchSourceCatalog must use a vetted parser on the
 * immutable commit from the fixed repository, with bounded authenticated reads.
 * Dependencies must not fetch game URLs. The producer, API responses, source
 * parser, deployment policy and token access need independent security review.
 * There is no trust proof, service role, write, endpoint, cache or scheduler.
 * Provider state may change immediately after the last check; consumers must
 * invalidate and reverify. Titles and review are not content-safety guarantees.
 */
async function verifyProgressCatalogLabels({expected,resolveDeployment,fetchManifest,fetchSourceCatalog}={}){
 const config=expectedConfig(expected);
 if([resolveDeployment,fetchManifest,fetchSourceCatalog].some(fn=>typeof fn!=='function'))throw unavailable();
 const before=observation(await resolveDeployment(),config);
 const manifest=await fetchManifest();
 if(!manifest||typeof manifest!=='object'||!same(deploymentInfo(manifest.deployment),before))throw unavailable();
 const published=canonicalGames(manifest.games,true);
 const source=canonicalGames(await fetchSourceCatalog(before.sha));
 if(source.length!==published.length||source.some((row,i)=>row.url!==published[i].url||row.titolo!==published[i].titolo))throw unavailable();
 const after=observation(await resolveDeployment(),config);if(!same(before,after))throw unavailable();
 return Object.freeze({catalogSha:before.sha,games:Object.freeze(source.map(row=>Object.freeze({...row})))});
}
module.exports={createProgressCatalogLabelManifest,verifyProgressCatalogLabels};
