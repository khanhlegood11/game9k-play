'use strict';
// Unwired prototype: a user-scoped Supabase client only, never service role.
// No consent UI, persistence, game recording or production rollout is provided.
const {waitForAbortable}=require('./progress-abort-wait');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function createProgressContext(client) {
  let revision=0, current=null, active=false, disposed=false, authSubscription=null, timer=null, paused=0;
  const listeners=new Set(), refreshes=new Set();
  function notify() { for(const fn of [...listeners]) { try { fn(); } catch {} } }
  function invalidate() {
    if(disposed) return;
    if(timer !== null) clearTimeout(timer);
    timer=null; const invalidatedRevision=++revision;
    for(const controller of refreshes) controller.abort();
    refreshes.clear();
    current=null;
    notify();
    return invalidatedRevision;
  }
  function getContext() { return current ? {...current} : null; }
  function subscribe(listener) {
    if (disposed || typeof listener !== 'function') throw new Error('Progress context unavailable');
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
  async function refresh() {
    if(!active || disposed || paused) return false;
    const observed=invalidate();
    if(!active || disposed || paused || revision !== observed) return false;
    const controller=new AbortController();
    refreshes.add(controller);
    try {
      // getUser performs server verification; do not trust an auth event's user.
      const auth=await waitForAbortable(controller.signal,()=>client.auth.getUser());
      if(disposed || !active || paused || revision !== observed || auth?.error) return false;
      const id=auth?.data?.user?.id;
      if(typeof id !== 'string' || !UUID.test(id)) return false;
      const profile=await waitForAbortable(controller.signal,()=>client.from('game9k_progress_profiles').select('user_id,progress_epoch').eq('user_id',id).maybeSingle());
      if(disposed || !active || paused || revision !== observed || profile?.error || profile?.data?.user_id !== id || typeof profile.data.progress_epoch !== 'string' || !UUID.test(profile.data.progress_epoch)) return false;
      current={enabled:true,userId:id,epoch:profile.data.progress_epoch,revision:observed};
      notify();
      return !disposed && active && !paused && revision === observed && current !== null;
    } catch { return false; }
    finally { refreshes.delete(controller); }
  }
  function scheduleRefresh() {
    if (!active || disposed || paused) return;
    if(timer !== null) clearTimeout(timer);
    timer=setTimeout(()=>{timer=null;void refresh();},0);
  }
  // Call before an opt-in/opt-out request and release only after it settles.
  // This also prevents auth events from refreshing stale consent mid-mutation.
  function beginConsentChange() {
    if(disposed || !active) throw new Error('Progress context unavailable');
    paused++;
    invalidate();
    let released=false;
    return () => {
      if(released) return;
      released=true;
      paused--;
      if(!paused && !disposed) scheduleRefresh();
    };
  }
  function start() {
    if(disposed) return false;
    if(active) return true;
    if(!client || typeof client.auth?.onAuthStateChange !== 'function' || typeof client.auth?.getUser !== 'function' || typeof client.from !== 'function') return false;
    active=true;
    try {
      const result=client.auth.onAuthStateChange(()=>{
        if(!active || disposed) return;
        // Invalidate synchronously; do not call async Supabase methods inside
        // the auth callback, which may be holding the auth client's lock.
        invalidate();
        scheduleRefresh();
      });
      authSubscription=result?.data?.subscription;
      if(!authSubscription || typeof authSubscription.unsubscribe !== 'function') throw new Error('Missing subscription');
      scheduleRefresh();
      return true;
    } catch {
      if(timer !== null) clearTimeout(timer);
      timer=null; active=false; invalidate();
      return false;
    }
  }
  function dispose() {
    if(disposed) return;
    invalidate(); active=false; disposed=true;
    if(timer !== null) clearTimeout(timer);
    timer=null;
    try { authSubscription?.unsubscribe(); } catch {}
    authSubscription=null; listeners.clear();
  }
  // Other-device changes are checked by SQL on every start; this cache is not a
  // cross-device subscription. Consent mutations must use beginConsentChange.
  return {start,refresh,invalidate,beginConsentChange,getContext,subscribe,dispose};
}
module.exports={createProgressContext};
