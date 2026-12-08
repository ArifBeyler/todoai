-- Keep the anonymous suggestion endpoint for installed versions. New cards
-- get a viewer-specific key rather than the suggested account's identifier.
create function public.crush_card_key(viewer uuid, peer uuid)
returns text language sql immutable strict set search_path = '' as $$
  select encode(sha256(convert_to(viewer::text || ':' || peer::text, 'UTF8')), 'hex')
$$;
revoke all on function public.crush_card_key(uuid,uuid) from public, anon, authenticated;

create function public.crush_request_cards()
returns table(card_key text, name text, years integer, avatar jsonb, reason text, choice integer)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.event_viewer();
begin
  return query select public.crush_card_key(me,r.peer),r.name,r.years,r.avatar,r.reason,r.choice
    from public.ranked_crushes(me) with ordinality r order by r.ordinality;
end $$;

create function public.request_crush(card_key text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.event_viewer();
  target uuid;
  result text;
begin
  select r.peer into target from public.ranked_crushes(me) r
    where public.crush_card_key(me,r.peer) = card_key;
  if target is null then
    -- A committed request disappears from the ranking. A retry after a lost
    -- response can still confirm this account's own outgoing pending request.
    if exists(select from public.pending_request_cards() p where p.requester_id=me
      and public.crush_card_key(me,p.addressee_id)=card_key) then return 'pending'; end if;
    raise exception 'unavailable';
  end if;
  perform public.social_pair_lock(me,target);
  if exists(select from public.pending_request_cards() p where p.requester_id=me
    and p.addressee_id=target) then return 'pending'; end if;
  if not exists(select from public.ranked_crushes(me) r where r.peer=target) then
    raise exception 'unavailable';
  end if;
  result := public.send_friend_request(target);
  -- Discovery-originated requests require the existing adult and account
  -- eligibility checks again when the recipient accepts.
  update public.friendships f set via_nearby=true
    where f.requester_id=me and f.addressee_id=target and f.status='pending';
  return result;
end $$;
revoke all on function public.crush_request_cards(), public.request_crush(text) from public, anon, authenticated;
grant execute on function public.crush_request_cards(), public.request_crush(text) to authenticated;
