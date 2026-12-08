-- A membership is the notification; no duplicate writes or public participant list.
create function public.list_event_plan_notices()
returns table(plan_id uuid, title text, starts_at timestamptz, joined_at timestamptz,
  hosting boolean, other_name text)
language sql stable security definer set search_path='' as $$
  select visible.plan_id, visible.title, visible.starts_at, attendee.joined_at,
    visible.organizer_id=auth.uid(),
    case when visible.organizer_id=auth.uid() then visible.guest_name else visible.organizer_name end
  from public.list_event_plans() visible
  join public.event_plans plan on plan.id=visible.plan_id
  join public.event_attendees attendee on attendee.event_id=plan.event_id and attendee.user_id=plan.guest_id
  order by attendee.joined_at desc, visible.plan_id
  limit 50;
$$;
revoke all on function public.list_event_plan_notices() from public, anon, authenticated;
grant execute on function public.list_event_plan_notices() to authenticated;
