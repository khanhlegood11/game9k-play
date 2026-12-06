alter table public.game9k_submissions drop constraint game9k_submissions_status_check;
alter table public.game9k_submissions add constraint game9k_submissions_status_check check (status in ('pending','rejected','pr_creating','pr_open','pr_closed','pr_merged'));
create function public.game9k_sync_submission_pr(submission_id uuid, pull_url text, new_status text, reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
 if pull_url is null or pull_url !~ '^https://github\.com/khanhlegood2/giochi-playcombo/pull/[0-9]+$' or new_status is null or new_status not in ('pr_open','pr_closed','pr_merged') then raise exception 'Invalid PR state'; end if;
 if reason is not null and (char_length(btrim(reason)) not between 1 and 1000 or new_status <> 'pr_closed') then raise exception 'Invalid reason'; end if;
 update public.game9k_submissions set status=new_status,
 rejection_reason=case when new_status='pr_closed' then coalesce(btrim(reason),rejection_reason) else null end
 where id=submission_id and pr_url=pull_url and status in ('pr_open','pr_closed','pr_merged') and (status <> 'pr_merged' or new_status = 'pr_merged');
 if not found then raise exception 'Submission cannot be synchronized'; end if;
end $$;
revoke all on function public.game9k_sync_submission_pr(uuid,text,text,text) from public, anon;
grant execute on function public.game9k_sync_submission_pr(uuid,text,text,text) to authenticated;
