import { readApiRequestJson } from '../../../../lib/api-request-json';
import { createClient } from '@supabase/supabase-js';
import { configFromEnv, createSubmissionPR } from '../../../../lib/github-app-pr';
import { verifyOrFinishClaim } from '../../../../lib/studio-pr-claim';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request) {
  const auth = request.headers.get('authorization') || '';
  if (!/^Bearer [^\s]+$/.test(auth)) return Response.json({error:'Bạn cần đăng nhập.'}, {status:401});
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let config;
  try { config = configFromEnv(process.env); } catch { return Response.json({error:'GitHub App chưa được cấu hình trên máy chủ.'}, {status:503}); }
  if (!url || !key) return Response.json({error:'Supabase chưa được cấu hình.'}, {status:503});
  let body;
  try { body = await readApiRequestJson(request); } catch { return Response.json({error:'Yêu cầu không hợp lệ.'}, {status:400}); }
  if (!body || typeof body.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)) return Response.json({error:'Mã hồ sơ không hợp lệ.'}, {status:400});
  const token = auth.slice(7);
  const client = createClient(url, key, {global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data:identity,error:authError} = await client.auth.getUser(token);
  if (authError || !identity.user) return Response.json({error:'Phiên đăng nhập không hợp lệ.'}, {status:401});
  const {data:isAdmin,error:adminError} = await client.rpc('game9k_is_admin');
  if (adminError || isAdmin !== true) return Response.json({error:'Không có quyền admin.'}, {status:403});
  const {data:submission,error:claimError} = await client.rpc('game9k_claim_submission_pr',{submission_id:body.id}).single();
  if (claimError || !submission) return Response.json({error:'Không thể chọn hồ sơ; hồ sơ có thể đã bị từ chối hoặc migration chưa được áp dụng.'}, {status:409});
  try {
    const prUrl = await verifyOrFinishClaim({submission,config,adminId:identity.user.id,createPR:createSubmissionPR,finish:async (id,pullUrl) => {
      const {error} = await client.rpc('game9k_finish_submission_pr',{submission_id:id,pull_url:pullUrl});
      if (error) throw new Error('Could not update submission');
    }});
    return Response.json({url:prUrl});
  } catch (error) {
    console.error('Submission PR creation failed:', error.message);
    return Response.json({error:'Chưa tạo hoặc đồng bộ được PR. Hãy thử lại; nếu vẫn lỗi, kiểm tra cấu hình GitHub App và deployment logs.'}, {status:502});
  }
}
