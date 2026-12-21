-- Add the three active DoorStep services while preserving existing marketplace data.

-- Repair public and owner shop access. Public discovery remains masked through
-- shop_storefront and shop_public_directory; owners get a role-protected base view.
revoke all on public.shops from public, anon, authenticated;
grant select(id,owner_id,name,slug,story,tagline,logo_url,cover_url,location,shop_type,status,
  is_pinned,pinned_until,created_at,updated_at,published_at)
  on public.shops to anon,authenticated;
grant select(id,owner_id,name,slug,story,tagline,logo_url,cover_url,location,shop_type,status,
  approval_status,reviewed_at,reviewed_by,phone,whatsapp,email,show_phone,show_whatsapp,
  show_email,sourcing_note,is_pinned,pinned_until,created_at,updated_at,published_at)
  on public.shops to authenticated;

drop policy if exists doorstep_shops_owner_read on public.shops;
create policy doorstep_shops_owner_read on public.shops
  for select to authenticated
  using (owner_id=(select auth.uid()) or (select doorstep_private.is_admin()));

drop policy if exists doorstep_shops_admin_read on public.shops;
create policy doorstep_shops_admin_read on public.shops
  for select to authenticated
  using ((select doorstep_private.is_admin()));

-- Ride requests may include an optional proposed fare and passenger count.
alter table public.requests
  add column if not exists passengers integer not null default 1 check (passengers between 1 and 20),
  add column if not exists proposed_price_mwk bigint check (proposed_price_mwk is null or proposed_price_mwk > 0),
  add column if not exists accepted_offer_id uuid;

create table if not exists public.ride_offers (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  provider_id uuid not null references public.profiles(id),
  vehicle_id uuid not null,
  vehicle_type public.vehicle_type not null,
  amount_mwk bigint not null check (amount_mwk > 0),
  parent_offer_id uuid references public.ride_offers(id),
  status text not null default 'proposed'
    check (status in ('proposed','countered','accepted','rejected','cancelled','expired')),
  message text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id,vehicle_type) references public.vehicles(id,vehicle_type)
);

create table if not exists public.ride_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  sender_id uuid not null references public.profiles(id),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

alter table public.ride_offers enable row level security;
alter table public.ride_messages enable row level security;

drop policy if exists ride_offers_participant_read on public.ride_offers;
create policy ride_offers_participant_read on public.ride_offers
  for select to authenticated
  using (
    provider_id=(select auth.uid())
    or exists(select 1 from public.requests r where r.id=request_id and r.user_id=(select auth.uid()))
    or (select doorstep_private.is_admin())
  );

drop policy if exists ride_offers_provider_insert on public.ride_offers;
create policy ride_offers_provider_insert on public.ride_offers
  for insert to authenticated
  with check (
    provider_id=(select auth.uid())
    and exists(select 1 from public.vehicles v where v.id=vehicle_id and v.owner_id=(select auth.uid()))
    and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_verified)
  );

drop policy if exists ride_offers_participant_update on public.ride_offers;
create policy ride_offers_participant_update on public.ride_offers
  for update to authenticated
  using (
    provider_id=(select auth.uid())
    or exists(select 1 from public.requests r where r.id=request_id and r.user_id=(select auth.uid()))
  );

drop policy if exists ride_messages_participant_read on public.ride_messages;
create policy ride_messages_participant_read on public.ride_messages
  for select to authenticated
  using (
    sender_id=(select auth.uid())
    or exists(select 1 from public.requests r where r.id=request_id and r.user_id=(select auth.uid()))
    or exists(select 1 from public.ride_offers o where o.request_id=ride_messages.request_id and o.provider_id=(select auth.uid()))
  );

drop policy if exists ride_messages_participant_insert on public.ride_messages;
create policy ride_messages_participant_insert on public.ride_messages
  for insert to authenticated
  with check (
    sender_id=(select auth.uid())
    and (
      exists(select 1 from public.requests r where r.id=request_id and r.user_id=(select auth.uid()))
      or exists(select 1 from public.ride_offers o where o.request_id=ride_messages.request_id and o.provider_id=(select auth.uid()))
    )
  );

revoke all on public.ride_offers,public.ride_messages from public,anon;
grant select,insert,update on public.ride_offers to authenticated;
grant select,insert on public.ride_messages to authenticated;

create or replace function public.offer_ride(
  p_request uuid,p_vehicle uuid,p_amount bigint,p_message text default ''
) returns uuid language plpgsql security definer set search_path='' as $$
declare r public.requests%rowtype; v public.vehicles%rowtype; o_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  if p_amount<=0 then raise exception 'Offer must be greater than zero'; end if;
  select * into r from public.requests where id=p_request for update;
  if not found or r.status<> 'open' then raise exception 'Ride request is no longer open'; end if;
  select * into v from public.vehicles where id=p_vehicle;
  if not found or v.owner_id<>(select auth.uid()) then raise exception 'Select your own vehicle'; end if;
  if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_verified) then
    raise exception 'Transport provider approval is required';
  end if;
  insert into public.ride_offers(request_id,provider_id,vehicle_id,vehicle_type,amount_mwk,message)
  values(p_request,(select auth.uid()),p_vehicle,v.vehicle_type,p_amount,btrim(p_message))
  returning id into o_id;
  return o_id;
end $$;
revoke all on function public.offer_ride(uuid,uuid,bigint,text) from public,anon;
grant execute on function public.offer_ride(uuid,uuid,bigint,text) to authenticated;

create or replace function public.accept_ride_offer(p_offer uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare o public.ride_offers%rowtype; r public.requests%rowtype; job_id uuid;
begin
  select * into o from public.ride_offers where id=p_offer for update;
  if not found then raise exception 'Offer not found'; end if;
  select * into r from public.requests where id=o.request_id for update;
  if r.user_id<>(select auth.uid()) then raise exception 'Only the customer can accept'; end if;
  if r.status<> 'open' then raise exception 'Ride request is no longer open'; end if;
  update public.ride_offers set status='accepted',updated_at=now() where id=o.id;
  update public.ride_offers set status='rejected',updated_at=now()
  where request_id=o.request_id and id<>o.id and status in ('proposed','countered');
  update public.requests set status='accepted',accepted_offer_id=o.id,updated_at=now() where id=o.request_id;
  insert into public.jobs(customer_id,driver_id,vehicle_id,vehicle_type,request_id,price_mwk,status)
  values(r.user_id,o.provider_id,o.vehicle_id,o.vehicle_type,o.request_id,o.amount_mwk,'accepted')
  returning id into job_id;
  return job_id;
end $$;
revoke all on function public.accept_ride_offer(uuid) from public,anon;
grant execute on function public.accept_ride_offer(uuid) to authenticated;

create or replace function public.counter_ride_offer(
  p_offer uuid,p_amount bigint,p_message text default ''
) returns uuid language plpgsql security definer set search_path='' as $$
declare o public.ride_offers%rowtype; r public.requests%rowtype; u uuid:= (select auth.uid()); new_id uuid;
begin
  if u is null then raise exception 'Authentication required'; end if;
  if p_amount<=0 then raise exception 'Counteroffer must be greater than zero'; end if;
  select * into o from public.ride_offers where id=p_offer for update;
  if not found then raise exception 'Offer not found'; end if;
  select * into r from public.requests where id=o.request_id for update;
  if r.status<> 'open' then raise exception 'Ride request is no longer open'; end if;
  if u<>r.user_id and u<>o.provider_id then raise exception 'Not authorised to counter this offer'; end if;
  update public.ride_offers set status='countered',updated_at=now() where id=o.id;
  insert into public.ride_offers(request_id,provider_id,vehicle_id,vehicle_type,amount_mwk,parent_offer_id,status,message)
  values(o.request_id,o.provider_id,o.vehicle_id,o.vehicle_type,p_amount,o.id,'countered',btrim(p_message))
  returning id into new_id;
  return new_id;
end $$;
revoke all on function public.counter_ride_offer(uuid,bigint,text) from public,anon;
grant execute on function public.counter_ride_offer(uuid,bigint,text) to authenticated;

-- Official fulfilment roles and assignments.
create table if not exists public.doorstep_staff (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null check (role in ('fulfilment_manager','collector','packaging','delivery_driver','administrator')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.fulfilment_tasks (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null default 'order_placed'
    check (status in ('order_placed','shop_confirmed','preparing','ready_for_collection','collector_assigned',
      'collected','verification_in_progress','packaging','ready_for_dispatch','driver_assigned',
      'out_for_delivery','delivered','cancelled','issue_reported')),
  collector_id uuid references public.profiles(id),
  packaging_id uuid references public.profiles(id),
  driver_id uuid references public.profiles(id),
  issue_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(order_id)
);

create table if not exists public.fulfilment_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.fulfilment_tasks(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  status text not null,
  note text,
  created_at timestamptz not null default now()
);

alter table public.doorstep_staff enable row level security;
alter table public.fulfilment_tasks enable row level security;
alter table public.fulfilment_events enable row level security;

drop policy if exists doorstep_staff_admin_read on public.doorstep_staff;
create policy doorstep_staff_admin_read on public.doorstep_staff
  for select to authenticated
  using (user_id=(select auth.uid()) or (select doorstep_private.is_admin()));

drop policy if exists fulfilment_task_read on public.fulfilment_tasks;
create policy fulfilment_task_read on public.fulfilment_tasks
  for select to authenticated
  using (
    exists(select 1 from public.orders o where o.id=order_id and doorstep_private.order_access(o.id))
    or collector_id=(select auth.uid()) or packaging_id=(select auth.uid()) or driver_id=(select auth.uid())
    or exists(select 1 from public.doorstep_staff s where s.user_id=(select auth.uid()) and s.active
      and s.role in ('fulfilment_manager','administrator'))
  );

drop policy if exists fulfilment_event_read on public.fulfilment_events;
create policy fulfilment_event_read on public.fulfilment_events
  for select to authenticated
  using (exists(select 1 from public.fulfilment_tasks t where t.id=task_id
    and (collector_id=(select auth.uid()) or packaging_id=(select auth.uid()) or driver_id=(select auth.uid())
      or exists(select 1 from public.doorstep_staff s where s.user_id=(select auth.uid()) and s.active))));

revoke all on public.doorstep_staff,public.fulfilment_tasks,public.fulfilment_events
  from public,anon;
grant select on public.doorstep_staff,public.fulfilment_tasks,public.fulfilment_events to authenticated;

create or replace function public.update_fulfilment_status(
  p_order uuid,p_status text,p_note text default null
) returns void language plpgsql security definer set search_path='' as $$
declare t public.fulfilment_tasks%rowtype; u uuid:= (select auth.uid()); allowed boolean;
begin
  if u is null then raise exception 'Authentication required'; end if;
  select * into t from public.fulfilment_tasks where order_id=p_order for update;
  if not found then
    insert into public.fulfilment_tasks(order_id,status) values(p_order,'order_placed') returning * into t;
  end if;
  allowed := exists(select 1 from public.doorstep_staff s where s.user_id=u and s.active
    and s.role in ('fulfilment_manager','administrator'))
    or (t.collector_id=u and p_status in ('collected','verification_in_progress','issue_reported'))
    or (t.packaging_id=u and p_status in ('packaging','ready_for_dispatch','issue_reported'))
    or (t.driver_id=u and p_status in ('out_for_delivery','delivered','issue_reported'));
  if not allowed then raise exception 'Not authorised for this fulfilment status'; end if;
  update public.fulfilment_tasks set status=p_status,issue_note=case when p_status='issue_reported' then btrim(p_note) else issue_note end,
    updated_at=now() where id=t.id;
  insert into public.fulfilment_events(task_id,actor_id,status,note) values(t.id,u,p_status,p_note);
end $$;
revoke all on function public.update_fulfilment_status(uuid,text,text) from public,anon;
grant execute on function public.update_fulfilment_status(uuid,text,text) to authenticated;

create or replace function public.assign_fulfilment(
  p_order uuid,p_role text,p_user uuid
) returns void language plpgsql security definer set search_path='' as $$
declare t public.fulfilment_tasks%rowtype; u uuid:= (select auth.uid());
begin
  if u is null then raise exception 'Authentication required'; end if;
  if not (exists(select 1 from public.doorstep_staff s where s.user_id=u and s.active
    and s.role in ('fulfilment_manager','administrator'))
    or (select doorstep_private.is_admin())) then
    raise exception 'Only fulfilment managers or administrators can assign staff';
  end if;
  if not exists(select 1 from public.doorstep_staff s where s.user_id=p_user and s.active
    and (p_role='collector' and s.role='collector'
      or p_role='packaging' and s.role='packaging'
      or p_role='delivery_driver' and s.role='delivery_driver')) then
    raise exception 'Staff member is not approved for that role';
  end if;
  select * into t from public.fulfilment_tasks where order_id=p_order for update;
  if not found then
    insert into public.fulfilment_tasks(order_id,status) values(p_order,'order_placed') returning * into t;
  end if;
  if p_role='collector' then
    update public.fulfilment_tasks set collector_id=p_user,status='collector_assigned',updated_at=now() where id=t.id;
  elsif p_role='packaging' then
    update public.fulfilment_tasks set packaging_id=p_user,status='packaging',updated_at=now() where id=t.id;
  elsif p_role='delivery_driver' then
    update public.fulfilment_tasks set driver_id=p_user,status='driver_assigned',updated_at=now() where id=t.id;
  else
    raise exception 'Invalid fulfilment role';
  end if;
  insert into public.fulfilment_events(task_id,actor_id,status,note)
  values(t.id,u,case p_role
    when 'collector' then 'collector_assigned'
    when 'packaging' then 'packaging'
    else 'driver_assigned' end,'Assigned '||p_role);
end $$;
revoke all on function public.assign_fulfilment(uuid,text,uuid) from public,anon;
grant execute on function public.assign_fulfilment(uuid,text,uuid) to authenticated;

create or replace function public.create_fulfilment_task()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.fulfilment_tasks(order_id,status)
  values(new.id,'order_placed')
  on conflict(order_id) do nothing;
  return new;
end $$;
revoke all on function public.create_fulfilment_task() from public,anon,authenticated;
drop trigger if exists create_fulfilment_task on public.orders;
create trigger create_fulfilment_task after insert on public.orders
  for each row execute function public.create_fulfilment_task();
