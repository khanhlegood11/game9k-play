// Illustrative, in-memory demo milestones only. These are not a rewards policy,
// an authenticated score, proof of completion or a promise of future benefits.
const SAMPLE_MILESTONES = Object.freeze([4, 10, 25, 50]);
function getSampleMilestoneProgress(points) {
  if (!Number.isSafeInteger(points) || points < 0) throw new RangeError('Invalid sample points');
  let achieved = null;
  let next = null;
  for (const threshold of SAMPLE_MILESTONES) {
    if (points >= threshold) achieved = threshold;
    else { next = threshold; break; }
  }
  return Object.freeze({ achieved, next });
}
module.exports = { SAMPLE_MILESTONES, getSampleMilestoneProgress };
