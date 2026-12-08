-- The legacy app and devices registered before language selection use Turkish.
alter table public.dm_push_devices add column app_language text not null default 'tr'
  check (app_language in ('tr', 'en'));

create function public.set_push_language(installation_id uuid, generation bigint, language_code text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_real_account();
begin
  if language_code is null or language_code not in ('tr','en') then raise exception 'invalid_language'; end if;
  update public.dm_push_devices d set app_language=language_code
    from public.dm_push_installations i
    where i.id=set_push_language.installation_id and i.generation=set_push_language.generation
      and d.installation_id=i.id and d.user_id=me;
end $$;
revoke all on function public.set_push_language(uuid,bigint,text) from public,anon;
grant execute on function public.set_push_language(uuid,bigint,text) to authenticated;

alter function public.prepare_dm_push(uuid,uuid) rename to prepare_authorized_push;
revoke all on function public.prepare_authorized_push(uuid,uuid) from service_role;
create function public.prepare_dm_push(job_id uuid,job_lease uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select public.prepare_authorized_push(job_id,job_lease) || jsonb_build_object('language',d.app_language)
  from public.dm_push_outbox j join public.dm_push_devices d on d.id=j.device_id
  where j.id=job_id and j.lease_id=job_lease and d.user_id=j.recipient_id
$$;
revoke all on function public.prepare_dm_push(uuid,uuid) from public,anon,authenticated;
grant execute on function public.prepare_dm_push(uuid,uuid) to service_role;
