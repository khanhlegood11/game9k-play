'use strict';
// Experimental adapter, not wired to the catalog. It uses only the supplied
// user-scoped client; never use a Supabase service-role client in the browser.
const {usableSignal,waitForAbortable}=require('./progress-abort-wait');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY=/^[0-9a-f]{64}$/;
async function sendProgressStart(client, {gameKey, expectedUserId, epoch, signal} = {}) {
  if (!client || typeof client.rpc !== 'function' || typeof gameKey !== 'string' || !KEY.test(gameKey) || typeof expectedUserId !== 'string' || !UUID.test(expectedUserId) || typeof epoch !== 'string' || !UUID.test(epoch) || !usableSignal(signal)) throw new Error('Participation unavailable');
  try {
    // PostgREST may select a newer JWT after a user switch. The RPC verifies
    // auth.uid() against the captured user AND validates the opt-in epoch.
    const result=await waitForAbortable(signal,()=>{
      const request=client.rpc('game9k_record_play_start',{
        p_game_id:gameKey, p_progress_epoch:epoch, p_expected_user_id:expectedUserId,
      });
      if (!request || typeof request.abortSignal !== 'function' || signal.aborted) throw new Error('Missing abort support');
      return request.abortSignal(signal);
    });
    if (signal.aborted || result?.error || typeof result?.data !== 'boolean') throw new Error('Invalid result');
    return result.data;
  } catch {
    // Do not leak provider details or tokens through the UI.
    throw new Error('Participation unavailable');
  }
}
module.exports={sendProgressStart};
