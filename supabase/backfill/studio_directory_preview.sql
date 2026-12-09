-- Preview of the studio backfill in 20261212000000_studio_directory.sql.
--
-- Run this BEFORE applying that migration. It is read-only: one select over
-- public.game9k_submissions that creates and changes nothing. Apply it to a
-- database that already has the migrations through
-- 20261211000000_funding_interest_close_fence.sql.
--
-- The migration creates one draft profile per account that has submitted a
-- game, named after that account's earliest valid studio_name, and leaves the
-- submission labels untouched. Draft profiles cannot publish: every existing
-- studio has to be reviewed by an admin again.
--
-- backfill_not_yet_applied is false when the studio migration is already
-- applied, so the rows below no longer describe a future backfill.
with ordered as (
  -- Same rows the migration picks: the earliest valid label per account.
  select
    s.studio_user_id,
    btrim(s.studio_name) as label,
    s.created_at,
    s.id,
    row_number() over (
      partition by s.studio_user_id
      order by s.created_at, s.id
    ) as account_rank
  from public.game9k_submissions s
  where char_length(btrim(s.studio_name)) between 1 and 100
),
named as (
  -- Same rule as the migration: profiles are unique on lower(btrim(name)), so
  -- the earliest claimant of a shared label keeps it and later accounts are
  -- left without a profile until they create one themselves.
  select
    o.*,
    row_number() over (
      partition by lower(o.label)
      order by o.created_at, o.id
    ) as name_rank,
    count(*) over (partition by lower(o.label)) as name_claimants
  from ordered o
  where o.account_rank = 1
),
activity as (
  select
    studio_user_id,
    count(*) as games,
    min(created_at) as first_submission
  from public.game9k_submissions
  group by studio_user_id
)
select
  (select to_regclass('public.game9k_studios') is null) as backfill_not_yet_applied,
  a.studio_user_id as account,
  a.games,
  a.first_submission,
  n.label as proposed_name,
  case
    when n.label is null then 'skipped: every label is blank or too long'
    when n.name_rank > 1 then 'skipped: name already claimed'
    else 'draft profile created'
  end as outcome,
  case
    when n.label is null then 'their games keep the current label; add a profile by hand'
    when n.name_rank > 1 then 'an earlier account kept this name; this one creates a profile when it visits'
    when n.name_claimants > 1 then format('keeps the name against %s other accounts using it', n.name_claimants - 1)
    else 'draft: needs admin approval before it can publish again'
  end as note
from activity a
left join named n on n.studio_user_id = a.studio_user_id
order by a.first_submission, a.studio_user_id;
