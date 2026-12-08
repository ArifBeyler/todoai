-- Safety controls that were missing from the app surface:
--   * block / report straight from a Crush suggestion card,
--   * a list of the people you blocked and a way to unblock them,
--   * removing your own map story before its 24 hours are over.
-- Chat needs nothing new: a thread only exists between accepted friends, so
-- relationship_block / relationship_report (20261208) already cover it.
--
-- People are addressed by an opaque key (crush_card_key: a hash of viewer and
-- peer), never by user id, the same way Crush cards already work.

-- ── Crush card: block, or report and block ─────────────────────────────────
-- p_reason null = block only. A retry after a committed call succeeds quietly.
create function public.crush_card_safety(p_card_key text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.event_viewer();
  subject uuid;
begin
  if p_reason is not null and p_reason not in ('harassment','fake','underage','other')
  then raise exception 'invalid_reason'; end if;
  select r.peer into subject from public.ranked_crushes(me) r
    where public.crush_card_key(me, r.peer) = p_card_key;
  if subject is null then
    if exists(select from public.blocks b where b.blocker_id = me
      and public.crush_card_key(me, b.blocked_id) = p_card_key) then return; end if;
    raise exception 'unavailable';
  end if;
  perform public.social_pair_lock(me, subject);
  if p_reason is not null then
    insert into public.moderation_reports(reporter_id, target_id, reason)
      values(me, subject, p_reason) on conflict (reporter_id, target_id) do nothing;
  end if;
  insert into public.blocks(blocker_id, blocked_id) values(me, subject) on conflict do nothing;
end $$;

-- ── Blocked people ─────────────────────────────────────────────────────────
create function public.my_blocks()
returns table(block_key text, name text, avatar jsonb, blocked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select public.crush_card_key(b.blocker_id, b.blocked_id), left(btrim(p.display_name), 40)::text,
    public.nearby_avatar(p.avatar), b.created_at
  from public.blocks b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = (select auth.uid())
  order by b.created_at desc
$$;

-- Unblocking never restores a friendship. It only lets the two meet again;
-- the pair stays hidden while the other side still blocks, or while a report
-- exists between them.
create function public.unblock(p_block_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  subject uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select b.blocked_id into subject from public.blocks b
    where b.blocker_id = me and public.crush_card_key(me, b.blocked_id) = p_block_key;
  if subject is null then return; end if;
  perform public.social_pair_lock(me, subject);
  delete from public.blocks where blocker_id = me and blocked_id = subject;
  update public.friendships f set hidden_by_safety = false
    where least(f.requester_id, f.addressee_id) = least(me, subject)
      and greatest(f.requester_id, f.addressee_id) = greatest(me, subject)
      and f.hidden_by_safety
      and not public.nearby_blocked(me, subject)
      and not exists(select from public.moderation_reports mr where
        (mr.reporter_id = me and mr.target_id = subject) or (mr.reporter_id = subject and mr.target_id = me));
end $$;

-- ── Own map story ──────────────────────────────────────────────────────────
-- Same shape as an expired story: the picture goes, the day's post counter stays.
create function public.delete_map_story() returns void
language sql security definer set search_path = '' as $$
  update public.map_stories set image = '', caption = ''
    where user_id = (select auth.uid()) and image <> ''
$$;

revoke all on function public.crush_card_safety(text, text), public.my_blocks(),
  public.unblock(text), public.delete_map_story() from public, anon, authenticated;
grant execute on function public.crush_card_safety(text, text), public.my_blocks(),
  public.unblock(text), public.delete_map_story() to authenticated;
