-- Run on a LOCAL seeded database as postgres. All changes are rolled back.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
do $$ begin
 if exists(select 1 from public.orders) then raise exception 'Unrelated user can read orders'; end if;
 begin
  update public.profiles set is_admin=true where id=(select auth.uid());
  raise exception using errcode='P9999',message='Self-promotion was allowed';
 exception when insufficient_privilege then null; end;
 begin
  update public.orders set subtotal_mwk=1;
  raise exception using errcode='P9999',message='Direct order edits were allowed';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
 if (select count(*) from public.orders)<>1 then raise exception 'Buyer cannot see own order'; end if;
 if exists(select 1 from public.profiles where id='10000000-0000-4000-8000-000000000004')
 then raise exception 'Private profile exposed'; end if;
 begin
  perform public.submit_review('53000000-0000-4000-8000-000000000001',5::smallint,'{}',null);
  raise exception using errcode='P9999',message='Incomplete job was reviewable';
 exception when sqlstate 'P0001' then null; end;
end $$;
reset role;
update public.app_settings set is_free_launch_mode=false where id=true;
set local role authenticated;
do $$ begin
 if public.contact_for('10000000-0000-4000-8000-000000000004') is not null
 then raise exception 'Unpaid contact exposed'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
 begin
  perform phone_whatsapp from public.profiles;
  raise exception using errcode='P9999',message='Anonymous private phone access allowed';
 exception when insufficient_privilege then null; end;
 begin
  perform phone_whatsapp from public.public_profiles;
  raise exception using errcode='P9999',message='Public view contains phone';
 exception when undefined_column then null; end;
end $$;
rollback;
