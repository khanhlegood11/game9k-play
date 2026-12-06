-- Opt-in family progress prototype. No game iframe can prove completion here.
-- The public UI must remain gated until age/privacy and provider review is complete.
create table public.game9k_progress_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled_at timestamptz not null default now(),
  participation_points bigint not null default 0 check (participation_points >= 0)
);
-- A trusted operator must synchronize this registry from the published catalog.
-- Clients cannot add games. A registry match is not proof of a real game start.
create table public.game9k_progress_catalog (
  game_id text primary key check (char_length(game_id) between 1 and 80 and game_id ~ '^[a-zA-Z0-9_-]+$'),
  active boolean not null default true
);
create table public.game9k_progress_catalog_state (
  singleton boolean primary key default true check (singleton),
  started_at timestamptz not null, commit_sha text not null
);
insert into public.game9k_progress_catalog_state(singleton,started_at,commit_sha) values (true, '-infinity', '');
create table public.game9k_play_starts (
  user_id uuid not null references public.game9k_progress_profiles(user_id) on delete cascade,
  game_id text not null check (char_length(game_id) between 1 and 80 and game_id ~ '^[a-zA-Z0-9_-]+$'),
  play_date date not null default (now() at time zone 'UTC')::date,
  created_at timestamptz not null default now(),
  primary key (user_id, game_id, play_date)
);
create index game9k_play_starts_date_idx on public.game9k_play_starts(user_id, play_date desc);
create table public.game9k_family_invites (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.game9k_progress_profiles(user_id) on delete cascade,
  creator_role text not null check (creator_role in ('parent','player')),
  code_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  used_at timestamptz
);
create table public.game9k_family_links (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.game9k_progress_profiles(user_id) on delete cascade,
  player_id uuid not null references public.game9k_progress_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  check (parent_id <> player_id), unique(parent_id, player_id)
);
create index game9k_family_links_player_idx on public.game9k_family_links(player_id);
create table public.game9k_family_recommendations (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.game9k_family_links(id) on delete cascade,
  game_id text not null check (char_length(game_id) between 1 and 80 and game_id ~ '^[a-zA-Z0-9_-]+$'),
  presentation text not null check (presentation in ('direct','gentle')),
  created_at timestamptz not null default now(), unique(link_id, game_id)
);

alter table public.game9k_progress_profiles enable row level security;
alter table public.game9k_progress_catalog enable row level security;
alter table public.game9k_progress_catalog_state enable row level security;
alter table public.game9k_play_starts enable row level security;
alter table public.game9k_family_invites enable row level security;
alter table public.game9k_family_links enable row level security;
alter table public.game9k_family_recommendations enable row level security;
revoke all on public.game9k_progress_profiles, public.game9k_progress_catalog, public.game9k_progress_catalog_state, public.game9k_play_starts, public.game9k_family_invites, public.game9k_family_links, public.game9k_family_recommendations from public, anon, authenticated;
grant select on public.game9k_progress_catalog, public.game9k_progress_catalog_state to service_role;
grant select on public.game9k_progress_profiles, public.game9k_play_starts, public.game9k_family_links, public.game9k_family_recommendations to authenticated;
create policy progress_own on public.game9k_progress_profiles for select to authenticated using (user_id = auth.uid());
create policy links_participant on public.game9k_family_links for select to authenticated using (parent_id = auth.uid() or player_id = auth.uid());
create policy starts_owner_or_parent on public.game9k_play_starts for select to authenticated using (
  play_date >= (now() at time zone 'UTC')::date - 90 and
  (user_id = auth.uid() or exists (select 1 from public.game9k_family_links l where l.player_id = game9k_play_starts.user_id and l.parent_id = auth.uid()))
);
create policy recommendations_participant on public.game9k_family_recommendations for select to authenticated using (
  exists (select 1 from public.game9k_family_links l where l.id = link_id and (l.parent_id = auth.uid() or l.player_id = auth.uid()))
);

create function public.game9k_enable_progress(p_confirm_13_plus boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_confirm_13_plus is distinct from true then raise exception 'Age confirmation required'; end if;
 insert into public.game9k_progress_profiles(user_id) values(auth.uid()) on conflict do nothing;
end $$;
-- Disabling is destructive by design: the account owner's history, invitations,
-- all family links and recommendations are removed atomically.
create function public.game9k_disable_progress() returns void language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 delete from public.game9k_family_links where parent_id=auth.uid() or player_id=auth.uid();
 delete from public.game9k_family_invites where creator_id=auth.uid();
 delete from public.game9k_play_starts where user_id=auth.uid();
 delete from public.game9k_progress_profiles where user_id=auth.uid();
end $$;
-- Participation points are unverified. At most one event per game/day and ten
-- games/day, serialized by a profile-row lock. The aggregate survives history pruning.
create function public.game9k_record_play_start(p_game_id text) returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); today date := (now() at time zone 'UTC')::date; wrote integer;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if p_game_id is null or char_length(p_game_id) not between 1 and 80 or p_game_id !~ '^[a-zA-Z0-9_-]+$' then raise exception 'Invalid game'; end if;
 perform 1 from public.game9k_progress_profiles where user_id=uid for update;
 if not found then raise exception 'Progress not enabled'; end if;
 perform 1 from public.game9k_progress_catalog where game_id=p_game_id and active for share;
 if not found then raise exception 'Unknown game'; end if;
 if (select count(*) from public.game9k_play_starts where user_id=uid and play_date=today) >= 10 then return false; end if;
 insert into public.game9k_play_starts(user_id,game_id,play_date) values(uid,p_game_id,today) on conflict do nothing;
 get diagnostics wrote = row_count;
 if wrote > 0 then update public.game9k_progress_profiles set participation_points=participation_points + 1 where user_id=uid; end if;
 return wrote > 0;
end $$;
create function public.game9k_create_family_invite(p_role text) returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); code text;
begin
 if uid is null or p_role not in ('parent','player') then raise exception 'Invalid request'; end if;
 perform 1 from public.game9k_progress_profiles where user_id=uid for update;
 if not found then raise exception 'Progress not enabled'; end if;
 delete from public.game9k_family_invites where creator_id=uid and (expires_at <= now() or used_at is not null);
 if (select count(*) from public.game9k_family_invites where creator_id=uid and used_at is null and expires_at > now()) >= 5 then raise exception 'Too many invitations'; end if;
 code := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
 insert into public.game9k_family_invites(creator_id, creator_role, code_hash) values (uid,p_role,encode(sha256(convert_to(code,'UTF8')),'hex'));
 return code;
end $$;
create function public.game9k_accept_family_invite(p_code text) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); inv public.game9k_family_invites%rowtype; link uuid;
begin
 if uid is null or p_code is null or p_code !~ '^[a-f0-9]{64}$' then raise exception 'Invalid invitation'; end if;
 if not exists(select 1 from public.game9k_progress_profiles where user_id=uid) then raise exception 'Progress not enabled'; end if;
 select * into inv from public.game9k_family_invites where code_hash=encode(sha256(convert_to(p_code,'UTF8')),'hex') for update;
 if not found or inv.used_at is not null or inv.expires_at <= now() or inv.creator_id=uid or not exists(select 1 from public.game9k_progress_profiles where user_id=inv.creator_id) then raise exception 'Invalid invitation'; end if;
 insert into public.game9k_family_links(parent_id,player_id)
 values (case when inv.creator_role='parent' then inv.creator_id else uid end, case when inv.creator_role='player' then inv.creator_id else uid end)
 on conflict(parent_id,player_id) do update set parent_id=excluded.parent_id returning id into link;
 update public.game9k_family_invites set used_at=now() where id=inv.id;
 return link;
end $$;
-- Participants can see the player's aggregate but not unrelated profiles.
create function public.game9k_family_score(p_link_id uuid) returns bigint language plpgsql security definer set search_path = '' as $$
declare total bigint;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select p.participation_points into total from public.game9k_family_links l
 join public.game9k_progress_profiles p on p.user_id=l.player_id
 where l.id=p_link_id and (l.parent_id=auth.uid() or l.player_id=auth.uid());
 if not found then raise exception 'Link unavailable'; end if;
 return total;
end $$;
-- The creator can invalidate all of their pending invitations at any time.
create function public.game9k_cancel_family_invites() returns void language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 delete from public.game9k_family_invites where creator_id=auth.uid() and used_at is null;
end $$;
create function public.game9k_unlink_family(p_link_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare parent uuid; player uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 delete from public.game9k_family_links where id=p_link_id and (parent_id=auth.uid() or player_id=auth.uid()) returning parent_id, player_id into parent, player;
 if not found then raise exception 'Link unavailable'; end if;
 -- Invalidate outstanding bearer codes for both participants after unlinking.
 delete from public.game9k_family_invites where creator_id in (parent, player) and used_at is null;
end $$;
create function public.game9k_recommend_game(p_link_id uuid,p_game_id text,p_presentation text) returns void language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_presentation not in ('direct','gentle') or p_game_id is null or char_length(p_game_id) not between 1 and 80 or p_game_id !~ '^[a-zA-Z0-9_-]+$' then raise exception 'Invalid request'; end if;
 perform 1 from public.game9k_family_links where id=p_link_id and parent_id=auth.uid() for update;
 if not found then raise exception 'Link unavailable'; end if;
 perform 1 from public.game9k_progress_catalog where game_id=p_game_id and active for share;
 if not found then raise exception 'Unknown game'; end if;
 insert into public.game9k_family_recommendations(link_id,game_id,presentation) values(p_link_id,p_game_id,p_presentation)
 on conflict(link_id,game_id) do update set presentation=excluded.presentation, created_at=now();
end $$;
create function public.game9k_remove_recommendation(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
 delete from public.game9k_family_recommendations r using public.game9k_family_links l where r.id=p_id and r.link_id=l.id and l.parent_id=auth.uid();
 if not found then raise exception 'Recommendation unavailable'; end if;
end $$;
-- Atomic registry replacement; only a trusted caller may submit a snapshot.
-- started_at is captured before fetching the canonical production snapshot.
-- This prevents a slower, older observation from replacing a newer one.
-- The caller still MUST independently prove that the snapshot is production.
create function public.game9k_sync_progress_catalog(p_keys jsonb, p_commit_sha text, p_started_at timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare previous timestamptz; n integer;
begin
 if p_keys is null or jsonb_typeof(p_keys) <> 'array' then raise exception 'Invalid catalog'; end if;
 n := jsonb_array_length(p_keys);
 if n < 1 or n > 10000 or p_commit_sha is null or p_commit_sha !~ '^[0-9a-f]{40}$' or p_started_at is null or p_started_at > clock_timestamp() + interval '5 seconds' then raise exception 'Invalid catalog'; end if;
 if exists(select 1 from jsonb_array_elements(p_keys) v where jsonb_typeof(v) <> 'string' or (v #>> '{}') !~ '^[0-9a-f]{64}$') then raise exception 'Invalid game key'; end if;
 if (select count(distinct v #>> '{}') from jsonb_array_elements(p_keys) v) <> n then raise exception 'Duplicate game key'; end if;
 select started_at into previous from public.game9k_progress_catalog_state where singleton for update;
 if p_started_at <= previous then return false; end if;
 insert into public.game9k_progress_catalog(game_id,active)
 select v #>> '{}', true from jsonb_array_elements(p_keys) v
 on conflict(game_id) do update set active=true where not game9k_progress_catalog.active;
 update public.game9k_progress_catalog set active=false where active and not (p_keys ? game_id);
 update public.game9k_progress_catalog_state set started_at=p_started_at,commit_sha=p_commit_sha where singleton;
 return true;
end $$;
revoke all on function public.game9k_sync_progress_catalog(jsonb,text,timestamptz) from public, anon, authenticated;
grant execute on function public.game9k_sync_progress_catalog(jsonb,text,timestamptz) to service_role;
-- Scheduler must invoke this service-only function; it never removes recent
-- activity. The aggregate score remains until the owner disables progress.
create function public.game9k_purge_old_play_starts(p_before date) returns bigint language plpgsql security definer set search_path = '' as $$
declare removed bigint;
begin
 if p_before is null or p_before > (now() at time zone 'UTC')::date - 90 then raise exception 'Invalid cutoff'; end if;
 delete from public.game9k_play_starts where play_date < p_before;
 get diagnostics removed = row_count;
 return removed;
end $$;
revoke all on function public.game9k_purge_old_play_starts(date) from public, anon, authenticated;
grant execute on function public.game9k_purge_old_play_starts(date) to service_role;
revoke all on function public.game9k_enable_progress(boolean), public.game9k_disable_progress(), public.game9k_record_play_start(text), public.game9k_create_family_invite(text), public.game9k_accept_family_invite(text), public.game9k_family_score(uuid), public.game9k_cancel_family_invites(), public.game9k_unlink_family(uuid), public.game9k_recommend_game(uuid,text,text), public.game9k_remove_recommendation(uuid) from public, anon;
grant execute on function public.game9k_enable_progress(boolean), public.game9k_disable_progress(), public.game9k_record_play_start(text), public.game9k_create_family_invite(text), public.game9k_accept_family_invite(text), public.game9k_family_score(uuid), public.game9k_cancel_family_invites(), public.game9k_unlink_family(uuid), public.game9k_recommend_game(uuid,text,text), public.game9k_remove_recommendation(uuid) to authenticated;
