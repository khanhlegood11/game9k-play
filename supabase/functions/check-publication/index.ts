import {readBoundedJson} from '../_shared/bounded-json.ts';
// The only trusted writer is this function. It accepts no client-supplied
// result: the canonical production app authenticates the caller, applies RLS,
// and checks GitHub merge, ancestry and the currently served catalog.
const origin = 'https://game9k-play.vercel.app';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cors = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
function reply(body, status=200) { return Response.json(body,{status,headers:cors}); }

async function handle(request, env, fetcher=fetch) {
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:cors});
  if (request.method !== 'POST') return reply({error:'Invalid method'},405);
  const auth=request.headers.get('authorization') || '';
  if (!/^Bearer [^\s]+$/.test(auth)) return reply({error:'Unauthorized'},401);
  let body;
  try { body=await readBoundedJson(request); } catch { return reply({error:'Invalid request'},400); }
  if (!body || typeof body.id !== 'string' || !uuid.test(body.id)) return reply({error:'Invalid request'},400);
  const url=env('SUPABASE_URL'), key=env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return reply({error:'Verification unavailable'},503);
  try {
    const started=new Date().toISOString();
    const response=await fetcher(`${origin}/api/submission/publication/`,{
      method:'POST',headers:{authorization:auth,'content-type':'application/json'},
      body:JSON.stringify({id:body.id}),redirect:'error',signal:AbortSignal.timeout(45000)
    });
    if (!response.ok) return reply({error:'Verification unavailable'},response.status===401?401:response.status===404?404:503);
    const result=await readBoundedJson(response);
    if (typeof result?.verified !== 'boolean') throw new Error('Invalid verification response');
    // Validate the verifier's completion time, but order all observations by
    // when this Edge request began. A slow older positive check must not
    // overwrite a newer negative check merely because it finished later.
    if (result.verified) {
      const completed=Date.parse(result.checkedAt);
      if (!Number.isFinite(completed) || completed < Date.now()-300000 || completed > Date.now()+60000) throw new Error('Invalid observation time');
    }
    const date=Date.parse(started);
    if (!Number.isFinite(date) || date < Date.now()-300000 || date > Date.now()+60000) throw new Error('Invalid observation time');
    const stored=await fetcher(`${url}/rest/v1/rpc/game9k_record_publication_observation`,{
      method:'POST',headers:{apikey:key,authorization:`Bearer ${key}`,'content-type':'application/json'},
      body:JSON.stringify({p_submission_id:body.id,p_verified:result.verified,p_checked_at:new Date(date).toISOString()}),
      redirect:'error',signal:AbortSignal.timeout(12000)
    });
    if (!stored.ok) throw new Error('Could not save observation');
    const payload=await readBoundedJson(stored);
    const observation=Array.isArray(payload) && payload.length === 1 ? payload[0] : payload;
    if (!observation || typeof observation.verified !== 'boolean' || !Number.isFinite(Date.parse(observation.checked_at))) throw new Error('Invalid stored observation');
    return reply({verified:observation.verified,checkedAt:observation.checked_at});
  } catch (error) {
    console.error('Publication observation failed:',error.message);
    return reply({error:'Verification unavailable'},503);
  }
}
// Exportable for isolated tests without starting a server.
export {handle};
if (typeof Deno !== 'undefined') Deno.serve(request=>handle(request,name=>Deno.env.get(name)));
