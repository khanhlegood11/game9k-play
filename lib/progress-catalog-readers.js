'use strict';
// Experimental read-only adapters. They are not wired to any endpoint or job.
// Re-review and update pinned hashes when build or manifest producer code changes.
const {createHash} = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {extractGames} = require('../scripts/catalog-maintenance');
const {PRODUCTION_ORIGIN} = require('./publication-verification');
const REPOSITORY = 'khanhlegood2/giochi-playcombo';
const SCRIPT_HASHES = Object.freeze({
  'scripts/catalog-maintenance.js':'4b8204cd7625bc890c9d18a7680be34ec5edabd8a967ff4aad2afda0aea0729d',
  'scripts/prepare-next.js':'5a92e93412f4fe2ef6ef3af64f55cc538a41e0c029cb96a5db65d5531a3b770f',
});
// Pins are review gates, not signatures or build attestations. Changes to any
// file require independent review and a deliberate update to these constants.
const LABEL_PRODUCER_HASHES = Object.freeze({
  'app/api/progress-label-catalog-manifest/route.js':'75e5975b8f254f27fb494b52e2f4aa61f2dad5841f3d355d00772c09385944c9',
  'lib/progress-catalog-label-provenance.js':'a8c4d7ff54055ee32762377fa806c34b5b552e3a3f4e183c83a32f296182de79',
  'lib/progress-game-key.js':'f912ef90db1ebb1b97945f069b197460d2bc55ee9c03d80ce663431f6597f7a7',
});
const INDEX_LIMIT = 4 * 1024 * 1024;
const SCRIPT_LIMIT = 128 * 1024;
const MANIFEST_LIMIT = 24 * 1024 * 1024;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

async function boundedText(response, maxBytes, mediaType) {
  if (!response.ok || response.redirected || !response.body || response.headers.get('content-type')?.toLowerCase().split(';')[0].trim() !== mediaType) {
    await response.body?.cancel().catch(()=>{});
    throw new Error('Source unavailable');
  }
  const length = response.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) {
    await response.body.cancel();
    throw new Error('Source too large');
  }
  const reader=response.body.getReader(); const chunks=[]; let size=0;
  try {
    while (true) {
      const {done,value}=await reader.read();
      if(done) break;
      size += value.byteLength;
      if(size > maxBytes) throw new Error('Source too large');
      chunks.push(value);
    }
  } catch (error) { await reader.cancel().catch(()=>{}); throw error; }
  finally { reader.releaseLock(); }
  return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
}
async function request(url, accept, fetchImpl, maxBytes, type) {
  const response=await fetchImpl(url,{method:'GET',headers:{Accept:accept, 'Cache-Control':'no-cache'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  return boundedText(response,maxBytes,type);
}

// Only the exact pinned public repository and a full lowercase SHA are allowed.
// Game URLs extracted from the document are never fetched by this adapter.
async function readGithubSourceCatalogWithTitles(sha, fetchImpl=fetch) {
  if (typeof sha !== 'string' || !/^[0-9a-f]{40}$/.test(sha) || typeof fetchImpl !== 'function') throw new Error('Invalid source request');
  for (const [filename, expected] of Object.entries(SCRIPT_HASHES)) {
    const local = await fs.readFile(path.join(__dirname,'..',filename));
    if (hash(local) !== expected) throw new Error('Local build parser has changed');
  }
  const get=filename=>request(`https://api.github.com/repos/${REPOSITORY}/contents/${filename}?ref=${sha}`, 'application/vnd.github.raw+json', fetchImpl, filename === 'index.html' ? INDEX_LIMIT : SCRIPT_LIMIT, 'application/vnd.github.raw+json');
  const [html, parser, prepare] = await Promise.all([get('index.html'),get('scripts/catalog-maintenance.js'),get('scripts/prepare-next.js')]);
  if(hash(Buffer.from(parser,'utf8')) !== SCRIPT_HASHES['scripts/catalog-maintenance.js'] || hash(Buffer.from(prepare,'utf8')) !== SCRIPT_HASHES['scripts/prepare-next.js']) throw new Error('Source build scripts have changed');
  const games=extractGames(html);
  if(!Array.isArray(games) || games.length < 1 || games.length > 10000) throw new Error('Invalid source catalog');
  return games.map(game=>({url:game?.url,titolo:game?.titolo}));
}

// Check the reviewed manifest-producing source files at the same immutable
// commit and locally. This is not proof of the build process or deployed bytes.
async function verifyGithubLabelProducer(sha, fetchImpl=fetch) {
  if (typeof sha !== 'string' || !/^[0-9a-f]{40}$/.test(sha) || typeof fetchImpl !== 'function') throw new Error('Invalid source request');
  const entries=Object.entries(LABEL_PRODUCER_HASHES);
  for(const [filename,expected] of entries){
    const local=await fs.readFile(path.join(__dirname,'..',filename));
    if(hash(local)!==expected)throw new Error('Local label producer has changed');
  }
  const files=await Promise.all(entries.map(([filename])=>request(`https://api.github.com/repos/${REPOSITORY}/contents/${filename}?ref=${sha}`,'application/vnd.github.raw+json',fetchImpl,SCRIPT_LIMIT,'application/vnd.github.raw+json')));
  for(let i=0;i<entries.length;i++)if(hash(Buffer.from(files[i],'utf8'))!==entries[i][1])throw new Error('Label producer has changed');
}

async function readGithubSourceCatalog(sha, fetchImpl=fetch) {
  return (await readGithubSourceCatalogWithTitles(sha,fetchImpl)).map(game=>({url:game.url}));
}

// Fixed canonical endpoint; no caller-provided hostname or URL is accepted.
async function readProductionCatalogManifest(fetchImpl=fetch) {
  if(typeof fetchImpl !== 'function') throw new Error('Invalid manifest request');
  const body=await request(`${PRODUCTION_ORIGIN}/api/progress-catalog-manifest/`, 'application/json', fetchImpl, MANIFEST_LIMIT, 'application/json');
  try { return JSON.parse(body); } catch { throw new Error('Invalid manifest'); }
}
// Fixed endpoint; deployments without the new route fail closed.
// This helper cannot authenticate the manifest producer or Vercel deployment.
async function readProductionCatalogLabelManifest(fetchImpl=fetch) {
  if(typeof fetchImpl !== 'function') throw new Error('Invalid manifest request');
  const body=await request(`${PRODUCTION_ORIGIN}/api/progress-label-catalog-manifest/`, 'application/json', fetchImpl, MANIFEST_LIMIT, 'application/json');
  try { return JSON.parse(body); } catch { throw new Error('Invalid manifest'); }
}
module.exports = {readGithubSourceCatalog, readGithubSourceCatalogWithTitles, verifyGithubLabelProducer, readProductionCatalogManifest, readProductionCatalogLabelManifest};
