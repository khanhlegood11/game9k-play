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

drop policy recommendations_participant on public.game9k_family_recommendations;
create policy recommendations_participant on public.game9k_family_recommendations for select to authenticated using (
 public.game9k_family_review_matches(game_id,curation_epoch,review_revision) and
 exists (select 1 from public.game9k_family_links l where l.id=link_id and (l.parent_id=auth.uid() or l.player_id=auth.uid()))
);
commit;
