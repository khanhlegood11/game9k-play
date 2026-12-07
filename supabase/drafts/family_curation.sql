-- OPTIONAL ISOLATED PROTOTYPE, applied only after family_progress.sql in tests.
-- Not a migration, not an admin workflow, not deployed. Default: no approvals.
-- A catalog commit cannot freeze remote games, ads or future content.
begin;
alter table public.game9k_progress_catalog_state add column curation_epoch uuid not null default gen_random_uuid();
-- Every snapshot update invalidates approvals even if the SHA later returns to
-- the same value. This is intentionally conservative and can hide all games.
create function public.game9k_rotate_curation_epoch() returns trigger language plpgsql set search_path = '' as $$
begin new.curation_epoch := gen_random_uuid(); return new; end $$;
create trigger game9k_catalog_curation_epoch before update on public.game9k_progress_catalog_state for each row execute function public.game9k_rotate_curation_epoch();
create table public.game9k_family_game_reviews (
 game_id text primary key references public.game9k_progress_catalog(game_id) on delete cascade,
 catalog_sha text not null check (catalog_sha ~ '^[0-9a-f]{40}$'),
 catalog_epoch uuid not null,
 review_revision uuid not null default gen_random_uuid(),
 approved boolean not null default false
);
create function public.game9k_rotate_family_review() returns trigger language plpgsql set search_path = '' as $$
begin new.review_revision := gen_random_uuid(); return new; end $$;
create trigger game9k_family_review_revision before update on public.game9k_family_game_reviews for each row execute function public.game9k_rotate_family_review();
alter table public.game9k_family_game_reviews enable row level security;
revoke all on public.game9k_family_game_reviews from public, anon, authenticated;
-- Owner-only test fixtures are not verified admin review or an audit trail.
-- Existing recommendations have NULL versions and remain hidden; they must not
-- be backfilled as reviewed. A fresh explicit parent action can replace them.
alter table public.game9k_family_recommendations add column curation_epoch uuid, add column review_revision uuid;

-- This intentionally exposes the current yes/no review availability and opaque
-- ordering tokens for a supplied catalog key to signed-in callers, not reviewer
-- data. It is not a content-safety guarantee or a discovery API.
create function public.game9k_prepare_family_game_review(p_game_id text)
returns table(curation_epoch uuid,review_revision uuid)
language sql stable security definer set search_path = '' as $$
 select s.curation_epoch,r.review_revision from public.game9k_progress_catalog_state s
 join public.game9k_progress_catalog c on c.game_id=p_game_id and c.active
 join public.game9k_family_game_reviews r on r.game_id=c.game_id and r.approved and r.catalog_sha=s.commit_sha and r.catalog_epoch=s.curation_epoch
 where auth.uid() is not null and s.singleton and s.commit_sha ~ '^[0-9a-f]{40}$';
$$;
revoke all on function public.game9k_prepare_family_game_review(text) from public, anon;
grant execute on function public.game9k_prepare_family_game_review(text) to authenticated;

-- Fixed-size keyset page of approved active game keys for a linked parent.
-- This is a point-in-time read, not a guarantee about live third-party content.
-- Do not filter by the player's private suppressions: doing so would disclose
-- suppression state through this list. The mutation will still enforce it.
create function public.game9k_family_curated_catalog(p_link_id uuid,p_expected_user_id uuid,p_progress_epoch uuid,p_after_game_id text default null,p_expected_catalog_epoch uuid default null)
returns table(game_id text,curation_epoch uuid,review_revision uuid,catalog_sha text)
language plpgsql stable security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid() or p_link_id is null or p_progress_epoch is null or (p_after_game_id is not null and p_after_game_id !~ '^[a-zA-Z0-9_-]{1,80}$') or (p_after_game_id is null) <> (p_expected_catalog_epoch is null) then raise exception 'Catalog unavailable'; end if;
 -- A cursor is bound to the catalog epoch; it is not a frozen review snapshot.
 if p_expected_catalog_epoch is not null and not exists(select 1 from public.game9k_progress_catalog_state s where s.singleton and s.curation_epoch=p_expected_catalog_epoch) then raise exception 'Catalog unavailable'; end if;
 return query select c.game_id,s.curation_epoch,r.review_revision,s.commit_sha
 from public.game9k_progress_catalog_state s
 join public.game9k_progress_catalog c on c.active
 join public.game9k_family_game_reviews r on r.game_id=c.game_id and r.approved and r.catalog_sha=s.commit_sha and r.catalog_epoch=s.curation_epoch
 where s.singleton and s.commit_sha ~ '^[0-9a-f]{40}$'
 and (p_after_game_id is null or c.game_id collate "C" > p_after_game_id collate "C")
 and exists(select 1 from public.game9k_family_links l join public.game9k_progress_profiles p on p.user_id=l.parent_id where l.id=p_link_id and l.parent_id=auth.uid() and p.progress_epoch=p_progress_epoch)
 order by c.game_id collate "C" limit 8;
end $$;
revoke all on function public.game9k_family_curated_catalog(uuid,uuid,uuid,text,uuid) from public,anon;
grant execute on function public.game9k_family_curated_catalog(uuid,uuid,uuid,text,uuid) to authenticated;

-- RLS compares the exact captured approval and catalog epoch. Old rows cannot
-- reappear after review withdrawal/reapproval, deletion, or catalog rollback.
create function public.game9k_family_review_matches(p_game_id text,p_epoch uuid,p_review uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.game9k_prepare_family_game_review(p_game_id) r where r.curation_epoch=p_epoch and r.review_revision=p_review);
$$;
revoke all on function public.game9k_family_review_matches(text,uuid,uuid) from public, anon;
grant execute on function public.game9k_family_review_matches(text,uuid,uuid) to authenticated;

-- No caller may invoke the base six-argument RPC when this optional draft is
-- applied. The new API requires review tokens captured before confirmation.
drop function public.game9k_recommend_game(uuid,text,text,uuid,uuid,uuid);
create function public.game9k_recommend_game(p_link_id uuid,p_game_id text,p_presentation text,p_expected_user_id uuid,p_progress_epoch uuid,p_suggestion_version uuid,p_curation_epoch uuid,p_review_revision uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare player uuid; uid uuid := auth.uid(); locked integer; sha text; v_catalog_epoch uuid;
begin
 if uid is null or p_expected_user_id is distinct from uid or p_progress_epoch is null or p_suggestion_version is null or p_curation_epoch is null or p_review_revision is null or p_presentation is null or p_presentation not in ('direct','gentle') or p_game_id is null or char_length(p_game_id) not between 1 and 80 or p_game_id !~ '^[a-zA-Z0-9_-]+$' then raise exception 'Invalid request'; end if;
 select player_id into player from public.game9k_family_links where id=p_link_id and parent_id=uid;
 if not found then raise exception 'Link unavailable'; end if;
 perform 1 from public.game9k_progress_profiles where user_id in (uid,player) order by user_id for update;
 get diagnostics locked = row_count;
 if locked <> 2 or not exists(select 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch) then raise exception 'Link unavailable'; end if;
 perform 1 from public.game9k_family_links where id=p_link_id and parent_id=uid and player_id=player and suggestion_version=p_suggestion_version for update;
 if not found then raise exception 'Suggestion unavailable'; end if;
 -- Profile -> link -> snapshot -> catalog -> review. The normal catalog sync
 -- takes snapshot -> catalog and does not acquire profile/link locks.
 select s.commit_sha,s.curation_epoch into sha,v_catalog_epoch from public.game9k_progress_catalog_state s where s.singleton for share;
 if sha is null or sha !~ '^[0-9a-f]{40}$' or v_catalog_epoch is distinct from p_curation_epoch then raise exception 'Suggestion unavailable'; end if;
 perform 1 from public.game9k_progress_catalog where game_id=p_game_id and active for share;
 if not found then raise exception 'Suggestion unavailable'; end if;
 perform 1 from public.game9k_family_game_reviews where game_id=p_game_id and approved and catalog_sha=sha and catalog_epoch=p_curation_epoch and review_revision=p_review_revision for share;
 if not found then raise exception 'Suggestion unavailable'; end if;
 if exists(select 1 from public.game9k_family_suppressed_games where player_id=player and game_id=p_game_id) then raise exception 'Suggestion unavailable'; end if;
 -- Remove only the hidden stale suggestion for this exact link and game, under
 -- the same locks, and only in response to this newly confirmed request.
 delete from public.game9k_family_recommendations where link_id=p_link_id and game_id=p_game_id and (curation_epoch is distinct from p_curation_epoch or review_revision is distinct from p_review_revision);
 if exists(select 1 from public.game9k_family_recommendations where link_id=p_link_id and game_id=p_game_id) then return; end if;
 if (select count(*) from public.game9k_family_recommendations where link_id=p_link_id) >= 20 then raise exception 'Suggestion limit reached'; end if;
 insert into public.game9k_family_recommendations(link_id,game_id,presentation,curation_epoch,review_revision) values(p_link_id,p_game_id,p_presentation,p_curation_epoch,p_review_revision);
end $$;
revoke all on function public.game9k_recommend_game(uuid,text,text,uuid,uuid,uuid,uuid,uuid) from public, anon;
grant execute on function public.game9k_recommend_game(uuid,text,text,uuid,uuid,uuid,uuid,uuid) to authenticated;

-- Internal gate for a mutation against the review recorded on an existing row.
-- Caller holds the appropriate participant profile lock(s). A false result does
-- not reveal whether the row, game, approval or catalog snapshot changed.
create function public.game9k_lock_family_review(p_game_id text,p_epoch uuid,p_revision uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_sha text; v_epoch uuid;
begin
 select s.commit_sha,s.curation_epoch into v_sha,v_epoch from public.game9k_progress_catalog_state s where s.singleton for share;
 if v_sha is null or v_sha !~ '^[0-9a-f]{40}$' or v_epoch is distinct from p_epoch or p_revision is null then return false; end if;
 perform 1 from public.game9k_progress_catalog c where c.game_id=p_game_id and c.active for share;
 if not found then return false; end if;
 perform 1 from public.game9k_family_game_reviews r where r.game_id=p_game_id and r.approved and r.catalog_sha=v_sha and r.catalog_epoch=v_epoch and r.review_revision=p_revision for share;
 return found;
end $$;
revoke all on function public.game9k_lock_family_review(text,uuid,uuid) from public, anon, authenticated, service_role;

-- ID alone may refer to a previously visible, now-hidden suggestion. Lock and
-- check the recorded review before dismissal/removal; a stale ID cannot suppress
-- or remove a newer suggestion. Existing account, epoch and version checks stay.
create or replace function public.game9k_dismiss_recommendation(p_id uuid,p_expected_user_id uuid,p_progress_epoch uuid,p_dismiss_version uuid) returns void language plpgsql security definer set search_path = '' as $$
declare game text; review_epoch uuid; review_rev uuid; uid uuid := auth.uid();
begin
 if uid is null or p_id is null or p_expected_user_id is distinct from uid or p_progress_epoch is null or p_dismiss_version is null then raise exception 'Invalid request'; end if;
 perform 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch and dismiss_version=p_dismiss_version for update;
 if not found then raise exception 'Recommendation unavailable'; end if;
 select r.game_id,r.curation_epoch,r.review_revision into game,review_epoch,review_rev from public.game9k_family_recommendations r join public.game9k_family_links l on l.id=r.link_id where r.id=p_id and l.player_id=uid;
 if not found or not public.game9k_lock_family_review(game,review_epoch,review_rev) then raise exception 'Recommendation unavailable'; end if;
 insert into public.game9k_family_suppressed_games(player_id,game_id) values(uid,game) on conflict do nothing;
 delete from public.game9k_family_recommendations r using public.game9k_family_links l where r.link_id=l.id and l.player_id=uid and r.game_id=game;
 update public.game9k_family_links set suggestion_version=gen_random_uuid() where player_id=uid;
 update public.game9k_progress_profiles set dismiss_version=gen_random_uuid() where user_id=uid;
end $$;
create or replace function public.game9k_fence_dismiss_recommendation(p_id uuid,p_expected_user_id uuid,p_progress_epoch uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_id is null or p_expected_user_id is distinct from auth.uid() or p_progress_epoch is null then raise exception 'Invalid request'; end if;
 update public.game9k_progress_profiles set dismiss_version=gen_random_uuid() where user_id=auth.uid() and progress_epoch=p_progress_epoch;
 if not found then raise exception 'Recommendation unavailable'; end if;
 return exists(select 1 from public.game9k_family_recommendations r join public.game9k_family_links l on l.id=r.link_id where r.id=p_id and l.player_id=auth.uid() and public.game9k_family_review_matches(r.game_id,r.curation_epoch,r.review_revision));
end $$;
create or replace function public.game9k_remove_recommendation(p_id uuid,p_expected_user_id uuid,p_progress_epoch uuid,p_removal_version uuid) returns void language plpgsql security definer set search_path = '' as $$
declare player uuid; uid uuid := auth.uid(); locked integer; game text; review_epoch uuid; review_rev uuid;
begin
 if uid is null or p_id is null or p_expected_user_id is distinct from uid or p_progress_epoch is null or p_removal_version is null then raise exception 'Invalid request'; end if;
 select l.player_id into player from public.game9k_family_recommendations r join public.game9k_family_links l on l.id=r.link_id where r.id=p_id and l.parent_id=uid;
 if not found then raise exception 'Recommendation unavailable'; end if;
 perform 1 from public.game9k_progress_profiles where user_id in (uid,player) order by user_id for update;
 get diagnostics locked = row_count;
 if locked <> 2 or not exists(select 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch and removal_version=p_removal_version) then raise exception 'Recommendation unavailable'; end if;
 select r.game_id,r.curation_epoch,r.review_revision into game,review_epoch,review_rev from public.game9k_family_recommendations r join public.game9k_family_links l on l.id=r.link_id where r.id=p_id and l.parent_id=uid and l.player_id=player;
 if not found or not public.game9k_lock_family_review(game,review_epoch,review_rev) then raise exception 'Recommendation unavailable'; end if;
 delete from public.game9k_family_recommendations r using public.game9k_family_links l where r.id=p_id and r.link_id=l.id and l.parent_id=uid and l.player_id=player;
 if not found then raise exception 'Recommendation unavailable'; end if;
 update public.game9k_progress_profiles set removal_version=gen_random_uuid() where user_id=uid;
end $$;
create or replace function public.game9k_fence_remove_recommendation(p_id uuid,p_expected_user_id uuid,p_progress_epoch uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_id is null or p_expected_user_id is distinct from auth.uid() or p_progress_epoch is null then raise exception 'Invalid request'; end if;
 update public.game9k_progress_profiles set removal_version=gen_random_uuid() where user_id=auth.uid() and progress_epoch=p_progress_epoch;
 if not found then raise exception 'Recommendation unavailable'; end if;
 return exists(select 1 from public.game9k_family_recommendations r join public.game9k_family_links l on l.id=r.link_id where r.id=p_id and l.parent_id=auth.uid() and public.game9k_family_review_matches(r.game_id,r.curation_epoch,r.review_revision));
end $$;

drop policy recommendations_participant on public.game9k_family_recommendations;
create policy recommendations_participant on public.game9k_family_recommendations for select to authenticated using (
 public.game9k_family_review_matches(game_id,curation_epoch,review_revision) and
 exists (select 1 from public.game9k_family_links l where l.id=link_id and (l.parent_id=auth.uid() or l.player_id=auth.uid()))
);
-- Service-only cleanup: select at most p_limit hidden, permanently stale rows.
-- This relies on the invariant that epoch/revision tokens are never reused and
-- only the guarded RPC inserts versioned suggestions. Do not reuse tokens or
-- write suggestion rows directly from any future privileged workflow.
-- The ordering index doesn't bound scans, table locks or statement duration.
create index game9k_family_recommendations_cleanup_idx on public.game9k_family_recommendations(created_at,id);
create function public.game9k_purge_stale_family_suggestions(p_limit integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
 if p_limit is null or p_limit < 1 or p_limit > 1000 then raise exception 'Invalid purge request'; end if;
 with picked as (
  select rec.id from public.game9k_family_recommendations rec
  where not exists (
   select 1 from public.game9k_progress_catalog_state s
   join public.game9k_progress_catalog c on c.game_id=rec.game_id and c.active
   join public.game9k_family_game_reviews rev on rev.game_id=c.game_id and rev.approved and rev.catalog_sha=s.commit_sha and rev.catalog_epoch=s.curation_epoch
   where s.singleton and s.commit_sha ~ '^[0-9a-f]{40}$' and rec.curation_epoch=s.curation_epoch and rec.review_revision=rev.review_revision
  )
  order by rec.created_at,rec.id limit p_limit for update of rec skip locked
 )
 delete from public.game9k_family_recommendations rec using picked where rec.id=picked.id;
 get diagnostics n = row_count;
 return n;
end $$;
revoke all on function public.game9k_purge_stale_family_suggestions(integer) from public, anon, authenticated;
grant execute on function public.game9k_purge_stale_family_suggestions(integer) to service_role;
commit;
