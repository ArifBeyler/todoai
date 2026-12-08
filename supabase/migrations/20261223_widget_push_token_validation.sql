-- PostgreSQL limits numeric regex repetition bounds to 255. APNs tokens
-- are variable-length binary data, encoded as hex by the widget.
create or replace function public.widget_push_token_valid(t text)
returns boolean language sql immutable strict set search_path='' as $$
  select length(t) between 2 and 8192 and length(t) % 2 = 0 and t ~ '^[0-9a-f]+$'
$$;
revoke all on function public.widget_push_token_valid(text) from public, anon, authenticated;

alter table public.widget_installations drop constraint if exists widget_installations_push_token_check;
alter table public.widget_installations add constraint widget_installations_push_token_check
  check (public.widget_push_token_valid(push_token));

create or replace function public.set_widget_push_token(p_secret text, p_token text,
  p_environment text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  inst_id uuid;
begin
  if p_token is not null and (not public.widget_push_token_valid(p_token)
     or p_environment is null or p_environment not in ('sandbox', 'production')) then
    raise exception 'invalid_token';
  end if;
  select w.id into inst_id from public.widget_installations w
    where w.secret_hash = public.widget_secret_hash(p_secret)
    for update;
  if inst_id is null then return jsonb_build_object('status', 'revoked'); end if;
  -- One device token belongs to one (the newest) installation.
  if p_token is not null then
    update public.widget_installations w
      set push_token = null, push_environment = null, push_token_at = now()
      where w.push_token = p_token and w.id <> inst_id;
  end if;
  update public.widget_installations w
    set push_token = p_token,
        push_environment = case when p_token is null then null else p_environment end,
        push_token_at = now()
    where w.id = inst_id
      and (w.push_token is distinct from p_token
           or w.push_environment is distinct from (case when p_token is null then null else p_environment end));
  return jsonb_build_object('status', 'ok');
end $$;
