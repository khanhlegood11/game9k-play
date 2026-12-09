-- Preserve distinct approval notes, including notes by different admins, while
-- suppressing an exact retry by the same admin. Deployment requires review.
-- game9k_sync_submission_pr UPDATE locks the submission row for this whole
-- transaction, serializing all callers of this function on one submission.
drop index public.game9k_submission_history_approval_once;

create or replace function public.game9k_sync_submission_pr_with_note(submission_id uuid, pull_url text, new_status text, reason text default null, approval_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
  if approval_note is not null and (new_status <> 'pr_merged' or char_length(approval_note) > 1000) then raise exception 'Invalid approval note'; end if;
  -- The existing status synchronization validates the PR and retains the row
  -- lock until transaction end; subsequent history check/insert is serialized.
  perform public.game9k_sync_submission_pr(submission_id, pull_url, new_status, reason);
  if approval_note is not null and btrim(approval_note) <> '' and not exists (
    select 1 from public.game9k_submission_history h
    where h.submission_id = game9k_sync_submission_pr_with_note.submission_id
      and h.event_type = 'approval_note' and h.actor_id = auth.uid()
      and h.note = btrim(approval_note)
  ) then
    insert into public.game9k_submission_history (submission_id, event_type, status, note, actor_id)
    values (submission_id, 'approval_note', new_status, btrim(approval_note), auth.uid());
  end if;
end $$;
revoke all on function public.game9k_sync_submission_pr_with_note(uuid,text,text,text,text) from public, anon;
grant execute on function public.game9k_sync_submission_pr_with_note(uuid,text,text,text,text) to authenticated;
