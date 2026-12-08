-- Only server operators enroll Apple review accounts. Each account's auth UUID
-- stays private, and the two test slots cannot accidentally grow into a group.
create table public.app_review_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  slot smallint not null unique check (slot in (1, 2))
);
alter table public.app_review_accounts enable row level security;
revoke all on public.app_review_accounts from public, anon, authenticated;
grant select, insert, delete on public.app_review_accounts to service_role;

-- Discovery, invites, messaging, push preparation and relationship transitions
-- already consult this internal helper in both directions.
create or replace function public.nearby_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks
    where (blocker_id=a and blocked_id=b) or (blocker_id=b and blocked_id=a))
    or ((exists(select 1 from public.app_review_accounts where user_id=a)) <>
        (exists(select 1 from public.app_review_accounts where user_id=b)))
$$;

-- Include previously created edges and reveal tokens in the same boundary.
create or replace function public.can_view_social_edge(edge_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f where f.id = edge_id
    and auth.uid() in (f.requester_id, f.addressee_id) and not f.hidden_by_safety
    and public.is_adult(f.requester_id) and public.is_adult(f.addressee_id)
    and not public.nearby_blocked(f.requester_id, f.addressee_id))
$$;

create or replace function public.nearby_request_states() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(r.token,case when f.status='accepted' then 'accepted'
    when f.requester_id=r.viewer_id then 'outgoing' else 'incoming' end),'{}'::jsonb)
  from public.nearby_reveals r join public.friendships f
    on least(f.requester_id,f.addressee_id)=least(r.viewer_id,r.target_id)
      and greatest(f.requester_id,f.addressee_id)=greatest(r.viewer_id,r.target_id)
  where r.viewer_id=(select auth.uid()) and r.day=public.nearby_today()
    and f.status in ('pending','accepted') and not f.hidden_by_safety
    and public.is_adult(f.requester_id) and public.is_adult(f.addressee_id)
    and not public.nearby_blocked(f.requester_id, f.addressee_id)
    and (select public.nearby_viewer_state())='ok'
$$;

create or replace function public.pending_request_cards()
returns table(requester_id uuid,addressee_id uuid,display_name text,avatar jsonb)
language sql stable security definer set search_path='' as $$
  select f.requester_id,f.addressee_id,p.display_name,public.nearby_avatar(p.avatar)
  from public.friendships f join public.profiles p on p.id=case
    when f.requester_id=(select auth.uid()) then f.addressee_id else f.requester_id end
  where (select auth.uid()) in (f.requester_id,f.addressee_id)
    and f.status='pending' and not f.hidden_by_safety
    and public.is_adult(f.requester_id) and public.is_adult(f.addressee_id)
    and not public.nearby_blocked(f.requester_id, f.addressee_id)
    and (select public.is_real_account()) and (select public.nearby_account_ok(auth.uid()))
  order by f.created_at desc
$$;

