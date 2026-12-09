-- Studio proposals are private until a verified admin explicitly approves them.
-- Legacy administrator-created rounds are intentionally left unchanged.
create table public.game9k_funding_proposals (
 id uuid primary key default gen_random_uuid(),
 submission_id uuid not null references public.game9k_submissions(id),
 studio_user_id uuid not null references auth.users(id),
 studio_name text not null, game_title text not null,
 version text not null check (char_length(version) between 1 and 120 and version=btrim(version)),
 description text not null check (char_length(description) between 1 and 3000 and description=btrim(description)),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 rejection_reason text,
 reviewed_by uuid references auth.users(id), reviewed_at timestamptz,
 round_id uuid unique references public.game9k_funding_rounds(id),
 created_at timestamptz not null default now(),
 check ((status='pending' and reviewed_by is null and reviewed_at is null and rejection_reason is null and round_id is null)
     or (status='approved' and reviewed_by is not null and reviewed_at is not null and rejection_reason is null and round_id is not null)
     or (status='rejected' and reviewed_by is not null and reviewed_at is not null and round_id is null and rejection_reason is not null and char_length(btrim(rejection_reason)) between 1 and 1000))
);
create unique index game9k_funding_proposal_active_version on public.game9k_funding_proposals (submission_id, lower(version)) where status in ('pending','approved');
alter table public.game9k_funding_proposals enable row level security;
revoke all on public.game9k_funding_proposals from public, anon, authenticated;
grant select on public.game9k_funding_proposals to authenticated;
create policy funding_proposal_owner_admin_read on public.game9k_funding_proposals for select to authenticated using (studio_user_id=auth.uid() or public.game9k_is_admin());

create function public.game9k_submit_funding_proposal(p_submission_id uuid,p_expected_user_id uuid,p_version text,p_description text)
returns uuid language plpgsql security definer set search_path='' as $$
declare s public.game9k_submissions%rowtype; result uuid;
begin
 if auth.uid() is null or auth.uid() is distinct from p_expected_user_id then raise exception 'Not authorized'; end if;
 if p_version is null or char_length(btrim(p_version)) not between 1 and 120 or p_version !~ '[^[:space:]]' or p_description is null or char_length(btrim(p_description)) not between 1 and 3000 or p_description !~ '[^[:space:]]' then raise exception 'Invalid proposal'; end if;
 select * into s from public.game9k_submissions where id=p_submission_id and studio_user_id=auth.uid();
 if not found then raise exception 'Game unavailable'; end if;
 insert into public.game9k_funding_proposals(submission_id,studio_user_id,studio_name,game_title,version,description)
 values(s.id,auth.uid(),s.studio_name,s.titolo,btrim(p_version),btrim(p_description)) returning id into result;
 return result;
end $$;
revoke all on function public.game9k_submit_funding_proposal(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.game9k_submit_funding_proposal(uuid,uuid,text,text) to authenticated;

create function public.game9k_review_funding_proposal(p_proposal_id uuid,p_expected_admin_id uuid,p_approve boolean,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare p public.game9k_funding_proposals%rowtype; created uuid; reason text;
begin
 if auth.uid() is null or auth.uid() is distinct from p_expected_admin_id or not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
 if p_approve is null then raise exception 'Invalid decision'; end if;
 if not p_approve then reason:=btrim(p_reason); if reason is null or char_length(reason) not between 1 and 1000 then raise exception 'Reason required'; end if; end if;
 select * into p from public.game9k_funding_proposals where id=p_proposal_id for update;
 if not found or p.status<>'pending' then raise exception 'Proposal unavailable'; end if;
 if p_approve then
  insert into public.game9k_funding_rounds(studio_name,game_title,version,description,status) values(p.studio_name,p.game_title,p.version,p.description,'open') returning id into created;
  update public.game9k_funding_proposals set status='approved',reviewed_by=auth.uid(),reviewed_at=now(),round_id=created where id=p.id;
 else
  update public.game9k_funding_proposals set status='rejected',reviewed_by=auth.uid(),reviewed_at=now(),rejection_reason=reason where id=p.id;
 end if;
end $$;
revoke all on function public.game9k_review_funding_proposal(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.game9k_review_funding_proposal(uuid,uuid,boolean,text) to authenticated;
