-- Append-only Studio-visible review history. Existing records get a snapshot,
-- not an invented sequence of earlier decisions.
create table public.game9k_submission_history (
  id bigint generated always as identity primary key,
  submission_id uuid not null references public.game9k_submissions(id) on delete cascade,
  event_type text not null check (event_type in ('snapshot', 'status', 'approval_note')),
  status text not null,
  note text check (note is null or char_length(note) <= 1000),
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index game9k_submission_history_submission_time_idx on public.game9k_submission_history (submission_id, created_at, id);
create unique index game9k_submission_history_approval_once on public.game9k_submission_history (submission_id) where event_type = 'approval_note';
alter table public.game9k_submission_history enable row level security;
revoke all on public.game9k_submission_history from public, anon, authenticated;
grant select on public.game9k_submission_history to authenticated;
create policy submission_history_read on public.game9k_submission_history for select to authenticated
  using (exists (select 1 from public.game9k_submissions s where s.id = submission_id and (s.studio_user_id = auth.uid() or public.game9k_is_admin())));

create function public.game9k_log_submission_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.game9k_submission_history (submission_id, event_type, status, note, actor_id)
    values (new.id, 'status', new.status,
      case when new.status in ('rejected', 'pr_closed') then new.rejection_reason else null end,
      auth.uid());
  end if;
  return new;
end $$;
revoke all on function public.game9k_log_submission_status() from public, anon, authenticated;
create trigger game9k_submission_status_history after insert or update of status on public.game9k_submissions
for each row execute function public.game9k_log_submission_status();

insert into public.game9k_submission_history (submission_id, event_type, status, note, actor_id)
select id, 'snapshot', status, rejection_reason, reviewed_by from public.game9k_submissions;

-- Preserve the existing sync validation and record approval notes atomically.
-- An approval note is recorded once so a retry after partial failure is safe.
create function public.game9k_sync_submission_pr_with_note(submission_id uuid, pull_url text, new_status text, reason text default null, approval_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
  if approval_note is not null and (new_status <> 'pr_merged' or char_length(approval_note) > 1000) then raise exception 'Invalid approval note'; end if;
  perform public.game9k_sync_submission_pr(submission_id, pull_url, new_status, reason);
  if approval_note is not null and btrim(approval_note) <> '' then
    insert into public.game9k_submission_history (submission_id, event_type, status, note, actor_id)
    values (submission_id, 'approval_note', new_status, btrim(approval_note), auth.uid())
    on conflict do nothing;
  end if;
end $$;
revoke all on function public.game9k_sync_submission_pr_with_note(uuid,text,text,text,text) from public, anon;
grant execute on function public.game9k_sync_submission_pr_with_note(uuid,text,text,text,text) to authenticated;
