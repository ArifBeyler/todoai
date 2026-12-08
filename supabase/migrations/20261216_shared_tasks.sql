-- Shared tasks between two accepted friends, and the shared frame they earn.
-- Client: src/together/sharedTasks.ts.
--
-- A sender proposes a task to one friend; the recipient accepts or declines.
-- After acceptance each side marks only its own completion. The first moment
-- both sides are done, the server freezes a frame spec
--   { sender: Avatar, recipient: Avatar, title: text }
-- from the two profiles. Clients render it offline (sender first, recipient
-- second, on both devices); no image service is involved. The spec, both
-- completion flags and the task fields never change after that, even if a
-- profile avatar later does.
--
-- Clients have no table privileges. Every RPC re-checks the live relationship
-- (real accounts, both adults, accepted and not hidden by safety, not blocked,
-- same review cohort) through direct_message_edge(), so a task sent earlier
-- disappears and freezes if the friendship ends or a block appears.
--
-- Errors (matched by sharedTaskError() in the client):
--   not_allowed          not a participant / relationship no longer eligible /
--                        frame already frozen
--   not_pending          answering a task that was already answered otherwise
--   not_accepted         completing a task that is not accepted
--   invalid_shared_task  bad input; invalid_request_id: id reused with other data
--   invalid_answer       null boolean; rate_limited: > 30 sends per 24 h
--
-- Lock order: per-sender send lock → social_pair_lock → friendships row →
-- shared_tasks row. Safety actions take social_pair_lock first too.

create table public.shared_tasks (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  -- Client-generated idempotency key, unique per sender.
  request_id uuid not null,
  title text not null
    check (char_length(title) between 1 and 80 and title ~ '[^[:space:]]' and title !~ '[[:cntrl:]]'),
  starts_at timestamptz not null check (isfinite(starts_at)),
  duration_minutes integer not null check (duration_minutes between 5 and 1440),
  place text
    check (place is null or (char_length(place) between 1 and 80
                             and place ~ '[^[:space:]]' and place !~ '[[:cntrl:]]')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  sender_done_at timestamptz,
  recipient_done_at timestamptz,
  frame_spec jsonb,
  unique (sender_id, request_id),
  check (sender_id <> recipient_id),
  check ((status = 'accepted') = (accepted_at is not null)),
  check (status = 'accepted' or (sender_done_at is null and recipient_done_at is null)),
  check (frame_spec is null or (
    sender_done_at is not null and recipient_done_at is not null
    and jsonb_typeof(frame_spec) = 'object'
    and frame_spec ?& array['sender', 'recipient', 'title']))
);
create index shared_tasks_sender on public.shared_tasks (sender_id, created_at desc);
create index shared_tasks_recipient on public.shared_tasks (recipient_id, created_at desc);

alter table public.shared_tasks enable row level security;
revoke all on public.shared_tasks from public, anon, authenticated;
-- No policies: reads go through list_shared_tasks(), writes through the RPCs.

-- Defense in depth; only the RPCs below write.
--   pending → accepted | declined; task fields fixed at insert;
--   frame_spec and both completion flags frozen once frame_spec is set.
create function public.shared_tasks_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' or new.accepted_at is not null or new.sender_done_at is not null
       or new.recipient_done_at is not null or new.frame_spec is not null then
      raise exception 'invalid_shared_task';
    end if;
    return new;
  end if;
  if (new.id, new.sender_id, new.recipient_id, new.request_id, new.title, new.starts_at,
      new.duration_minutes, new.place, new.created_at)
     is distinct from
     (old.id, old.sender_id, old.recipient_id, old.request_id, old.title, old.starts_at,
      old.duration_minutes, old.place, old.created_at) then
    raise exception 'shared_task_immutable';
  end if;
  if new.status <> old.status
     and not (old.status = 'pending' and new.status in ('accepted', 'declined')) then
    raise exception 'invalid_shared_task_transition';
  end if;
  if old.accepted_at is not null and new.accepted_at is distinct from old.accepted_at then
    raise exception 'shared_task_immutable';
  end if;
  if old.frame_spec is not null
     and (new.frame_spec, new.sender_done_at, new.recipient_done_at)
         is distinct from (old.frame_spec, old.sender_done_at, old.recipient_done_at) then
    raise exception 'frame_locked';
  end if;
  return new;
end $$;
revoke all on function public.shared_tasks_guard() from public, anon, authenticated;

create trigger shared_tasks_guard before insert or update on public.shared_tasks
  for each row execute function public.shared_tasks_guard();

-- ── Helpers (server-internal) ─────────────────────────────────────────────
-- Canonical avatar for a frame: the sanitized {hair, skin, shirt} the map
-- already exposes, or the app's defaultAvatar (src/pixel/scene.ts) when the
-- profile has none.
create function public.shared_task_avatar(a jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(public.nearby_avatar(a),
    jsonb_build_object('hair', 5454145, 'skin', 14460035, 'shirt', 5860263))
$$;

-- Locks and returns a task the caller takes part in, after re-checking the
-- live relationship. Anything else is 'not_allowed' (no existence probing).
create function public.shared_task_lock(p_id uuid) returns public.shared_tasks
language plpgsql set search_path = '' as $$
declare
  me uuid := auth.uid();
  peer uuid;
  task public.shared_tasks%rowtype;
begin
  select case when s.sender_id = me then s.recipient_id else s.sender_id end into peer
    from public.shared_tasks s
    where s.id = p_id and me in (s.sender_id, s.recipient_id);
  if peer is null then raise exception 'not_allowed'; end if;
  perform public.social_pair_lock(me, peer);
  perform 1 from public.friendships f
    where f.id = public.direct_message_edge(peer) and f.status = 'accepted'
      and not f.hidden_by_safety
    for update;
  if not found then raise exception 'not_allowed'; end if;
  select * into task from public.shared_tasks s where s.id = p_id for update;
  if not found then raise exception 'not_allowed'; end if;
  return task;
end $$;

revoke all on function public.shared_task_avatar(jsonb), public.shared_task_lock(uuid)
  from public, anon, authenticated;

-- ── send_shared_task ──────────────────────────────────────────────────────
-- Idempotent per (sender, request_id): a retry with the same normalized
-- payload returns the original id; a different payload is rejected.
-- At most 30 new tasks per sender per 24 hours.
create function public.send_shared_task(p_request_id uuid, p_peer uuid, p_title text,
  p_starts_at timestamptz, p_duration integer, p_place text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  norm_title text := btrim(regexp_replace(coalesce(p_title, ''), '[[:space:]]+', ' ', 'g'));
  norm_place text := nullif(btrim(regexp_replace(coalesce(p_place, ''), '[[:space:]]+', ' ', 'g')), '');
  edge uuid;
  task public.shared_tasks%rowtype;
  new_id uuid;
begin
  if me is null or p_peer is null or p_peer = me then raise exception 'not_allowed'; end if;
  if p_request_id is null or p_starts_at is null or not isfinite(p_starts_at)
     or p_duration is null or p_duration not between 5 and 1440
     or char_length(norm_title) not between 1 and 80 or norm_title ~ '[[:cntrl:]]'
     or (norm_place is not null and (char_length(norm_place) > 80 or norm_place ~ '[[:cntrl:]]'))
  then raise exception 'invalid_shared_task'; end if;

  -- Serializes this sender's request ids and rate limit.
  perform pg_advisory_xact_lock(hashtextextended('dayframe.shared_task_send:' || me::text, 0));
  perform public.social_pair_lock(me, p_peer);
  select f.id into edge from public.friendships f
    where f.id = public.direct_message_edge(p_peer) and f.status = 'accepted'
      and not f.hidden_by_safety
    for update;
  if edge is null then raise exception 'not_allowed'; end if;

  select * into task from public.shared_tasks s
    where s.sender_id = me and s.request_id = p_request_id;
  if found then
    if task.recipient_id <> p_peer or task.title <> norm_title or task.starts_at <> p_starts_at
       or task.duration_minutes <> p_duration or task.place is distinct from norm_place then
      raise exception 'invalid_request_id';
    end if;
    return task.id;
  end if;

  -- Only new tasks need a plausible time; a retry above stays valid later.
  if p_starts_at < now() - interval '1 day' or p_starts_at > now() + interval '366 days' then
    raise exception 'invalid_shared_task';
  end if;
  if (select count(*) from public.shared_tasks s
        where s.sender_id = me and s.created_at > now() - interval '1 day') >= 30 then
    raise exception 'rate_limited';
  end if;

  insert into public.shared_tasks
    (sender_id, recipient_id, request_id, title, starts_at, duration_minutes, place)
    values (me, p_peer, p_request_id, norm_title, p_starts_at, p_duration, norm_place)
    returning id into new_id;
  return new_id;
end $$;

-- ── respond_shared_task ───────────────────────────────────────────────────
-- Recipient only. Repeating the same answer is a no-op.
create function public.respond_shared_task(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  task public.shared_tasks%rowtype;
  next_status text := case when p_accept then 'accepted' else 'declined' end;
begin
  if p_accept is null then raise exception 'invalid_answer'; end if;
  task := public.shared_task_lock(p_id);
  if task.recipient_id <> me then raise exception 'not_allowed'; end if;
  if task.status = next_status then return; end if;
  if task.status <> 'pending' then raise exception 'not_pending'; end if;
  update public.shared_tasks s
    set status = next_status, accepted_at = case when p_accept then now() end
    where s.id = task.id;
end $$;

-- ── set_shared_task_done ──────────────────────────────────────────────────
-- Sets or clears only the caller's own completion on an accepted task. The
-- first time both are set, the frame spec is frozen from the current
-- profiles; after that the flags are fixed (the same value is a no-op).
create function public.set_shared_task_done(p_id uuid, p_done boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  task public.shared_tasks%rowtype;
  mine timestamptz;
begin
  if p_done is null then raise exception 'invalid_answer'; end if;
  task := public.shared_task_lock(p_id);
  if task.status <> 'accepted' then raise exception 'not_accepted'; end if;
  mine := case when task.sender_id = me then task.sender_done_at else task.recipient_done_at end;
  if (mine is not null) = p_done then return; end if;
  if task.frame_spec is not null then raise exception 'not_allowed'; end if;

  if task.sender_id = me then
    update public.shared_tasks s set sender_done_at = case when p_done then now() end
      where s.id = task.id returning * into task;
  else
    update public.shared_tasks s set recipient_done_at = case when p_done then now() end
      where s.id = task.id returning * into task;
  end if;

  if task.sender_done_at is not null and task.recipient_done_at is not null then
    update public.shared_tasks s set frame_spec = jsonb_build_object(
        'sender', public.shared_task_avatar(
          (select p.avatar from public.profiles p where p.id = task.sender_id)),
        'recipient', public.shared_task_avatar(
          (select p.avatar from public.profiles p where p.id = task.recipient_id)),
        'title', task.title)
      where s.id = task.id and s.frame_spec is null;
  end if;
end $$;

-- ── list_shared_tasks ─────────────────────────────────────────────────────
-- The caller's tasks with currently eligible peers only. Peer name and
-- avatar come from the live profile; frame_spec is the frozen copy.
create function public.list_shared_tasks()
returns table(id uuid, sender_id uuid, recipient_id uuid, title text, starts_at timestamptz,
  duration_minutes integer, place text, status text, created_at timestamptz,
  accepted_at timestamptz, sender_done_at timestamptz, recipient_done_at timestamptz,
  frame_spec jsonb, peer_name text, peer_avatar jsonb)
language sql stable security definer set search_path = '' as $$
  select s.id, s.sender_id, s.recipient_id, s.title, s.starts_at, s.duration_minutes, s.place,
    s.status, s.created_at, s.accepted_at, s.sender_done_at, s.recipient_done_at, s.frame_spec,
    left(btrim(p.display_name), 40), public.nearby_avatar(p.avatar)
  from public.shared_tasks s
  join public.profiles p on p.id = case
    when s.sender_id = (select auth.uid()) then s.recipient_id else s.sender_id end
  where (select auth.uid()) in (s.sender_id, s.recipient_id)
    and public.direct_message_edge(p.id) is not null
  order by s.starts_at, s.created_at, s.id
$$;

revoke all on function
  public.send_shared_task(uuid, uuid, text, timestamptz, integer, text),
  public.respond_shared_task(uuid, boolean),
  public.set_shared_task_done(uuid, boolean),
  public.list_shared_tasks()
  from public, anon;
grant execute on function
  public.send_shared_task(uuid, uuid, text, timestamptz, integer, text),
  public.respond_shared_task(uuid, boolean),
  public.set_shared_task_done(uuid, boolean),
  public.list_shared_tasks()
  to authenticated;
