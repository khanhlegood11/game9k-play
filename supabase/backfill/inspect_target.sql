-- Read-only inspection of the target Supabase project, before applying the
-- studio directory migration. Nothing here writes: every statement is a
-- select over catalogs or over public.game9k_* tables.
--
-- Run the sections in order in the Supabase SQL editor. A section that fails
-- with "relation does not exist" is itself the answer: the earlier migrations
-- are not applied yet, so stop there and apply them first.
--
-- Section 4 is the backfill preview: the part that decides whether applying
-- 20261212000000_studio_directory.sql is safe.

-- >>> section 1: which migrations this project has recorded
select
  version,
  name,
  -- The repository file this row corresponds to, matched by name because this
  -- project records Supabase-assigned versions (e.g. 20261209130839).
  case
    when name ilike '%studio_directory%' then '20261212000000_studio_directory.sql'
    when name ilike '%funding_interest_close_fence%' then '20261211000000_funding_interest_close_fence.sql'
    when name ilike '%close_funding_round%' then '20261210000000_close_funding_round.sql'
    when name ilike '%funding_proposals%' then '20261209000000_funding_proposals.sql'
    when name ilike '%distinct_approval_notes%' then '20261208000000_distinct_approval_notes.sql'
    when name ilike '%reconcile_submission%' then '20261207000003_reconcile_submission.sql'
    when name ilike '%publication_observations%' then '20261207000002_publication_observations.sql'
    when name ilike '%history_reason_updates%' then '20261207000001_history_reason_updates.sql'
    when name ilike '%submission_history%' then '20261207000000_submission_history.sql'
    when name ilike '%pr_review%' then '20261206000002_pr_review.sql'
    when name ilike '%rpc_revoke_anon%' then '20261206000001_rpc_revoke_anon.sql'
    when name ilike '%submission_pr%' then '20261206000000_submission_pr.sql'
    when name ilike '%studio%' then '20261205000000_studio.sql'
  end as repository_file
from supabase_migrations.schema_migrations
order by version;

-- >>> section 2: which studio objects exist right now
select
  to_regclass('public.game9k_studios') is not null as studios_table,
  to_regclass('public.game9k_submissions') is not null as submissions_table,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'game9k_submissions'
      and column_name = 'studio_id'
  ) as submissions_have_studio_id,
  to_regprocedure('public.game9k_create_studio(text,text,text)') is not null as create_rpc,
  to_regprocedure('public.game9k_submit_studio_review()') is not null as submit_rpc,
  to_regprocedure('public.game9k_review_studio(uuid,uuid,text,text)') is not null as review_rpc,
  to_regprocedure('public.game9k_bypass_studio_gate(boolean)') is not null as bypass_rpc;

-- >>> section 3: how many accounts and labels the backfill will look at
select
  count(*) as submissions,
  count(distinct studio_user_id) as accounts,
  count(distinct lower(btrim(studio_name))) as distinct_names,
  count(*) filter (where char_length(btrim(studio_name)) between 1 and 100) as usable_labels
from public.game9k_submissions;

-- >>> section 4: what the backfill would create (run before applying)
with ordered as (
  select
    s.studio_user_id,
    btrim(s.studio_name) as label,
    s.created_at,
    s.id,
    row_number() over (
      partition by s.studio_user_id order by s.created_at, s.id
    ) as account_rank
  from public.game9k_submissions s
  where char_length(btrim(s.studio_name)) between 1 and 100
),
named as (
  select
    o.*,
    row_number() over (
      partition by lower(o.label) order by o.created_at, o.id
    ) as name_rank,
    count(*) over (partition by lower(o.label)) as name_claimants
  from ordered o
  where o.account_rank = 1
),
activity as (
  select studio_user_id, count(*) as games, min(created_at) as first_submission
  from public.game9k_submissions group by studio_user_id
)
select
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

-- >>> section 5: after applying, how many profiles exist per status
select
  status,
  count(*) as studios
from public.game9k_studios
group by status
order by status;

-- >>> section 6: after applying, how many submissions are still unattached
select
  count(*) as submissions,
  count(*) filter (where studio_id is null) as without_profile
from public.game9k_submissions;
