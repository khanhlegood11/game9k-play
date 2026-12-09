'use strict';
const PRODUCTION_ORIGIN = 'https://game9k-play.vercel.app';
const SHA = /^[0-9a-f]{40}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    return parseManifest(response);
  }
  const first = await readManifest();
  if (!matchingManifest(first, submission)) return {verified:false};
  const pr = await getPR(submission);
  if (pr.status !== 'pr_merged' || !SHA.test(pr.mergeCommitSha || '')) return {verified:false};
  const relationship = await compare(pr.mergeCommitSha, first.deployment.sha);
  if (!['identical','ahead'].includes(relationship)) return {verified:false};
  const second = await readManifest();
  // An inconsistent second observation is inconclusive, not proof that the
  // game is absent. The caller must not persist it as a negative observation.
  if (!matchingManifest(second, submission) || second.deployment.sha !== first.deployment.sha) throw new Error('Production changed during verification');
  return {verified:true, checkedAt:new Date().toISOString()};
}
module.exports = {verifyPublication, PRODUCTION_ORIGIN};
