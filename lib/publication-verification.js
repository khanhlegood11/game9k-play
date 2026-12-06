'use strict';
const PRODUCTION_ORIGIN = 'https://game9k-play.vercel.app';
const SHA = /^[0-9a-f]{40}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A READY preview, an unpromoted production deploy, or a merge alone is not
// enough: inspect the current canonical production alias, then check ancestry.
async function verifyPublication(submission, getPR, compare, fetchManifest = fetch) {
  if (!UUID.test(submission?.id || '') || submission.status !== 'pr_merged') return {verified:false};
  const response = await fetchManifest(`${PRODUCTION_ORIGIN}/api/publication-manifest/${submission.id}/`, {
    headers:{'Cache-Control':'no-cache'}, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error('Production manifest unavailable');
  const {deployment, game} = await response.json();
  if (!deployment || deployment.environment !== 'production' || deployment.branch !== 'main' || !SHA.test(deployment.sha || '')) return {verified:false};
  if (!game || game.id !== `studio-${submission.id.toLowerCase()}` || game.url !== submission.url || game.img !== submission.img || game.titolo !== submission.titolo.trim() || game.desc !== submission.desc.trim() || game.categoria !== submission.categoria) return {verified:false};
  const pr = await getPR(submission);
  if (pr.status !== 'pr_merged' || !SHA.test(pr.mergeCommitSha || '')) return {verified:false};
  const relationship = await compare(pr.mergeCommitSha, deployment.sha);
  if (!['identical','ahead'].includes(relationship)) return {verified:false};
  return {verified:true, checkedAt:new Date().toISOString()};
}
module.exports = {verifyPublication, PRODUCTION_ORIGIN};
