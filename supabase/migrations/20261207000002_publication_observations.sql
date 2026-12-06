-- This is an observation at a point in time, not a permanent publication flag.
create table public.game9k_publication_observations (
  submission_id uuid primary key references public.game9k_submissions(id) on delete cascade,
  verified boolean not null,
  checked_at timestamptz not null
);
alter table public.game9k_publication_observations enable row level security;
revoke all on public.game9k_publication_observations from public, anon, authenticated;
grant select on public.game9k_publication_observations to authenticated;
create policy publication_observation_read on public.game9k_publication_observations for select to authenticated
using (exists (select 1 from public.game9k_submissions s where s.id = submission_id and (s.studio_user_id = auth.uid() or public.game9k_is_admin())));

-- Only the trusted Edge Function, acting as service_role after an independent
-- verification through the canonical site, may write an observation.
create function public.game9k_record_publication_observation(p_submission_id uuid, p_verified boolean, p_checked_at timestamptz)
returns public.game9k_publication_observations language plpgsql security definer set search_path = '' as $$
declare result public.game9k_publication_observations;
begin
  if p_verified is null or p_checked_at is null or p_checked_at > now() + interval '60 seconds' or p_checked_at < now() - interval '5 minutes' then
    raise exception 'Invalid observation';
  end if;
  if not exists (select 1 from public.game9k_submissions s where s.id = p_submission_id and s.status = 'pr_merged') then
    raise exception 'Submission is not merged';
  end if;
  insert into public.game9k_publication_observations as o (submission_id, verified, checked_at)
    values (p_submission_id, p_verified, p_checked_at)
    on conflict (submission_id) do update set verified=excluded.verified, checked_at=excluded.checked_at
    where excluded.checked_at > o.checked_at;
  select * into result from public.game9k_publication_observations where submission_id=p_submission_id;
  return result;
end $$;
revoke all on function public.game9k_record_publication_observation(uuid,boolean,timestamptz) from public, anon, authenticated;
grant execute on function public.game9k_record_publication_observation(uuid,boolean,timestamptz) to service_role;
