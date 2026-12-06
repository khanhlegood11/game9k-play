-- Supabase default privileges can grant anon directly, independent of PUBLIC.
revoke execute on function public.game9k_is_admin() from anon;
revoke execute on function public.game9k_reject_submission(uuid,text) from anon;
revoke execute on function public.game9k_claim_submission_pr(uuid) from anon;
revoke execute on function public.game9k_finish_submission_pr(uuid,text) from anon;
