-- Private text conversations belong to a friendship. Every RPC checks the
-- current relationship, both accounts, and the caller's authenticated session.
create table public.direct_messages (
  position bigint generated always as identity primary key,
  id uuid not null default gen_random_uuid() unique,
  friendship_id uuid not null references public.friendships(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null,
  body text not null check (char_length(body) between 1 and 2000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default clock_timestamp(),
  unique(sender_id, client_id)
);
create index direct_messages_by_thread on public.direct_messages(friendship_id, position desc);
alter table public.direct_messages enable row level security;
revoke all on public.direct_messages from public, anon, authenticated;
revoke all on sequence public.direct_messages_position_seq from public, anon, authenticated;

create function public.direct_message_account_ok(account_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select public.nearby_account_ok(account_id) and public.nearby_adult(account_id)
$$;

create function public.direct_message_edge(other uuid) returns uuid
language sql stable security definer set search_path='' as $$
  select f.id from public.friendships f
  where (select auth.uid()) is not null and other is not null and other <> (select auth.uid())
    and least(f.requester_id,f.addressee_id)=least((select auth.uid()),other)
    and greatest(f.requester_id,f.addressee_id)=greatest((select auth.uid()),other)
    and f.status='accepted' and not f.hidden_by_safety
    and (select public.is_real_account())
    and (select public.direct_message_account_ok(auth.uid()))
    and public.direct_message_account_ok(other)
    and not public.nearby_blocked((select auth.uid()),other)
$$;
revoke all on function public.direct_message_account_ok(uuid), public.direct_message_edge(uuid)
 from public, anon, authenticated;

-- A nonce belongs to one sender, one thread and one normalized message. A
-- retry after a committed send returns the original server id and timestamp.
create function public.send_direct_message(other uuid, client_id uuid, body text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  thread_id uuid;
  normalized text;
  message public.direct_messages%rowtype;
begin
  if me is null or other is null or me=other then raise exception 'unavailable'; end if;
  -- 08 uses this lock for blocks and map requests. The row lock also orders
  -- messages with legacy unfriend(), which only locks the friendship row.
  perform public.social_pair_lock(me,other);
  select f.id into thread_id from public.friendships f
    where f.id=public.direct_message_edge(other) and f.status='accepted' and not f.hidden_by_safety
    for update;
  if thread_id is null then raise exception 'unavailable'; end if;

  normalized := regexp_replace(body,'^[[:space:]]+|[[:space:]]+$','','g');
  if client_id is null or normalized is null or char_length(normalized) not between 1 and 2000
  then raise exception 'invalid_message'; end if;

  insert into public.direct_messages(friendship_id,sender_id,client_id,body)
    values(thread_id,me,send_direct_message.client_id,normalized)
    on conflict do nothing returning * into message;
  if not found then
    select m.* into message from public.direct_messages m
    where m.sender_id=me and m.client_id=send_direct_message.client_id;
    if not found or message.friendship_id<>thread_id or message.body<>normalized
    then raise exception 'client_id_conflict'; end if;
  end if;
  return jsonb_build_object('id',message.id,'sender_id',message.sender_id,
    'body',message.body,'created_at',message.created_at);
end $$;

-- The server's insertion order is stable even with identical timestamps.
-- Cursors are exclusive and must belong to the requested thread.
create function public.read_direct_messages(other uuid, before_id uuid default null, page_size int default 40)
returns table(id uuid, sender_id uuid, body text, created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare
  thread_id uuid := public.direct_message_edge(other);
  cursor_position bigint;
begin
  if thread_id is null then raise exception 'unavailable'; end if;
  if before_id is not null then
    select m.position into cursor_position from public.direct_messages m
    where m.id=before_id and m.friendship_id=thread_id;
    if cursor_position is null then raise exception 'invalid_cursor'; end if;
  end if;
  return query select m.id,m.sender_id,m.body,m.created_at from public.direct_messages m
  where m.friendship_id=thread_id and (cursor_position is null or m.position<cursor_position)
  order by m.position desc limit least(greatest(coalesce(page_size,40),1),100);
end $$;

create function public.list_message_threads()
returns table(other_id uuid,display_name text,avatar jsonb,last_id uuid,last_body text,
  last_sender_id uuid,last_created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select p.id,p.display_name,public.nearby_avatar(p.avatar),
    last_message.id,last_message.body,last_message.sender_id,last_message.created_at
  from public.friendships f
  join public.profiles p on p.id=case when f.requester_id=(select auth.uid())
    then f.addressee_id else f.requester_id end
  cross join lateral (
    select m.position,m.id,m.body,m.sender_id,m.created_at
    from public.direct_messages m where m.friendship_id=f.id
    order by m.position desc limit 1
  ) last_message
  where (select auth.uid()) in (f.requester_id,f.addressee_id)
    and f.status='accepted' and not f.hidden_by_safety
    and (select public.is_real_account()) and (select public.direct_message_account_ok(auth.uid()))
    and public.direct_message_account_ok(p.id) and not public.nearby_blocked((select auth.uid()),p.id)
  order by last_message.position desc
$$;

create function public.nearby_chat_peer(person_key uuid) returns uuid
language plpgsql stable security definer set search_path='' as $$
declare
  peer uuid := public.own_nearby_target(person_key);
begin
  if peer is null or public.direct_message_edge(peer) is null then raise exception 'unavailable'; end if;
  return peer;
end $$;

revoke all on function public.send_direct_message(uuid,uuid,text),
 public.read_direct_messages(uuid,uuid,int),public.list_message_threads(),public.nearby_chat_peer(uuid)
 from public,anon;
grant execute on function public.send_direct_message(uuid,uuid,text),
 public.read_direct_messages(uuid,uuid,int),public.list_message_threads(),public.nearby_chat_peer(uuid)
 to authenticated;
