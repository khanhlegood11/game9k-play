'use strict';
// Experimental coordinator only: no network implementation or catalog wiring.
// An iframe start is unverified and never proves completion.
const {progressGameKey} = require('./progress-game-key');
const {waitForAbortable} = require('./progress-abort-wait');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function snapshot(getContext) {
  try {
    const c=getContext();
    if (!c) return null;
    // Capture each value once: only the values validated here can be sent.
    const {enabled,userId,epoch,revision}=c;
    if (enabled !== true || typeof userId !== 'string' || !UUID.test(userId) || typeof epoch !== 'string' || !UUID.test(epoch) || !Number.isSafeInteger(revision) || revision < 0) return null;
    return {userId,epoch,revision};
  } catch { return null; }
}
function matches(a,b) { return !!a && !!b && a.userId===b.userId && a.epoch===b.epoch && a.revision===b.revision; }

/**
 * getContext must expose verified local session/opt-in state and increase its
 * revision whenever identity, session or consent changes, even if it changes
 * back. subscribe must synchronously register an invalidation callback and
 * return an unsubscribe function. send must use the original authenticated
 * user's bound session, verify expectedUserId and never silently use a newer
 * user's credentials. The server independently checks auth and opt-in epoch.
 * The provided experimental sender relies on the draft SQL identity check;
 * an experimental context exists separately, but production wiring and auth
 * handling still require end-to-end validation and independent review.
 *
 * launch runs immediately and must synchronously return literal true after the
 * host accepts the launch request. Any other result skips bookkeeping; promise
 * results are returned to the caller, who must handle them. This is a local
 * signal, not proof the game loaded, was played, or was completed. tracking is
 * a promise of a non-sensitive status for future UI; callers must not block the
 * game on it. 'cancelled' only suppresses the local result; the server may
 * already have committed. There is no deadline unless context is invalidated.
 * No retries, local queue, URL, token or error details are stored.
 */
function startGameAndTrack({launch, gameUrl, getContext, subscribe, send, cryptoApi=globalThis.crypto}) {
  const initial=typeof getContext === 'function' ? snapshot(getContext) : null;
  const launchResult=launch(); // launch errors remain launch errors; no tracking on failure
  const tracking=Promise.resolve().then(async()=>{
    if (launchResult !== true || !initial) return 'skipped';
    if (typeof subscribe !== 'function' || typeof send !== 'function') return 'unavailable';
    let unsubscribe; const controller=new AbortController();
    try {
      unsubscribe=subscribe(()=>controller.abort());
      if (typeof unsubscribe !== 'function') return 'unavailable';
      if (controller.signal.aborted || !matches(initial,snapshot(getContext))) return 'cancelled';
      const gameKey=await waitForAbortable(controller.signal,()=>{
        if (!matches(initial,snapshot(getContext))) throw Error('Context changed');
        return progressGameKey(gameUrl,cryptoApi);
      });
      if (controller.signal.aborted || !matches(initial,snapshot(getContext))) return 'cancelled';
      const recorded=await waitForAbortable(controller.signal,()=>{
        if (!matches(initial,snapshot(getContext))) throw Error('Context changed');
        return send({gameKey,expectedUserId:initial.userId,epoch:initial.epoch,signal:controller.signal});
      });
      if (controller.signal.aborted || !matches(initial,snapshot(getContext))) return 'cancelled';
      return recorded === true ? 'recorded' : recorded === false ? 'not-awarded' : 'unavailable';
    } catch { return controller.signal.aborted || !matches(initial,snapshot(getContext)) ? 'cancelled' : 'unavailable'; }
    finally { if (typeof unsubscribe === 'function') try { unsubscribe(); } catch {} }
  });
  return {launchResult,tracking};
}
module.exports={startGameAndTrack};
