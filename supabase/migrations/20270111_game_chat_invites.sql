begin;
-- The message, invite metadata and room are committed together. Permission
-- checks and read receipts stay on the existing private-message path.
create table public.game_chat_invites (
 message_id uuid primary key references public.direct_messages(id) on delete cascade,
 sender uuid not null, recipient uuid not null,
 game text not null check(game in ('who','cups','odd','truth')),
 room_code text not null,
 unique(sender,recipient,game,room_code)
);
alter table public.game_chat_invites enable row level security;
revoke all on public.game_chat_invites from public,anon,authenticated;

create function public.send_game_chat_invite(other uuid, game_key text, nonce uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); room jsonb; c text; title text; mid uuid; previous public.game_chat_invites%rowtype;
begin
 if me is null or other is null or nonce is null then raise exception 'unavailable'; end if;
 perform public.social_pair_lock(me,other);
 if public.direct_message_edge(other) is null then raise exception 'unavailable'; end if;
 select i.* into previous from public.direct_messages m join public.game_chat_invites i on i.message_id=m.id
 where m.sender_id=me and m.client_id=nonce;
 if found then
  if previous.recipient<>other or previous.game<>game_key then raise exception 'client_id_conflict'; end if;
  return previous.message_id;
 end if;
 -- Simultaneous invitations between the same two friends share the first open room.
 select i.message_id into mid from public.game_chat_invites i
 cross join lateral public.game_chat_invite_states(other,array[i.message_id]) st
 where i.sender=other and i.recipient=me and i.game=game_key and st.state='open' limit 1;
 if found then return mid; end if;
 case game_key
 when 'who' then room:=public.who_game('create'); title:='Ben Kimim?';
 when 'cups' then room:=public.pong_series('create'); title:='Bardak Atışı';
 when 'odd' then room:=public.odd_game('create'); title:='Farklı Kelime';
 when 'truth' then room:=public.truth_game('create','',0,'deck32'); title:='Doğruluk mu Cesaret mi?';
 else raise exception 'invalid_game';
 end case;
 c:=room->>'code';
 if c is null then raise exception 'room_unavailable'; end if;
 select message_id into mid from public.game_chat_invites where sender=me and recipient=other and game=game_key and room_code=c;
 if found then return mid; end if;
 if room->>'phase'<>'waiting' or (game_key<>'odd' and coalesce((room->>'player')::int,(room->>'seat')::int)<>1)
 or (game_key='odd' and jsonb_array_length(room->'names')>=6) then raise exception 'already_in_room'; end if;
 if not public.mola_entry_allowed(me,'dm_room_invite',6) then raise exception 'room_rate_limit'; end if;
 mid:=(public.send_direct_message(other,nonce,title||E'\n'||'dayframe://games/join?game='||game_key||'&code='||c)->>'id')::uuid;
 insert into public.game_chat_invites values(mid,me,other,game_key,c);
 return mid;
end $$;

create function public.game_chat_invite_states(other uuid, message_ids uuid[])
returns table(message_id uuid, game text, code text, state text)
language sql stable security definer set search_path='' as $$
 with invites as (
  select i.* from public.direct_messages m join public.game_chat_invites i on i.message_id=m.id
  where m.friendship_id=public.direct_message_edge(other) and i.message_id=any(message_ids[1:80])
 ), rooms as (
  select i.*,r.phase,r.expires_at,array[r.host,r.guest] as members,2 as capacity from invites i left join public.who_rooms r on r.code=i.room_code where i.game='who'
  union all select i.*,r.phase,r.expires_at,array[r.host,r.guest],2 from invites i left join public.pong_series_rooms r on r.code=i.room_code where i.game='cups'
  union all select i.*,r.phase,r.expires_at,array[r.host,r.guest],2 from invites i left join public.truth_rooms r on r.code=i.room_code where i.game='truth'
  union all select i.*,r.phase,r.expires_at,r.members,6 from invites i left join public.odd_rooms r on r.code=i.room_code where i.game='odd'
 )
 select r.message_id,r.game,r.room_code,case
  when r.phase is null or r.expires_at<=now() or r.phase in ('closed','finished') or (r.game='odd' and r.phase='result') then 'ended'
  when auth.uid()=any(r.members) then 'member'
  when r.phase='waiting' and cardinality(array_remove(r.members,null))<r.capacity then 'open'
  else 'full' end from rooms r;
$$;
revoke all on function public.send_game_chat_invite(uuid,text,uuid),public.game_chat_invite_states(uuid,uuid[]) from public,anon;
grant execute on function public.send_game_chat_invite(uuid,text,uuid),public.game_chat_invite_states(uuid,uuid[]) to authenticated;
commit;
