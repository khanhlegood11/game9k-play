-- An edit to an approved profile is a new review round.
--
-- 20261212000000_studio_directory.sql documents that behaviour ("Editing an
-- approved profile is a new review round: the public directory no longer lists
-- it until the change is approved again") and so does the profile guidance the
-- studio reads, but the function only rewrote the fields: a studio could change
-- its public name, description and website after approval and stay listed,
-- which bypasses the review gate the directory exists to enforce.
--
-- This replaces the function so saving an edit to an approved profile moves it
-- back to pending, with the review metadata the pending state requires. Drafts,
-- pending and rejected profiles keep their status, as before.
create or replace function public.game9k_update_studio(p_name text, p_description text, p_website text)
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
  -- Status and fields change in one statement so the log records a single
  -- event and no reader ever sees an approved profile with unapproved content.
  update public.game9k_studios
  set name = btrim(p_name),
      description = coalesce(p_description, ''),
      website = site,
      status = case when current_row.status = 'approved' then 'pending' else current_row.status end,
      submitted_at = case when current_row.status = 'approved' then now() else current_row.submitted_at end,
      reviewed_at = case when current_row.status = 'approved' then null else current_row.reviewed_at end,
      reviewed_by = case when current_row.status = 'approved' then null else current_row.reviewed_by end
  where id = current_row.id and user_id = auth.uid();
  if not found then raise exception 'Studio profile unavailable'; end if;
  update public.game9k_submissions set studio_name = btrim(p_name) where studio_id = current_row.id;
end $$;
revoke all on function public.game9k_update_studio(text,text,text) from public, anon;
grant execute on function public.game9k_update_studio(text,text,text) to authenticated;
comment on function public.game9k_update_studio(text,text,text) is
  'Saves the caller''s profile. Editing an approved profile returns it to pending: approval covers the content that was reviewed.';
