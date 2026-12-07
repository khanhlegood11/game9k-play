-- OPTIONAL ISOLATED PROTOTYPE; apply only after family_progress.sql in tests.
-- Not a migration, production deployment, idempotent suggestion or recovery UI.
begin;
-- On success the specified captured suggestion version can no longer authorize
-- a write. Retrying the SAME version is harmless to newer confirmations. This
-- does not say whether an earlier recommendation committed, nor remove one.
create function public.game9k_fence_family_suggestion_version(p_link_id uuid,p_expected_user_id uuid,p_progress_epoch uuid,p_suggestion_version uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); player uuid; locked integer; current_version uuid;
begin
 if uid is null or p_link_id is null or p_expected_user_id is distinct from uid or p_progress_epoch is null or p_suggestion_version is null then raise exception 'Invalid request'; end if;
 select player_id into player from public.game9k_family_links where id=p_link_id and parent_id=uid;
 if not found then
  perform 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch for update;
  if not found then raise exception 'Progress unavailable'; end if;
  return false;
 end if;
 -- Lock ordering matches recommendation: profiles (UUID order), then link.
 perform 1 from public.game9k_progress_profiles where user_id in (uid,player) order by user_id for update;
 get diagnostics locked = row_count;
 if not exists(select 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch) then raise exception 'Progress unavailable'; end if;
 select suggestion_version into current_version from public.game9k_family_links where id=p_link_id and parent_id=uid and player_id=player for update;
 if not found then return false; end if;
 if locked <> 2 then raise exception 'Link unavailable'; end if;
 if current_version=p_suggestion_version then
  -- Fresh random value, never set to the version being fenced.
  loop
   current_version := gen_random_uuid();
   exit when current_version<>p_suggestion_version;
  end loop;
  update public.game9k_family_links set suggestion_version=current_version where id=p_link_id and parent_id=uid and player_id=player;
 end if;
 return true;
end $$;
revoke all on function public.game9k_fence_family_suggestion_version(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.game9k_fence_family_suggestion_version(uuid,uuid,uuid,uuid) to authenticated;
commit;
