-- PR creation is reserved atomically so rejection and creation cannot race.
alter table public.game9k_submissions drop constraint game9k_submissions_status_check;
alter table public.game9k_submissions add constraint game9k_submissions_status_check check (status in ('pending','rejected','pr_creating','pr_open'));

create function public.game9k_claim_submission_pr(submission_id uuid)
returns public.game9k_submissions language plpgsql security definer set search_path = '' as $$
declare result public.game9k_submissions;
begin
 if not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
 update public.game9k_submissions set status='pr_creating', reviewed_at=now(), reviewed_by=auth.uid()
 where id=submission_id and status='pending' returning * into result;
 if result.id is null then
   select * into result from public.game9k_submissions where id=submission_id and status in ('pr_creating','pr_open');
 end if;
 if result.id is null then raise exception 'Submission not available for PR'; end if;
 return result;
end $$;
revoke all on function public.game9k_claim_submission_pr(uuid) from public;
grant execute on function public.game9k_claim_submission_pr(uuid) to authenticated;

create function public.game9k_finish_submission_pr(submission_id uuid, pull_url text)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
 if pull_url is null or pull_url !~ '^https://github\.com/khanhlegood2/giochi-playcombo/pull/[0-9]+$' then raise exception 'Invalid PR URL'; end if;
 update public.game9k_submissions set status='pr_open', pr_url=pull_url, reviewed_at=now(), reviewed_by=auth.uid()
 where id=submission_id and (status='pr_creating' or (status='pr_open' and pr_url=pull_url));
 if not found then raise exception 'Submission cannot be finalized'; end if;
end $$;
revoke all on function public.game9k_finish_submission_pr(uuid,text) from public;
grant execute on function public.game9k_finish_submission_pr(uuid,text) to authenticated;
