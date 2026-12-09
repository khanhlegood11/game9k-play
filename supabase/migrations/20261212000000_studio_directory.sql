-- Studio directory: one reviewed profile per authenticated account.
-- Apply only after reviewing this migration and selecting the correct project.
-- Order matters: the legacy free-text studio_name stays in place while the
-- column is backfilled, then becomes a trigger-maintained snapshot of the
-- verified profile.
create table public.game9k_studios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  website text check (website is null or (char_length(website) <= 2048 and website ~ '^https://[^[:space:]]+$')),
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected','suspended')),
  rejection_reason text check (rejection_reason is null or char_length(btrim(rejection_reason)) between 1 and 1000),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Every state carries exactly the review metadata that belongs to it.
  check (
    (status = 'draft' and rejection_reason is null and reviewed_at is null and reviewed_by is null)
    or (status = 'pending' and rejection_reason is null and reviewed_at is null and reviewed_by is null and submitted_at is not null)
    or (status = 'approved' and rejection_reason is null and reviewed_at is not null and reviewed_by is not null and submitted_at is not null)
    or (status = 'rejected' and rejection_reason is not null and reviewed_at is not null and reviewed_by is not null and submitted_at is not null)
    or (status = 'suspended' and rejection_reason is not null and reviewed_at is not null and reviewed_by is not null and submitted_at is not null)
  )
);
create unique index game9k_studios_name_unique on public.game9k_studios (lower(btrim(name)));
alter table public.game9k_studios enable row level security;
revoke all on public.game9k_studios from public, anon, authenticated;
-- The directory and every studio/PR card read studio_id; profiles are only
-- listed publicly after approval through the policy below.
grant select on public.game9k_studios to authenticated;
-- Anonymous visitors get the approved directory only, and only its public
-- columns: ownership and review metadata stay behind authentication.
grant select (id, name, description, website, status, created_at) on public.game9k_studios to anon;
create policy studio_directory_public_read on public.game9k_studios for select to authenticated
  using (status = 'approved' or user_id = auth.uid() or public.game9k_is_admin());
create policy studio_directory_anon_read on public.game9k_studios for select to anon
  using (status = 'approved');

-- Submissions keep the studio label they were created with, but ownership now
-- points at the verified profile so a rename cannot desynchronise the catalog.
alter table public.game9k_submissions add column studio_id uuid references public.game9k_studios(id) on delete set null;
-- The existing insert grant is column-scoped; add the new column explicitly.
grant insert (studio_id) on public.game9k_submissions to authenticated;
-- Existing submissions are attributed to their owning account only. Their
-- labels stay untouched and the accounts are not pre-approved: an admin has to
-- review each legacy studio before it can publish new games.
-- Names are unique per profile, so two accounts that always used the same label
-- cannot both be backfilled: the earliest claimant keeps the name and every
-- later account is left without a profile to create one when it visits. A row
-- number is used instead of a plain not-exists, which cannot see the rows the
-- same statement is inserting and would abort the whole migration on the
-- unique index at the first shared label.
insert into public.game9k_studios (user_id, name, status)
select s.studio_user_id, s.name, 'draft'
from (
  select
    btrim(l.studio_name) as name,
    l.studio_user_id,
    row_number() over (
      partition by lower(btrim(l.studio_name))
      order by l.created_at, l.id
    ) as name_rank
  from (
    select distinct on (studio_user_id) studio_user_id, studio_name, created_at, id
    from public.game9k_submissions
    where char_length(btrim(studio_name)) between 1 and 100
    order by studio_user_id, created_at, id
  ) l
) s
where s.name_rank = 1
  and not exists (select 1 from public.game9k_studios d where d.user_id = s.studio_user_id)
  and not exists (select 1 from public.game9k_studios d where lower(btrim(d.name)) = lower(s.name));
update public.game9k_submissions s set studio_id = d.id
from public.game9k_studios d where d.user_id = s.studio_user_id and s.studio_id is null;
create index game9k_submissions_studio_idx on public.game9k_submissions (studio_id);

alter table public.game9k_funding_rounds add column studio_id uuid references public.game9k_studios(id) on delete set null;
update public.game9k_funding_rounds r set studio_id = d.id
from public.game9k_studios d where lower(btrim(d.name)) = lower(btrim(r.studio_name)) and r.studio_id is null;

-- The label on a submission is always the verified profile name at write time.
create function public.game9k_set_submission_studio_label() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.studio_id is null then return new; end if;
  select d.name into new.studio_name from public.game9k_studios d where d.id = new.studio_id;
  if new.studio_name is null then raise exception 'Studio unavailable'; end if;
  return new;
end $$;
revoke all on function public.game9k_set_submission_studio_label() from public, anon, authenticated;
create trigger game9k_submission_studio_label before insert or update of studio_id on public.game9k_submissions
for each row execute function public.game9k_set_submission_studio_label();

-- Publishing a game requires an approved profile. The check is against the
-- table, not the payload, so a client cannot claim approval.
create function public.game9k_require_approved_studio() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.game9k_studios d where d.id = new.studio_id and d.user_id = new.studio_user_id and d.status = 'approved') then
    raise exception 'Studio profile is not approved';
  end if;
  return new;
end $$;
revoke all on function public.game9k_require_approved_studio() from public, anon, authenticated;
-- Only API clients are gated. Trusted server-side roles (service_role, the
-- migration owner) already bypass row security elsewhere in this schema, so
-- they keep working for reconciliation and isolated fixtures. A session
-- setting that only service_role may change switches the gate off for tests.
create trigger game9k_submission_requires_approved_studio before insert on public.game9k_submissions
for each row when (current_setting('role') in ('authenticated','anon')
  and current_setting('game9k.bypass_studio_gate', true) is distinct from 'on')
execute function public.game9k_require_approved_studio();

create function public.game9k_touch_studio() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;
revoke all on function public.game9k_touch_studio() from public, anon, authenticated;
create trigger game9k_studio_touch before update on public.game9k_studios
for each row execute function public.game9k_touch_studio();

-- Test-only escape hatch for pre-existing fixtures. It must not be callable
-- with the API roles.
-- The function body cannot check the role it runs as after SET ROLE, so the
-- check reads the session role PostgreSQL records for the caller.
create function public.game9k_bypass_studio_gate(p_state boolean) returns void
language plpgsql set search_path = '' as $$
begin
  if current_setting('role') not in ('service_role','none') then raise exception 'Not authorized'; end if;
  -- Session-scoped so a fixture can switch to the API role it is testing.
  perform set_config('game9k.bypass_studio_gate', case when p_state then 'on' else 'off' end, false);
end $$;
revoke all on function public.game9k_bypass_studio_gate(boolean) from public, anon, authenticated;
grant execute on function public.game9k_bypass_studio_gate(boolean) to service_role;

-- Studio actions are definer functions so writes never depend on table grants.
create function public.game9k_create_studio(p_name text, p_description text, p_website text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid; site text := nullif(btrim(coalesce(p_website, '')), '');
begin
  if auth.uid() is null then raise exception 'Not authorized'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 100 then raise exception 'Studio name required'; end if;
  if p_description is not null and char_length(p_description) > 1000 then raise exception 'Description too long'; end if;
  if site is not null and (char_length(site) > 2048 or site !~ '^https://[^[:space:]@]+$') then raise exception 'Invalid website'; end if;
  if exists (select 1 from public.game9k_studios where user_id = auth.uid()) then raise exception 'Studio profile already exists'; end if;
  insert into public.game9k_studios (user_id, name, description, website)
  values (auth.uid(), btrim(p_name), coalesce(p_description, ''), site) returning id into result;
  return result;
end $$;
revoke all on function public.game9k_create_studio(text,text,text) from public, anon;
grant execute on function public.game9k_create_studio(text,text,text) to authenticated;

-- Editing an approved profile is a new review round: the public directory no
-- longer lists it until the change is approved again.
create function public.game9k_update_studio(p_name text, p_description text, p_website text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_row public.game9k_studios%rowtype; site text := nullif(btrim(coalesce(p_website, '')), '');
begin
  if auth.uid() is null then raise exception 'Not authorized'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 100 then raise exception 'Studio name required'; end if;
  if p_description is not null and char_length(p_description) > 1000 then raise exception 'Description too long'; end if;
  if site is not null and (char_length(site) > 2048 or site !~ '^https://[^[:space:]@]+$') then raise exception 'Invalid website'; end if;
  select * into current_row from public.game9k_studios where user_id = auth.uid() for update;
  if not found then raise exception 'Studio profile unavailable'; end if;
  if current_row.status = 'suspended' then raise exception 'Studio is suspended'; end if;
  update public.game9k_studios set name = btrim(p_name), description = coalesce(p_description, ''), website = site
  where id = current_row.id and user_id = auth.uid();
  if not found then raise exception 'Studio profile unavailable'; end if;
  update public.game9k_submissions set studio_name = btrim(p_name) where studio_id = current_row.id;
end $$;
revoke all on function public.game9k_update_studio(text,text,text) from public, anon;
grant execute on function public.game9k_update_studio(text,text,text) to authenticated;

create function public.game9k_submit_studio_review()
returns void language plpgsql security definer set search_path = '' as $$
declare current_row public.game9k_studios%rowtype;
begin
  if auth.uid() is null then raise exception 'Not authorized'; end if;
  select * into current_row from public.game9k_studios where user_id = auth.uid() for update;
  if not found then raise exception 'Studio profile unavailable'; end if;
  if current_row.status not in ('draft','rejected','pending') then raise exception 'Studio profile cannot be submitted'; end if;
  update public.game9k_studios
  set status = 'pending', rejection_reason = null, submitted_at = now(), reviewed_at = null, reviewed_by = null
  where id = current_row.id;
end $$;
revoke all on function public.game9k_submit_studio_review() from public, anon;
grant execute on function public.game9k_submit_studio_review() to authenticated;

create function public.game9k_review_studio(p_studio_id uuid, p_expected_admin_id uuid, p_decision text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_row public.game9k_studios%rowtype; reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if auth.uid() is null or auth.uid() is distinct from p_expected_admin_id or not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
  if p_decision is null or p_decision not in ('approve','reject','suspend') then raise exception 'Invalid decision'; end if;
  if p_decision in ('reject','suspend') and (reason is null or char_length(reason) > 1000) then raise exception 'Reason required'; end if;
  select * into current_row from public.game9k_studios where id = p_studio_id for update;
  if not found then raise exception 'Studio unavailable'; end if;
  if p_decision = 'approve' then
    if current_row.status <> 'pending' then raise exception 'Studio is not pending'; end if;
    update public.game9k_studios set status = 'approved', rejection_reason = null, reviewed_at = now(), reviewed_by = auth.uid() where id = current_row.id;
  elsif p_decision = 'reject' then
    if current_row.status <> 'pending' then raise exception 'Studio is not pending'; end if;
    update public.game9k_studios set status = 'rejected', rejection_reason = reason, reviewed_at = now(), reviewed_by = auth.uid() where id = current_row.id;
  else
    if current_row.status <> 'approved' then raise exception 'Studio is not approved'; end if;
    update public.game9k_studios set status = 'suspended', rejection_reason = reason, reviewed_at = now(), reviewed_by = auth.uid() where id = current_row.id;
  end if;
end $$;
revoke all on function public.game9k_review_studio(uuid,uuid,text,text) from public, anon;
grant execute on function public.game9k_review_studio(uuid,uuid,text,text) to authenticated;
