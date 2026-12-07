'use strict';
// Unwired experimental display mapping. Never fetch or return game URLs.
const {progressGameKey,validateProgressGameUrl}=require('./progress-game-key');
const SHA=/^[0-9a-f]{40}$/,KEY=/^[0-9a-f]{64}$/,UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * `catalogSha` and `games` must come from a host-verified, complete immutable
 * catalog for that SHA, not data from the browser or an unverified manifest.
 * Hashing validates identity only; it does not authenticate provenance, review
 * quality or external content. A caller must discard the result if account,
 * link, review, catalog, or lifecycle changes while hashing or before display.
 * Render labels as text, never HTML; no network or persistent cache is used.
 */
async function labelCuratedCatalogPage({page,catalogSha,games,cryptoApi=globalThis.crypto}={}){
 if(typeof catalogSha!=='string'||!SHA.test(catalogSha)||!Array.isArray(games)||games.length<1||games.length>10000||!page||page.status!=='ok'||!Array.isArray(page.items)||page.items.length>8)throw Error('Catalog labels unavailable');
 // Snapshot all inputs before the first await; never retain mutable caller objects.
 const rows=page.items.map(item=>{
  if(!item||typeof item.gameId!=='string'||!KEY.test(item.gameId)||item.catalogSha!==catalogSha||typeof item.curationEpoch!=='string'||!UUID.test(item.curationEpoch)||typeof item.reviewRevision!=='string'||!UUID.test(item.reviewRevision))throw Error('Catalog labels unavailable');
  return {gameId:item.gameId,curationEpoch:item.curationEpoch,reviewRevision:item.reviewRevision};
 });
 if(new Set(rows.map(row=>row.gameId)).size!==rows.length)throw Error('Catalog labels unavailable');
 const catalog=games.map(game=>{
  const url=validateProgressGameUrl(game?.url),title=game?.titolo;
  if(typeof title!=='string'||title.length>200||!title.trim()||/[\u0000-\u001f\u007f]/.test(title))throw Error('Catalog labels unavailable');
  return {url,title:title.trim()};
 });
 const indexed=new Map();
 for(const entry of catalog){
  const key=await progressGameKey(entry.url,cryptoApi),prior=indexed.get(key);
  if(prior && prior.url!==entry.url)throw Error('Catalog labels unavailable');
  // Duplicates with conflicting titles are ambiguous: do not choose one.
  if(prior&&prior.title!==entry.title)prior.ambiguous=true;
  else if(!prior)indexed.set(key,{...entry,ambiguous:false});
 }
 return Object.freeze(rows.map(row=>{
  const match=indexed.get(row.gameId);if(!match||match.ambiguous)throw Error('Catalog labels unavailable');
  return Object.freeze({...row,title:match.title});
 }));
}
module.exports={labelCuratedCatalogPage};
