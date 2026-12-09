-- Studio review log: who changed a profile, which decision was taken and what
-- the profile looked like after it.
--
-- Inspired by Discourse's reviewable_histories (one row per review event with
-- the actor and the resulting status), adapted to this schema: the log is
-- written by a trigger on game9k_studios, so every path that changes a profile
-- is recorded without the RPCs having to remember to log anything.
--
-- Rows are append-only. A studio sees its own log, an admin sees every log, and
-- anonymous visitors see nothing: moderation reasons stay behind authentication.
create table public.game9k_studio_history (
  id bigint generated always as identity primary key,
  studio_id uuid not null references public.game9k_studios(id) on delete cascade,
  event_type text not null check (event_type in ('created','updated','submitted','approved','rejected','suspended')),
  status text not null check (status in ('draft','pending','approved','rejected','suspended')),
  note text check (note is null or char_length(note) <= 1000),
  -- Which profile fields the event changed, e.g. {name,website}. Empty for a
  -- decision, because a decision does not edit the profile.
  changed_fields text[] not null default '{}',
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index game9k_studio_history_studio_time_idx on public.game9k_studio_history (studio_id, created_at desc, id desc);
alter table public.game9k_studio_history enable row level security;
revoke all on public.game9k_studio_history from public, anon, authenticated;
grant select on public.game9k_studio_history to authenticated;
create policy studio_history_read on public.game9k_studio_history for select to authenticated
  using (exists (
    select 1 from public.game9k_studios s
    where s.id = studio_id and (s.user_id = auth.uid() or public.game9k_is_admin())
  ));

-- The trigger records state, it does not decide anything: the profile columns
-- and the RPC checks remain the only source of truth.
create function public.game9k_log_studio_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kind text;
  changed text[] := '{}';
begin
  if tg_op = 'INSERT' then
    -- A backfilled legacy profile has no actor: it was not created by a person.
    insert into public.game9k_studio_history (studio_id, event_type, status, actor_id)
    values (new.id, 'created', new.status, auth.uid());
    return new;
  end if;
  if new.name is distinct from old.name then changed := array_append(changed, 'name'); end if;
  if new.description is distinct from old.description then changed := array_append(changed, 'description'); end if;
  if new.website is distinct from old.website then changed := array_append(changed, 'website'); end if;
  if new.status is distinct from old.status then
    kind := case new.status
      when 'pending' then 'submitted'
      when 'approved' then 'approved'
      when 'rejected' then 'rejected'
      when 'suspended' then 'suspended'
      else 'updated' end;
    insert into public.game9k_studio_history (studio_id, event_type, status, note, changed_fields, actor_id)
    values (
      new.id, kind, new.status,
      case when kind in ('rejected','suspended') then new.rejection_reason else null end,
      changed, auth.uid()
    );
  elsif cardinality(changed) > 0 then
    -- The submit RPC clears review metadata, so edited fields are compared
    -- before deciding whether this was a content edit or just bookkeeping.
    insert into public.game9k_studio_history (studio_id, event_type, status, changed_fields, actor_id)
    values (new.id, 'updated', new.status, changed, auth.uid());
  end if;
  return new;
end $$;
revoke all on function public.game9k_log_studio_event() from public, anon, authenticated;
create trigger game9k_studio_history after insert or update on public.game9k_studios
for each row execute function public.game9k_log_studio_event();

-- Existing profiles get one snapshot row instead of an invented decision
-- sequence, the same way submission history was introduced.
insert into public.game9k_studio_history (studio_id, event_type, status, note, actor_id, created_at)
select id, 'created', status,
  case when status in ('rejected','suspended') then rejection_reason else null end,
  reviewed_by, coalesce(submitted_at, updated_at, created_at)
from public.game9k_studios;

-- One read for a whole list: the admin review page shows the last event of
-- every profile without issuing a query per row.
create function public.game9k_studio_history_summary() returns table (
  studio_id uuid,
  last_event text,
  last_status text,
  last_note text,
  last_actor uuid,
  last_at timestamptz,
  events bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  -- Hiding rows is not enough here: this is an admin view, and a studio has its
  -- own log through row security instead of a filtered summary.
  if not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
  return query
    select h.studio_id,
           (array_agg(h.event_type order by h.created_at desc, h.id desc))[1],
           (array_agg(h.status order by h.created_at desc, h.id desc))[1],
           (array_agg(h.note order by h.created_at desc, h.id desc))[1],
           (array_agg(h.actor_id order by h.created_at desc, h.id desc))[1],
           max(h.created_at),
           count(*)
    from public.game9k_studio_history h
    group by h.studio_id;
end $$;
revoke all on function public.game9k_studio_history_summary() from public, anon;
grant execute on function public.game9k_studio_history_summary() to authenticated;
