'use strict';
// The route authenticates the admin before calling this coordinator. A PR
// already recorded as open is verified, not created again or re-finalized.
async function verifyOrFinishClaim({submission,config,adminId,createPR,finish}) {
  if (!submission || !['pr_open','pr_creating'].includes(submission.status) || typeof createPR !== 'function' || typeof finish !== 'function') throw Error('Invalid submission claim');
  const wasOpen = submission.status === 'pr_open';
  if (wasOpen && !/^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/[1-9]\d*$/.test(submission.pr_url || '')) throw Error('Invalid existing submission PR');
  const url = await createPR(submission,config,adminId);
  if (typeof url !== 'string' || !/^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/[1-9]\d*$/.test(url) || (wasOpen && url !== submission.pr_url)) throw Error('Submission PR mismatch');
  if (!wasOpen) await finish(submission.id,url);
  return url;
}
module.exports = {verifyOrFinishClaim};
