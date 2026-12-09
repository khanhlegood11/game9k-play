-- Serialize interest insertion against closing its round, without changing the
-- existing client API or granting new write privileges. The existing RLS check
-- still authorizes the caller and the unique constraint still prevents repeats.
create function public.game9k_fence_funding_interest_insert()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.game9k_funding_rounds where id=new.round_id and status='open' for update;
 if not found then raise exception 'Round unavailable'; end if;
 return new;
end $$;
revoke all on function public.game9k_fence_funding_interest_insert() from public,anon,authenticated;
create trigger game9k_fence_funding_interest_before_insert
 before insert on public.game9k_funding_interest
 for each row execute function public.game9k_fence_funding_interest_insert();
