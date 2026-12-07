-- OPTIONAL ISOLATED PROTOTYPE, applied only after family_progress.sql in tests.
-- Not a migration, not an admin workflow, not deployed. Default: no approvals.
-- A trusted reviewer must check actual provider content; a catalog commit does
-- not freeze remote games, ads, links or future content. Never claim safety.
begin;
create table public.game9k_family_game_reviews (
 game_id text primary key references public.game9k_progress_catalog(game_id) on delete cascade,
 catalog_sha text not null check (catalog_sha ~ '^[0-9a-f]{40}$'),
 approved boolean not null default false
);
alter table public.game9k_family_game_reviews enable row level security;
revoke all on public.game9k_family_game_reviews from public, anon, authenticated;
-- No browser-facing review writer is included. Owner-only test fixtures are not
-- a substitute for verified admin identity, audit logging or a review process.

-- Eligibility is not a verdict that the game or linked content is safe. This
-- intentionally exposes a yes/no for a given catalog key, not reviewer data.
create function public.game9k_family_game_eligible(p_game_id text) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists (
  select 1 from public.game9k_progress_catalog_state s
  join public.game9k_progress_catalog c on c.game_id=p_game_id and c.active
  join public.game9k_family_game_reviews r on r.game_id=c.game_id and r.approved and r.catalog_sha=s.commit_sha
  where s.singleton and s.commit_sha ~ '^[0-9a-f]{40}$'
 );
$$;
revoke all on function public.game9k_family_game_eligible(text) from public, anon;
grant execute on function public.game9k_family_game_eligible(text) to authenticated;

-- Retain the original authorization, link-version and suppression checks while
-- preventing clients from calling the original entry point around the gate.
alter function public.game9k_recommend_game(uuid,text,text,uuid,uuid,uuid) rename to game9k_recommend_game_unreviewed_internal;
revoke all on function public.game9k_recommend_game_unreviewed_internal(uuid,text,text,uuid,uuid,uuid) from public, anon, authenticated, service_role;
create function public.game9k_recommend_game(p_link_id uuid,p_game_id text,p_presentation text,p_expected_user_id uuid,p_progress_epoch uuid,p_suggestion_version uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare sha text;
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid() then raise exception 'Suggestion unavailable'; end if;
 -- Lock in snapshot -> catalog -> review order until the original insert ends.
 -- This serializes with snapshot changes and review withdrawal, not with
 -- arbitrary changes to the external game or stale MVCC snapshots elsewhere.
 select commit_sha into sha from public.game9k_progress_catalog_state where singleton for share;
 if sha is null or sha !~ '^[0-9a-f]{40}$' then raise exception 'Suggestion unavailable'; end if;
 perform 1 from public.game9k_progress_catalog where game_id=p_game_id and active for share;
 if not found then raise exception 'Suggestion unavailable'; end if;
 perform 1 from public.game9k_family_game_reviews where game_id=p_game_id and approved and catalog_sha=sha for share;
 if not found then raise exception 'Suggestion unavailable'; end if;
 perform public.game9k_recommend_game_unreviewed_internal(p_link_id,p_game_id,p_presentation,p_expected_user_id,p_progress_epoch,p_suggestion_version);
end $$;
revoke all on function public.game9k_recommend_game(uuid,text,text,uuid,uuid,uuid) from public, anon;
grant execute on function public.game9k_recommend_game(uuid,text,text,uuid,uuid,uuid) to authenticated;

-- Existing pending rows become invisible after withdrawal or catalog changes;
-- this is an RLS snapshot check, not deletion or recall of information seen.
drop policy recommendations_participant on public.game9k_family_recommendations;
create policy recommendations_participant on public.game9k_family_recommendations for select to authenticated using (
 public.game9k_family_game_eligible(game_id) and
 exists (select 1 from public.game9k_family_links l where l.id=link_id and (l.parent_id=auth.uid() or l.player_id=auth.uid()))
);
commit;
