-- A PR may be closed on GitHub before the database sync succeeds. On retry,
-- preserve a subsequently supplied reason even when the status was already closed.
create or replace function public.game9k_log_submission_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status
     or (new.status in ('rejected', 'pr_closed') and new.rejection_reason is distinct from old.rejection_reason) then
    insert into public.game9k_submission_history (submission_id, event_type, status, note, actor_id)
    values (new.id, 'status', new.status,
      case when new.status in ('rejected', 'pr_closed') then new.rejection_reason else null end,
      auth.uid());
  end if;
  return new;
end $$;
revoke all on function public.game9k_log_submission_status() from public, anon, authenticated;
