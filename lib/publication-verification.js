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

// Two matching point-in-time observations reduce the chance of accepting a
// deployment that changed while GitHub was checked. They are not attestation.
async function verifyPublication(submission, getPR, compare, fetchManifest = fetch) {
  if (!UUID.test(submission?.id || '') || submission.status !== 'pr_merged') return {verified:false};
  async function readManifest() {
    const response = await fetchManifest(`${PRODUCTION_ORIGIN}/api/publication-manifest/${submission.id}/`, {
      headers:{'Cache-Control':'no-cache'}, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error('Production manifest unavailable');
    return response.json();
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
