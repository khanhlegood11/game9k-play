'use strict';
const PRODUCTION_ORIGIN = 'https://game9k-play.vercel.app';
const SHA = /^[0-9a-f]{40}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Missing/malformed fields are an unavailable verification, not evidence that
// the game is absent. An explicit null game is a valid negative observation.
function validateManifest(manifest) {
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!object(manifest) || !object(manifest.deployment) ||
      typeof manifest.deployment.id !== 'string' || !/^dpl_[A-Za-z0-9]+$/.test(manifest.deployment.id) ||
      typeof manifest.deployment.environment !== 'string' || !manifest.deployment.environment ||
      typeof manifest.deployment.branch !== 'string' || !manifest.deployment.branch ||
      typeof manifest.deployment.sha !== 'string' || !SHA.test(manifest.deployment.sha) ||
      !Object.hasOwn(manifest,'game')) throw new Error('Production manifest unavailable');
  if (manifest.game !== null && (!object(manifest.game) ||
      ['id','url','img','titolo','desc','categoria'].some(key => typeof manifest.game[key] !== 'string'))) {
    throw new Error('Production manifest unavailable');
  }
  return manifest;
}

function matchingManifest(manifest, submission) {
  const {deployment, game} = manifest || {};
  return !!deployment && deployment.environment === 'production' && deployment.branch === 'main' && SHA.test(deployment.sha || '')
    && !!game && game.id === `studio-${submission.id.toLowerCase()}` && game.url === submission.url && game.img === submission.img
    && game.titolo === submission.titolo.trim() && game.desc === submission.desc.trim() && game.categoria === submission.categoria;
}

// A single game and deployment record are small; cap decoded bytes even when
// content-length is missing or wrong. Never include response data in errors.
const MANIFEST_LIMIT = 256 * 1024;
async function parseManifest(response) {
  if (!response?.ok || response.redirected || !response.body || response.headers?.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    if (response?.body) void response.body.cancel().catch(()=>{});
    throw new Error('Production manifest unavailable');
  }
  const length = response.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MANIFEST_LIMIT)) {
    void response.body.cancel().catch(()=>{});
    throw new Error('Production manifest unavailable');
  }
  const reader = response.body.getReader(); const chunks=[]; let size=0;
  try {
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      size+=value.byteLength;
      if (size>MANIFEST_LIMIT) throw new Error('Response too large');
      chunks.push(value);
    }
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
  } catch {
    void reader.cancel().catch(()=>{});
    throw new Error('Production manifest unavailable');
  } finally { reader.releaseLock(); }
}

// Two matching point-in-time observations reduce the chance of accepting a
// deployment that changed while GitHub was checked. They are not attestation.
async function verifyPublication(submission, getPR, compare, fetchManifest = fetch) {
  if (!UUID.test(submission?.id || '') || submission.status !== 'pr_merged') return {verified:false};
  async function readManifest() {
    const response = await fetchManifest(`${PRODUCTION_ORIGIN}/api/publication-manifest/${submission.id}/`, {
      headers:{'Cache-Control':'no-cache'}, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000)
    });
    return validateManifest(await parseManifest(response));
  }
  const first = await readManifest();
  if (!matchingManifest(first, submission)) return {verified:false};
  const pr = await getPR(submission);
  if (!pr || !['pr_open','pr_closed','pr_merged'].includes(pr.status)) throw new Error('GitHub PR unavailable');
  if (pr.status !== 'pr_merged') return {verified:false};
  if (typeof pr.mergeCommitSha !== 'string' || !SHA.test(pr.mergeCommitSha)) throw new Error('GitHub PR unavailable');
  const relationship = await compare(pr.mergeCommitSha, first.deployment.sha);
  if (!['identical','ahead','behind','diverged'].includes(relationship)) throw new Error('GitHub comparison unavailable');
  if (!['identical','ahead'].includes(relationship)) return {verified:false};
  const second = await readManifest();
  // An inconsistent second observation is inconclusive, not proof that the
  // game is absent. The caller must not persist it as a negative observation.
  if (!matchingManifest(second, submission) || second.deployment.sha !== first.deployment.sha || second.deployment.id !== first.deployment.id) throw new Error('Production changed during verification');
  return {verified:true, checkedAt:new Date().toISOString()};
}
module.exports = {verifyPublication, PRODUCTION_ORIGIN};
