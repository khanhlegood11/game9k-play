'use strict';
// Experimental server-side reader; not wired to a job or a public endpoint.
// These identifiers are fixed for this repository and its production project.
const TEAM = 'team_qwBoqvYG76EyIovfuBjjcseT';
const PROJECT = 'prj_hZnPV1tZXSslH47FeBGAiuEqhzdG';
const ALIAS = 'game9k-play.vercel.app';
const REPO_ID = '1484901745';
const API = 'https://api.vercel.com';
const MAX_BODY = 1024 * 1024;
const DPL = /^dpl_[A-Za-z0-9]+$/;
const SHA = /^[a-f0-9]{40}$/;

async function getJson(url, token, fetchImpl) {
  let response;
  try {
    response = await fetchImpl(url, {method:'GET', headers:{Authorization:`Bearer ${token}`, Accept:'application/json', 'Cache-Control':'no-cache'}, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(15000)});
    if (!response.ok || response.redirected || !response.body || response.headers.get('content-type')?.toLowerCase().split(';')[0].trim() !== 'application/json') throw new Error('Invalid response');
    const length=response.headers.get('content-length');
    if (length !== null && (!/^\d+$/.test(length) || Number(length)>MAX_BODY)) throw new Error('Invalid response');
    const reader=response.body.getReader(); let size=0; const chunks=[];
    try {
      while (true) {
        const {done,value}=await reader.read();
        if (done) break;
        size+=value.byteLength;
        if (size>MAX_BODY) throw new Error('Invalid response');
        chunks.push(value);
      }
    } catch(error) { await reader.cancel().catch(()=>{}); throw error; }
    finally { reader.releaseLock(); }
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
  } catch {
    // Do not echo responses, headers, fetch errors or credentials to logs/callers.
    await response?.body?.cancel().catch(()=>{});
    throw new Error('Vercel verification unavailable');
  }
}

/** Token must be supplied from a trusted server-only secret store, never a
 * browser, request body, URL, logs or client bundle. It needs only the Vercel
 * read access for these endpoints. Call before and after catalog comparison.
 * Mocked tests are not proof of Vercel API semantics or production readiness. */
async function resolveProgressDeployment({token, fetchImpl=fetch} = {}) {
  if (typeof token !== 'string' || !/^[^\s\x00-\x1f\x7f]{1,4096}$/.test(token) || typeof fetchImpl !== 'function') throw new Error('Vercel verification unavailable');
  const alias=await getJson(`${API}/v4/aliases/${ALIAS}?teamId=${TEAM}&projectId=${PROJECT}`,token,fetchImpl);
  if (!alias || alias.alias !== ALIAS || alias.projectId !== PROJECT || !DPL.test(alias.deploymentId || '') || alias.deletedAt != null || alias.redirect || alias.microfrontends != null || (alias.deployment && alias.deployment.id !== alias.deploymentId)) throw new Error('Vercel verification unavailable');
  const d=await getJson(`${API}/v13/deployments/${alias.deploymentId}?teamId=${TEAM}&withGitRepoInfo=true`,token,fetchImpl);
  const meta=d?.meta, source=d?.gitSource;
  if (!d || d.id !== alias.deploymentId || d.projectId !== PROJECT || d.ownerId !== TEAM || d.readyState !== 'READY' || d.readySubstate !== 'PROMOTED' || d.target !== 'production' || d.source !== 'git' || d.deletedAt != null || d.aliasAssigned !== true || d.aliasError != null || !Array.isArray(d.alias) || !d.alias.includes(ALIAS) ||
      !source || source.type !== 'github' || source.ref !== 'main' || String(source.repoId) !== REPO_ID || !SHA.test(source.sha || '') ||
      !meta || meta.githubHost !== 'github.com' || meta.githubCommitOrg !== 'khanhlegood2' || meta.githubCommitRepo !== 'giochi-playcombo' || String(meta.githubCommitRepoId) !== REPO_ID || meta.githubCommitRef !== 'main' || meta.githubCommitSha !== source.sha) throw new Error('Vercel verification unavailable');
  return {id:d.id, projectId:PROJECT, alias:ALIAS, state:'READY', environment:'production', branch:'main', sha:source.sha};
}
const PROGRESS_DEPLOYMENT_TARGET=Object.freeze({projectId:PROJECT,alias:ALIAS});
module.exports = {resolveProgressDeployment, PROGRESS_DEPLOYMENT_TARGET};
