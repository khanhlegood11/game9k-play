-- Apply only after reviewing this migration and selecting the correct project.
create table public.game9k_admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.game9k_admins enable row level security;
-- Admin membership is provisioned by a trusted database operator, never by a client.
create function public.game9k_is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.game9k_admins where user_id = auth.uid());
$$;
revoke all on function public.game9k_is_admin() from public;
grant execute on function public.game9k_is_admin() to authenticated;

create table public.game9k_submissions (
 id uuid primary key default gen_random_uuid(), studio_user_id uuid not null references auth.users(id),
 studio_name text not null check (char_length(studio_name) between 1 and 100),
 titolo text not null check (char_length(titolo) between 1 and 120),
 url text not null check (char_length(url) <= 2048 and url ~ '^https://[^[:space:]]+$'),
 img text not null check (char_length(img) <= 2048 and img ~ '^https://[^[:space:]]+$'),
 "desc" text not null check (char_length("desc") between 1 and 3000),
 categoria text not null check (categoria in ('puzzle','shooter','arcade','match-3','memory','trivia','girls','sports','soccer','racing','card','solitaire','adventure','platformer','2048','stickman')),
 status text not null default 'pending' check (status in ('pending','rejected','pr_open')),
 rejection_reason text check (rejection_reason is null or char_length(rejection_reason) between 1 and 1000),
 created_at timestamptz not null default now(), reviewed_at timestamptz, reviewed_by uuid references auth.users(id), pr_url text
);
alter table public.game9k_submissions enable row level security;
revoke all on public.game9k_submissions from anon, authenticated;
grant select on public.game9k_submissions to authenticated;
grant insert (studio_user_id, studio_name, titolo, url, img, "desc", categoria) on public.game9k_submissions to authenticated;
create policy submission_read on public.game9k_submissions for select to authenticated using (studio_user_id = auth.uid() or public.game9k_is_admin());
create policy submission_create on public.game9k_submissions for insert to authenticated with check (studio_user_id = auth.uid());
create function public.game9k_reject_submission(submission_id uuid, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
 if not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
 if reason is null or char_length(btrim(reason)) not between 1 and 1000 then raise exception 'Reason required'; end if;
 update public.game9k_submissions set status='rejected', rejection_reason=btrim(reason), reviewed_at=now(), reviewed_by=auth.uid() where id=submission_id and status='pending';
 if not found then raise exception 'Submission is not pending'; end if;
end $$;
revoke all on function public.game9k_reject_submission(uuid,text) from public;
grant execute on function public.game9k_reject_submission(uuid,text) to authenticated;

create table public.game9k_funding_rounds (
 id uuid primary key default gen_random_uuid(), studio_name text not null, game_title text not null, version text not null,
 description text not null, status text not null default 'draft' check (status in ('draft','open','closed')),
 created_at timestamptz not null default now()
);
alter table public.game9k_funding_rounds enable row level security;
grant select on public.game9k_funding_rounds to anon, authenticated;
grant insert, update on public.game9k_funding_rounds to authenticated;
create policy rounds_public on public.game9k_funding_rounds for select to anon, authenticated using (status in ('open','closed'));
create policy rounds_admin_select on public.game9k_funding_rounds for select to authenticated using (public.game9k_is_admin());
create policy rounds_admin_insert on public.game9k_funding_rounds for insert to authenticated with check (public.game9k_is_admin());
create policy rounds_admin_update on public.game9k_funding_rounds for update to authenticated using (public.game9k_is_admin()) with check (public.game9k_is_admin());
create table public.game9k_funding_interest (
 id uuid primary key default gen_random_uuid(), round_id uuid not null references public.game9k_funding_rounds(id),
 user_id uuid not null references auth.users(id), contact text not null check (char_length(contact) between 3 and 254), message text not null default '' check (char_length(message) <= 1000),
 created_at timestamptz not null default now(), unique(round_id,user_id)
);
alter table public.game9k_funding_interest enable row level security;
revoke all on public.game9k_funding_interest from anon, authenticated;
grant select on public.game9k_funding_interest to authenticated;
grant insert (round_id,user_id,contact,message) on public.game9k_funding_interest to authenticated;
create policy interest_read on public.game9k_funding_interest for select to authenticated using (user_id=auth.uid() or public.game9k_is_admin());
create policy interest_create on public.game9k_funding_interest for insert to authenticated with check (user_id=auth.uid() and exists (select 1 from public.game9k_funding_rounds r where r.id=round_id and r.status='open'));
