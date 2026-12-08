-- Account deletion also clears the two places that keep player ids in arrays
-- (no foreign key, so the profile cascade cannot reach them). Everything else
-- hangs off auth.users / public.profiles with ON DELETE CASCADE.
--
-- A word-game room is closed for everyone when one member's account goes:
-- seats are array positions, so removing one id mid-game would shift them.
-- Rooms and rematch offers live two hours at most.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  delete from public.mola_rematches where proposer = me or me = any(accepted);
  delete from public.mola_rematches m using public.odd_rooms r
    where m.source_game = 'odd' and m.source_code = r.code and r.members @> array[me];
  delete from public.odd_rooms where members @> array[me];
  delete from auth.users where id = me;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
