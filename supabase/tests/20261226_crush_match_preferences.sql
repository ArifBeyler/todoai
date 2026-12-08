begin;
create temporary table qa_match(n int primary key, id uuid default gen_random_uuid());
insert into qa_match(n) values(1),(2),(3),(4),(5),(6),(7);
grant select on qa_match to authenticated;
insert into auth.users(id,aud,role,is_anonymous) select id,'authenticated','authenticated',false from qa_match;
insert into auth.identities(user_id,provider,provider_id,identity_data) select id,'apple',id::text,'{}' from qa_match;
update public.profile_private p set birth_date='1990-01-01',birth_year=1990 from qa_match q where p.user_id=q.id and q.n < 7;
update public.profiles p set display_name='Match QA '||q.n from qa_match q where p.id=q.id;
-- Simulate a previously opted-in legacy profile, not an implicit "everyone".
insert into public.crush_members select id from qa_match where n=5;
create function pg_temp.as_match_user(n int) returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub',id,'role','authenticated','is_anonymous',false)::text,true)
 from qa_match where qa_match.n=$1
$$;

set local role authenticated;
do $$ declare u record; k text; actual text[];
begin
  for u in select * from qa_match where n < 7 loop
    perform pg_temp.as_match_user(u.n);
    if public.crush_get_match_preferences() is not null then raise exception 'expected empty own prefs'; end if;
    foreach k in array array['cd-001','cd-021','cd-041','cd-101','cd-121','cd-141','cd-161','cd-181','cd-201','cd-221'] loop perform public.crush_save_answer(k,1); end loop;
    case u.n
      when 1 then perform public.crush_set_match_preferences('man',null,array['nonbinary','woman']);
      when 2 then perform public.crush_set_match_preferences('woman',null,array['man']);
      when 3 then perform public.crush_set_match_preferences('woman',null,array['nonbinary']);
      when 4 then perform public.crush_set_match_preferences('nonbinary',null,array['everyone']);
      when 5 then continue;
      when 6 then perform public.crush_set_match_preferences('self_described','My words',array['man']);
    end case;
    if exists(select from public.crush_suggestions()) then raise exception 'saved preference enabled visibility'; end if;
    perform public.crush_set_visibility(true);
  end loop;
  perform pg_temp.as_match_user(1);
  select array_agg(name order by name) into actual from public.crush_suggestions();
  if actual is distinct from array['Match QA 2','Match QA 4'] then raise exception 'wrong reciprocal or legacy handling: %',actual; end if;
  if public.crush_get_match_preferences()->>'description' is not null or
     public.crush_get_match_preferences()->>'gender' is distinct from 'man' then raise exception 'wrong owner data'; end if;

  perform public.crush_set_match_preferences('man',null,array['everyone']);
  if not exists(select from public.crush_suggestions() where name='Match QA 6') then raise exception 'everyone omitted self-description'; end if;
  perform pg_temp.as_match_user(6);
  if public.crush_get_match_preferences()->>'description' is distinct from 'My words' then raise exception 'own description not retained'; end if;
  perform public.crush_set_match_preferences('undisclosed',null,array['man']);
  if exists(select from public.crush_suggestions() where name <> 'Match QA 1') then raise exception 'wrong audience for undisclosed'; end if;
  if not exists(select from public.crush_suggestions() where name='Match QA 1') then raise exception 'everyone omitted undisclosed'; end if;

  perform pg_temp.as_match_user(5);
  if public.crush_get_match_preferences() is not null or exists(select from public.crush_suggestions())
     then raise exception 'legacy preferences inferred'; end if;
  begin
    perform public.crush_set_visibility(true);
    raise exception 'enabled without preferences';
  exception when raise_exception then if sqlerrm <> 'match_preferences_required' then raise; end if; end;
  perform pg_temp.as_match_user(1);
  begin
    perform public.crush_set_match_preferences('woman',null,array['everyone','man']);
    raise exception 'mixed everyone';
  exception when raise_exception then if sqlerrm <> 'invalid_match_preferences' then raise; end if; end;
  begin
    perform public.crush_set_match_preferences('self_described',' ',array['man']);
    raise exception 'blank self-description';
  exception when raise_exception then if sqlerrm <> 'invalid_match_preferences' then raise; end if; end;
  begin
    perform 1 from public.crush_match_preferences;
    raise exception 'raw preference access allowed';
  exception when insufficient_privilege then null; end;
  perform public.crush_set_match_preferences(null,null,null);
  if public.crush_get_match_preferences() is not null or (public.crush_my_preferences()->>'enabled')::boolean
     or exists(select from public.crush_suggestions()) then raise exception 'clear did not revoke'; end if;
  perform pg_temp.as_match_user(2);
  if exists(select from public.crush_suggestions() where name='Match QA 1') then raise exception 'cleared user suggested'; end if;

  -- The seventh profile has no DOB. The same guard rejects an underage DOB.
  perform pg_temp.as_match_user(7);
  begin
    perform public.crush_set_match_preferences('man',null,array['everyone']);
    raise exception 'unknown age saved';
  exception when raise_exception then if sqlerrm <> 'age_restricted' then raise; end if; end;
end $$;
reset role;
update public.profile_private p set birth_date=(current_date-interval '16 years')::date,
  birth_year=extract(year from current_date-interval '16 years')::smallint
  from qa_match q where q.n=7 and p.user_id=q.id;
set local role authenticated;
do $$ begin
  perform pg_temp.as_match_user(7);
  begin
    perform public.crush_get_match_preferences();
    raise exception 'minor accessed preferences';
  exception when raise_exception then if sqlerrm <> 'age_restricted' then raise; end if; end;
  begin
    perform public.crush_set_match_preferences('man',null,array['everyone']);
    raise exception 'minor saved preferences';
  exception when raise_exception then if sqlerrm <> 'age_restricted' then raise; end if; end;
end $$;
reset role;
select 'PASS: reciprocal ranked list, legacy and opt-out, private ownership, multiple audiences, editing, age gates' as verification;
rollback;
