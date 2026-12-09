'use strict';
// UI sanity check only: server-side authentication, GitHub checks and RLS are
// still the authority. Never accept a response for a different PR.
const canonical = /^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/[1-9]\d*$/;
const isCanonicalPRUrl = value => typeof value === 'string' && canonical.test(value);
function validManagePRResponse(result, expectedUrl) {
  return isCanonicalPRUrl(expectedUrl)
    && !!result && typeof result === 'object' && !Array.isArray(result)
    && result.url === expectedUrl
    && ['pr_open','pr_closed','pr_merged'].includes(result.status)
    && typeof result.sha === 'string' && /^[0-9a-f]{40}$/i.test(result.sha)
    && typeof result.commentFailed === 'boolean';
}
module.exports = {validManagePRResponse,isCanonicalPRUrl};
