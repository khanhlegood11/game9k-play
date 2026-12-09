-- Closing retains the round and existing interest. It is not a payment action.
create function public.game9k_close_funding_round(p_round_id uuid,p_expected_admin_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or auth.uid() is distinct from p_expected_admin_id or not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
 update public.game9k_funding_rounds set status='closed' where id=p_round_id and status='open';
 if not found then raise exception 'Round unavailable'; end if;
end $$;
revoke all on function public.game9k_close_funding_round(uuid,uuid) from public,anon,authenticated;
grant execute on function public.game9k_close_funding_round(uuid,uuid) to authenticated;
