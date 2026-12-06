-- Called only by the Edge Function after the production app authenticates the
-- requester and independently reads the matching PR from GitHub.
create function public.game9k_reconcile_submission(p_submission_id uuid, p_pull_url text, p_previous_status text, p_new_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_pull_url is null or p_pull_url !~ '^https://github\.com/khanhlegood2/giochi-playcombo/pull/[1-9][0-9]*$'
     or p_previous_status is null or p_previous_status not in ('pr_open','pr_closed','pr_merged')
     or p_new_status is null or p_new_status not in ('pr_open','pr_closed','pr_merged')
     or (p_previous_status='pr_merged' and p_new_status<>'pr_merged') then
    raise exception 'Invalid PR state';
  end if;
  -- A concurrent admin operation must win over an older GitHub observation.
  update public.game9k_submissions set status=p_new_status,
    rejection_reason=case when p_new_status='pr_closed' then rejection_reason else null end
  where id=p_submission_id and pr_url=p_pull_url and status=p_previous_status;
  if not found then raise exception 'Submission changed; retry'; end if;
end $$;
revoke all on function public.game9k_reconcile_submission(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.game9k_reconcile_submission(uuid,text,text,text) to service_role;
