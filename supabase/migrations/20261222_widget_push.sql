-- A push only invalidates the widget's timeline. Its scoped feed still
-- checks current consent and the relationship before returning any picture.
create or replace function public.widget_gift_push_targets(p_gift uuid)
returns table(token text, environment text)
language sql stable security definer set search_path='' as $$
  select distinct i.push_token, i.push_environment
    from public.widget_gifts g
    join public.widget_installations i on i.user_id = g.recipient_id
    join public.profile_private pp on pp.user_id = g.recipient_id
    where g.id = p_gift and pp.accept_widget_gifts and i.push_token is not null
      and i.push_environment in ('production', 'sandbox')
      and public.widget_gift_pair_ok_for(g.recipient_id, g.sender_id, g.via, g.plan_id)
$$;
revoke all on function public.widget_gift_push_targets(uuid) from public, anon, authenticated;
grant execute on function public.widget_gift_push_targets(uuid) to service_role;

create or replace function public.wake_gift_widget() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  worker_secret text;
begin
  if exists(select 1 from public.widget_installations i where i.user_id=new.recipient_id and i.push_token is not null) then
    select s.decrypted_secret into strict worker_secret from vault.decrypted_secrets s where s.name='crushdot_dm_worker';
    perform net.http_post(
      url:='https://hvcmuxvymnabrcyycskg.supabase.co/functions/v1/dispatch-notifications',
      headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',worker_secret),
      body:=jsonb_build_object('type','widget_gift','gift',new.id), timeout_milliseconds:=30000);
  end if;
  return new;
exception when others then
  -- Keep the gift even if pg_net is unavailable. WidgetKit also polls its
  -- timeline and resolves the same latest authorized gift on its next reload.
  raise warning 'Widget push enqueue failed (%)', SQLSTATE;
  return new;
end $$;
revoke all on function public.wake_gift_widget() from public, anon, authenticated;
create trigger wake_recipient_widget after insert on public.widget_gifts
  for each row execute function public.wake_gift_widget();
