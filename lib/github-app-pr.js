'use strict';
const crypto = require('node:crypto');
const { addSubmissionToCatalog, validateSubmission } = require('./submission-catalog');
const { extractGames } = require('../scripts/catalog-maintenance');
const OWNER = 'khanhlegood2', REPO = 'giochi-playcombo';
const base = `/repos/${OWNER}/${REPO}`;

function configFromEnv(env) {
  const { GITHUB_APP_ID: appId, GITHUB_APP_INSTALLATION_ID: installationId, GITHUB_APP_PRIVATE_KEY: key } = env;
  if (!/^\d+$/.test(appId || '') || !/^\d+$/.test(installationId || '') || !key) throw new Error('GitHub App is not configured');
  return { appId, installationId, key: key.replace(/\\n/g, '\n') };
}
function appJwt(config) {
  const now = Math.floor(Date.now() / 1000);
  const part = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const payload = `${part({alg:'RS256',typ:'JWT'})}.${part({iat:now-60,exp:now+540,iss:config.appId})}`;
  return `${payload}.${crypto.sign('RSA-SHA256', Buffer.from(payload), config.key).toString('base64url')}`;
}
async function api(path, token, method='GET', body) {
  const response = await fetch('https://api.github.com' + path, {
    method, headers: { Accept:'application/vnd.github+json', Authorization:`Bearer ${token}`, 'X-GitHub-Api-Version':'2022-11-28', 'Content-Type':'application/json' },
    ...(body ? {body:JSON.stringify(body)} : {}), signal: AbortSignal.timeout(20000), redirect:'error'
  });
  if (!response.ok) { const e = new Error(`GitHub request failed (${response.status})`); e.status = response.status; throw e; }
  return response.status === 204 ? null : response.json();
}
async function installationToken(config) {
  const result = await api(`/app/installations/${config.installationId}/access_tokens`, appJwt(config), 'POST', {repositories:[REPO], permissions:{contents:'write',pull_requests:'write'}});
  return result.token;
}
async function content(path, ref, token) {
  const data = await api(`${base}/contents/${path}?ref=${encodeURIComponent(ref)}`, token);
  if (data.encoding !== 'base64' || typeof data.content !== 'string') throw new Error('Unsupported GitHub file content');
  return Buffer.from(data.content, 'base64').toString('utf8');
}
async function createSubmissionPR(submission, config) {
  validateSubmission(submission);
  const token = await installationToken(config);
  const branch = `studio/submission-${submission.id.toLowerCase()}`;
  let branchExists = false;
  try { await api(`${base}/git/ref/heads/${branch}`, token); branchExists = true; }
  catch (e) { if (e.status !== 404) throw e; }
  if (!branchExists) {
    const ref = await api(`${base}/git/ref/heads/main`, token);
    const commit = await api(`${base}/git/commits/${ref.object.sha}`, token);
    const [html, translationsText] = await Promise.all([content('index.html', ref.object.sha, token), content('data/descriptions-vi.json', ref.object.sha, token)]);
    const newHtml = addSubmissionToCatalog(html, submission);
    const translations = JSON.parse(translationsText);
    if (Object.prototype.hasOwnProperty.call(translations, submission.url)) throw new Error('Translation entry already exists');
    translations[submission.url] = { source: submission.desc.trim(), vi: 'Chưa có bản dịch tiếng Việt cho mô tả này.' };
    const tree = await api(`${base}/git/trees`, token, 'POST', {base_tree:commit.tree.sha,tree:[
      {path:'index.html',mode:'100644',type:'blob',content:newHtml},
      {path:'data/descriptions-vi.json',mode:'100644',type:'blob',content:JSON.stringify(translations,null,2)+'\n'}
    ]});
    const created = await api(`${base}/git/commits`, token, 'POST', {message:`Add studio game ${submission.id}`,tree:tree.sha,parents:[ref.object.sha]});
    try { await api(`${base}/git/refs`, token, 'POST', {ref:`refs/heads/${branch}`,sha:created.sha}); }
    catch (e) { if (e.status !== 422) throw e; }
  }
  // Only use a pre-existing deterministic branch if it actually contains this submission.
  const branchHtml = await content('index.html', branch, token);
  const game = extractGames(branchHtml).find(g => g.id === `studio-${submission.id.toLowerCase()}`);
  if (!game || game.titolo !== submission.titolo.trim() || game.url !== submission.url || game.img !== submission.img || game.desc !== submission.desc.trim() || game.categoria !== submission.categoria) throw new Error('Existing submission branch does not match; manual review required');
  const find = async () => (await api(`${base}/pulls?state=all&head=${OWNER}:${encodeURIComponent(branch)}&base=main&per_page=100`, token));
  let pulls = await find();
  if (!pulls.length) {
    try { pulls = [await api(`${base}/pulls`,token,'POST',{title:`Game submission ${submission.id}`,head:branch,base:'main',body:'Studio submission awaiting human review. Check game rights, safety, embedding, and Vietnamese description before merging. Only merging publishes the game.'})]; }
    catch (e) { if (e.status !== 422) throw e; pulls = await find(); }
  }
  if (pulls.length !== 1 || !/^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/\d+$/.test(pulls[0].html_url)) throw new Error('Could not identify the submission PR');
  if (pulls[0].state !== 'open' && !pulls[0].merged_at) throw new Error('Submission PR was closed without merging; manual review required');
  return pulls[0].html_url;
}
module.exports = { configFromEnv, appJwt, createSubmissionPR };

// Restrict management to the exact PR and branch generated for this submission.
async function manageSubmissionPR(submission, config, action, expectedSha) {
  const id = submission?.id;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || '')) throw new Error('Invalid submission ID');
  const match = /^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/([1-9]\d*)$/.exec(submission.pr_url || '');
  if (!match || !['sync','merge','close'].includes(action)) throw new Error('Invalid PR or action');
  const token = await installationToken(config), number = match[1];
  const get = async () => {
    const pr = await api(`${base}/pulls/${number}`,token);
    if (pr.html_url !== submission.pr_url || pr.base?.repo?.full_name !== `${OWNER}/${REPO}` || pr.base?.ref !== 'main' || pr.head?.repo?.full_name !== `${OWNER}/${REPO}` || pr.head?.ref !== `studio/submission-${id.toLowerCase()}` || !/^[0-9a-f]{40}$/i.test(pr.head?.sha || '')) throw new Error('PR does not match this submission');
    return pr;
  };
  let pr = await get();
  // Never convert a closed PR into a merge, or a merged PR into a rejection.
  if (action !== 'sync' && pr.state === 'open') {
    if (action === 'merge') {
      if (!/^[0-9a-f]{40}$/i.test(expectedSha || '') || pr.head.sha !== expectedSha) throw new Error('PR head changed; review it again');
      const result = await api(`${base}/pulls/${number}/merge`,token,'PUT',{sha:expectedSha,merge_method:'merge'});
      if (result?.merged !== true) throw new Error('GitHub did not merge PR');
    } else {
      await api(`${base}/pulls/${number}`,token,'PATCH',{state:'closed'});
    }
    pr = await get();
  }
  const status = pr.merged_at ? 'pr_merged' : pr.state === 'closed' ? 'pr_closed' : pr.state === 'open' ? 'pr_open' : null;
  if (!status) throw new Error('Unknown PR state');
  return {status, sha:pr.head.sha, url:pr.html_url};
}
module.exports.manageSubmissionPR = manageSubmissionPR;
