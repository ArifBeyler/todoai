-- Include eligible friends before their first message. A null last_id denotes
-- a new conversation. Existing conversations still sort by latest message.
create or replace function public.list_message_threads()
returns table(other_id uuid,display_name text,avatar jsonb,last_id uuid,last_body text,
  last_sender_id uuid,last_created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select p.id,p.display_name,public.nearby_avatar(p.avatar),
    last_message.id,last_message.body,last_message.sender_id,last_message.created_at
  from public.friendships f
  join public.profiles p on p.id=case when f.requester_id=(select auth.uid())
    then f.addressee_id else f.requester_id end
  left join lateral (
    select m.position,m.id,m.body,m.sender_id,m.created_at
    from public.direct_messages m where m.friendship_id=f.id
    order by m.position desc limit 1
  ) last_message on true
  where (select auth.uid()) in (f.requester_id,f.addressee_id)
    and f.status='accepted' and not f.hidden_by_safety
    and (select public.is_real_account()) and (select public.direct_message_account_ok(auth.uid()))
    and public.direct_message_account_ok(p.id) and not public.nearby_blocked((select auth.uid()),p.id)
  order by last_message.position desc nulls last, lower(p.display_name), p.id
$$;
