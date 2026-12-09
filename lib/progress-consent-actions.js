'use strict';
// Experimental user-scoped adapter. Not wired to an account UI or production.
const {normalizeProgressNickname}=require('./progress-nickname');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid=value=>typeof value==='string' && UUID.test(value);
function validSignal(signal) {return signal && typeof signal.aborted==='boolean' && !signal.aborted && typeof signal.addEventListener==='function' && typeof signal.removeEventListener==='function';}
async function rpc(client,name,args,signal) {
  if (!client || typeof client.rpc !== 'function' || !validSignal(signal)) throw new Error('Consent unavailable');
  let onAbort;
  try {
    // A caller abort bounds the local wait even if a transport ignores it.
    // It cannot prevent or undo a transaction that reached the server.
    const aborted=new Promise((_,reject)=>{onAbort=()=>reject(new Error('Aborted'));signal.addEventListener('abort',onAbort,{once:true})});
    aborted.catch(()=>{});
    if(signal.aborted)throw new Error('Aborted');
    const request=client.rpc(name,args);
    if(!request || typeof request.abortSignal !== 'function' || signal.aborted) throw new Error('Unsupported client');
    const result=await Promise.race([request.abortSignal(signal),aborted]);
    if(signal.aborted || result?.error) throw new Error('Unconfirmed result');
    return result?.data;
  } catch { throw new Error('Consent unavailable'); }
  finally {if(onAbort)signal.removeEventListener('abort',onAbort);}
}
function parseView(data,userId) {
  if(!Array.isArray(data) || data.length!==1 || !isUuid(data[0]?.consent_version) || !(data[0].progress_epoch === null || isUuid(data[0].progress_epoch))) throw new Error('Consent unavailable');
  return Object.freeze({userId,version:data[0].consent_version,epoch:data[0].progress_epoch});
}
// Caller must independently verify userId and cancel on any auth change. Call
// before showing the confirmation, never silently prepare again after a click.
async function prepareProgressConsent(client,userId,signal) {
  if(!isUuid(userId)) throw new Error('Consent unavailable');
  return parseView(await rpc(client,'game9k_prepare_progress_consent',{p_expected_user_id:userId},signal),userId);
}
/**
 * The caller displays the captured view and obtains an explicit confirmation.
 * Enabling also requires a separate explicit self-declaration of age 13 or over;
 * this is not age verification or proof of legal consent.
 * Context must be a user-scoped progress context. On any error after dispatch,
 * keep progress paused: it may have committed despite the error. The returned
 * reconcile function fences older versions before reporting the observed state.
 * It can fail repeatedly; in that case progress remains paused. No action is
 * retried automatically. These adapters do not establish legal consent.
 */
async function changeProgressConsent({client,context,view,action,confirmed,ageConfirmed,nickname,signal}) {
  if(!view || !isUuid(view.userId) || !isUuid(view.version) || !(view.epoch===null || isUuid(view.epoch)) || !['enable','disable'].includes(action) || confirmed!==true || !validSignal(signal) || !context || typeof context.beginConsentChange !== 'function') throw new Error('Consent unavailable');
  if(action==='enable' && ageConfirmed!==true) throw new Error('Consent unavailable');
  const {userId,version,epoch}=view; // Capture before pausing or sending; never follow a mutable view.
  const safeNickname=action==='enable'?normalizeProgressNickname(nickname):null;
  if(action==='enable' && (epoch!==null || safeNickname===null)) throw new Error('Consent unavailable');
  const release=context.beginConsentChange();
  if(typeof release!=='function') throw new Error('Consent unavailable');
  try {
    const args=action==='enable' ? {p_confirm_13_plus:ageConfirmed,p_nickname:safeNickname,p_expected_user_id:userId,p_consent_version:version} : {p_expected_user_id:userId,p_progress_epoch:epoch,p_consent_version:version};
    const data=await rpc(client,action==='enable'?'game9k_enable_progress':'game9k_disable_progress',args,signal);
    if(action==='enable' ? data!==null : typeof data!=='boolean') throw new Error('Unconfirmed result');
    release();
    return {status:'applied',userId,enabled:action==='enable'};
  } catch {
    let busy=false,settled=false;
    return {status:'unknown', userId, async reconcile(reconcileSignal) {
      if(settled || busy || !validSignal(reconcileSignal)) return {status:'unknown'};
      busy=true;
      try {
        const viewNow=parseView(await rpc(client,'game9k_fence_progress_consent',{p_expected_user_id:userId},reconcileSignal),userId);
        settled=true;release();
        // This is a timestamp-free observation, not proof of permanent state.
        return {status:'observed',userId,enabled:viewNow.epoch!==null};
      } catch { return {status:'unknown'}; }
      finally {busy=false;}
    }};
  }
}
module.exports={prepareProgressConsent,changeProgressConsent};
