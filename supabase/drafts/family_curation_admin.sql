-- OPTIONAL ISOLATED PROTOTYPE: only after family_progress.sql, family_curation.sql
-- and a trusted game9k_admins table. Not a migration or production UI.
begin;
-- One per game, shared by all admins. This is only an ordering marker, not an
-- approval, a reviewer identity, or evidence a particular request committed.
create table public.game9k_family_review_intents (
 game_id text primary key references public.game9k_progress_catalog(game_id) on delete cascade,
 intent_version uuid not null default gen_random_uuid()
);
alter table public.game9k_family_review_intents enable row level security;
revoke all on public.game9k_family_review_intents from public,anon,authenticated,service_role;
create table public.game9k_family_review_history (
 id uuid primary key default gen_random_uuid(),
 game_id text not null,
 actor_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default date_trunc('milliseconds',clock_timestamp()),
 catalog_sha text not null,
 catalog_epoch uuid not null,
 previous_revision uuid,
 result_revision uuid not null,
 approved boolean not null,
 note text not null
);
create index game9k_family_review_history_game_idx on public.game9k_family_review_history(game_id,created_at desc,id desc);
alter table public.game9k_family_review_history enable row level security;
revoke all on public.game9k_family_review_history from public, anon, authenticated, service_role;

-- Capture before showing confirmation. A review does not certify the content
-- of a remote game, ad, link or any later changes to external assets.
create function public.game9k_admin_prepare_family_review(p_game_id text,p_expected_user_id uuid)
returns table(catalog_sha text,catalog_epoch uuid,review_revision uuid,approved boolean,intent_version uuid)
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid() or p_game_id is null or p_game_id !~ '^[a-zA-Z0-9_-]{1,80}$' then raise exception 'Review unavailable'; end if;
 perform 1 from public.game9k_admins a where a.user_id=auth.uid() for share;
 if not found then raise exception 'Review unavailable'; end if;
 -- Lock snapshot and catalog consistently with decision/fence before creating
 -- a marker; this records no decision or audit event.
 perform 1 from public.game9k_progress_catalog_state s where s.singleton and s.commit_sha ~ '^[0-9a-f]{40}$' for share;
 if not found then return; end if;
 perform 1 from public.game9k_progress_catalog c where c.game_id=p_game_id and c.active for share;
 if not found then return; end if;
 insert into public.game9k_family_review_intents(game_id) values(p_game_id) on conflict do nothing;
 return query select s.commit_sha,s.curation_epoch,r.review_revision,case when r.catalog_sha=s.commit_sha and r.catalog_epoch=s.curation_epoch then r.approved else null end,i.intent_version
 from public.game9k_progress_catalog_state s
 join public.game9k_progress_catalog c on c.game_id=p_game_id and c.active
 join public.game9k_family_review_intents i on i.game_id=c.game_id
 left join public.game9k_family_game_reviews r on r.game_id=c.game_id
 where s.singleton and s.commit_sha ~ '^[0-9a-f]{40}$';
end $$;
revoke all on function public.game9k_admin_prepare_family_review(text,uuid) from public,anon;
grant execute on function public.game9k_admin_prepare_family_review(text,uuid) to authenticated;

-- The authenticated admin's captured account, catalog and prior revision must
-- still match when committed. A null revision means the row was absent at
-- confirmation time. Review and append-only history are in one transaction.
create function public.game9k_admin_decide_family_review(p_game_id text,p_expected_user_id uuid,p_catalog_sha text,p_catalog_epoch uuid,p_previous_revision uuid,p_intent_version uuid,p_approved boolean,p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_sha text; v_epoch uuid; old_revision uuid; result_revision uuid;
begin
 if v_uid is null or p_expected_user_id is distinct from v_uid or p_game_id is null or p_game_id !~ '^[a-zA-Z0-9_-]{1,80}$' or p_catalog_sha is null or p_catalog_sha !~ '^[0-9a-f]{40}$' or p_catalog_epoch is null or p_intent_version is null or p_approved is null or p_note is null or char_length(btrim(p_note)) not between 1 and 500 or p_note ~ '[[:cntrl:]]' then raise exception 'Review unavailable'; end if;
 -- Lock admin membership first, then catalog state, catalog, intent, review. A deleted
 -- admin cannot complete a later decision using an older confirmation.
 perform 1 from public.game9k_admins a where a.user_id=v_uid for share;
 if not found then raise exception 'Review unavailable'; end if;
 select s.commit_sha,s.curation_epoch into v_sha,v_epoch from public.game9k_progress_catalog_state s where s.singleton for share;
 if v_sha is distinct from p_catalog_sha or v_epoch is distinct from p_catalog_epoch then raise exception 'Review unavailable'; end if;
 perform 1 from public.game9k_progress_catalog c where c.game_id=p_game_id and c.active for share;
 if not found then raise exception 'Review unavailable'; end if;
 update public.game9k_family_review_intents i set intent_version=gen_random_uuid() where i.game_id=p_game_id and i.intent_version=p_intent_version;
 if not found then raise exception 'Review unavailable'; end if;
 select r.review_revision into old_revision from public.game9k_family_game_reviews r where r.game_id=p_game_id for update;
 if found then
  if old_revision is distinct from p_previous_revision then raise exception 'Review unavailable'; end if;
  update public.game9k_family_game_reviews r set catalog_sha=v_sha,catalog_epoch=v_epoch,approved=p_approved where r.game_id=p_game_id returning r.review_revision into result_revision;
 else
  if p_previous_revision is not null then raise exception 'Review unavailable'; end if;
  insert into public.game9k_family_game_reviews(game_id,catalog_sha,catalog_epoch,approved) values(p_game_id,v_sha,v_epoch,p_approved)
   on conflict do nothing returning review_revision into result_revision;
  if result_revision is null then raise exception 'Review unavailable'; end if;
 end if;
 insert into public.game9k_family_review_history(game_id,actor_id,catalog_sha,catalog_epoch,previous_revision,result_revision,approved,note)
 values(p_game_id,v_uid,v_sha,v_epoch,old_revision,result_revision,p_approved,btrim(p_note));
 return result_revision;
end $$;
revoke all on function public.game9k_admin_decide_family_review(text,uuid,text,uuid,uuid,uuid,boolean,text) from public,anon;
grant execute on function public.game9k_admin_decide_family_review(text,uuid,text,uuid,uuid,uuid,boolean,text) to authenticated;

-- After an uncertain decision, this fence invalidates *all* captured admin
-- intents for this game. It neither changes approval nor attributes a result.
-- A late fence can invalidate a newer confirmation. No retry is automatic.
create function public.game9k_admin_fence_family_review(p_game_id text,p_expected_user_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid() or p_game_id is null or p_game_id !~ '^[a-zA-Z0-9_-]{1,80}$' then raise exception 'Review unavailable'; end if;
 perform 1 from public.game9k_admins a where a.user_id=auth.uid() for share;
 if not found then raise exception 'Review unavailable'; end if;
 perform 1 from public.game9k_progress_catalog_state s where s.singleton for share;
 if not found then raise exception 'Review unavailable'; end if;
 -- Inactive games can still be fenced. A missing catalog row cannot have an
 -- active intent because its foreign key deletes the marker.
 perform 1 from public.game9k_progress_catalog c where c.game_id=p_game_id for share;
 if not found then return false; end if;
 insert into public.game9k_family_review_intents(game_id) values(p_game_id) on conflict do nothing;
 update public.game9k_family_review_intents set intent_version=gen_random_uuid() where game_id=p_game_id;
 return true;
end $$;
revoke all on function public.game9k_admin_fence_family_review(text,uuid) from public,anon;
grant execute on function public.game9k_admin_fence_family_review(text,uuid) to authenticated;

-- Fixed eight-item keyset pages for a single game. This is not a transactionally
-- frozen history snapshot; a host must treat notes as sensitive untrusted text.
create function public.game9k_admin_family_review_history(p_game_id text,p_before_time timestamptz default null,p_before_id uuid default null)
returns table(id uuid,actor_id uuid,created_at timestamptz,catalog_sha text,catalog_epoch uuid,previous_revision uuid,result_revision uuid,approved boolean,note text)
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_game_id is null or p_game_id !~ '^[a-zA-Z0-9_-]{1,80}$' or (p_before_time is null) <> (p_before_id is null) then raise exception 'Review unavailable'; end if;
 perform 1 from public.game9k_admins a where a.user_id=auth.uid() for share;
 if not found then raise exception 'Review unavailable'; end if;
 return query select h.id,h.actor_id,h.created_at,h.catalog_sha,h.catalog_epoch,h.previous_revision,h.result_revision,h.approved,h.note
 from public.game9k_family_review_history h where h.game_id=p_game_id and (p_before_time is null or (h.created_at,h.id)<(p_before_time,p_before_id)) order by h.created_at desc,h.id desc limit 8;
end $$;
revoke all on function public.game9k_admin_family_review_history(text,timestamptz,uuid) from public,anon;
grant execute on function public.game9k_admin_family_review_history(text,timestamptz,uuid) to authenticated;
commit;
