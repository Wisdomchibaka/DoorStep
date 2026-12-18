-- Public projections contain only fields that may be exposed without a session.
-- Invoker views can read them without granting access to private profiles or jobs.
create table if not exists public.public_profile_cards (
 id uuid primary key references public.profiles(id) on delete cascade,
 full_name text not null, avatar_url text, home_area text, is_verified boolean not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.driver_rating_stats (
 driver_id uuid not null references public.profiles(id) on delete cascade,
 rating_group text not null check(rating_group in ('motorbike','car_truck')),
 average_rating numeric not null, review_count bigint not null check(review_count>0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(driver_id,rating_group)
);
alter table public.public_profile_cards enable row level security;
alter table public.driver_rating_stats enable row level security;
revoke all on public.public_profile_cards,public.driver_rating_stats from public,anon,authenticated;
grant select on public.public_profile_cards,public.driver_rating_stats to anon,authenticated;
grant all on public.public_profile_cards,public.driver_rating_stats to service_role;
drop policy if exists doorstep_public_cards_read on public.public_profile_cards;
create policy doorstep_public_cards_read on public.public_profile_cards for select to anon,authenticated using(true);
drop policy if exists doorstep_rating_stats_read on public.driver_rating_stats;
create policy doorstep_rating_stats_read on public.driver_rating_stats for select to anon,authenticated using(true);

create or replace function doorstep_private.sync_public_card() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 insert into public.public_profile_cards(id,full_name,avatar_url,home_area,is_verified)
 values(new.id,new.full_name,new.avatar_url,new.home_area,new.is_verified)
 on conflict(id) do update set full_name=excluded.full_name,avatar_url=excluded.avatar_url,
 home_area=excluded.home_area,is_verified=excluded.is_verified,updated_at=now();
 return new;
end $$;
drop trigger if exists sync_public_card on public.profiles;
create trigger sync_public_card after insert or update of full_name,avatar_url,home_area,is_verified
 on public.profiles for each row execute function doorstep_private.sync_public_card();
insert into public.public_profile_cards(id,full_name,avatar_url,home_area,is_verified)
select id,full_name,avatar_url,home_area,is_verified from public.profiles
on conflict(id) do update set full_name=excluded.full_name,avatar_url=excluded.avatar_url,
 home_area=excluded.home_area,is_verified=excluded.is_verified,updated_at=now();

create or replace function doorstep_private.refresh_driver_rating(p_driver uuid,p_group text)
returns void language plpgsql security definer set search_path = '' as $$
declare n bigint; avg_rating numeric;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_driver::text||':'||p_group,0));
 select count(*),round(avg(r.rating)::numeric,2) into n,avg_rating
 from public.reviews r join public.jobs j on j.id=r.job_id
 where j.driver_id=p_driver and j.status='completed' and not r.is_hidden
 and (case when j.vehicle_type='kabaza' then 'motorbike' else 'car_truck' end)=p_group;
 if n=0 then
  delete from public.driver_rating_stats where driver_id=p_driver and rating_group=p_group;
 else
  insert into public.driver_rating_stats(driver_id,rating_group,average_rating,review_count)
  values(p_driver,p_group,avg_rating,n)
  on conflict(driver_id,rating_group) do update set average_rating=excluded.average_rating,
   review_count=excluded.review_count,updated_at=now();
 end if;
end $$;
create or replace function doorstep_private.refresh_rating_for_job(p_job uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare d uuid; g text;
begin
 select driver_id,case when vehicle_type='kabaza' then 'motorbike' else 'car_truck' end
 into d,g from public.jobs where id=p_job;
 if found then perform doorstep_private.refresh_driver_rating(d,g); end if;
end $$;
create or replace function doorstep_private.on_review_rating_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 if tg_op='DELETE' then
  perform doorstep_private.refresh_rating_for_job(old.job_id); return old;
 end if;
 if tg_op='UPDATE' and old.job_id<>new.job_id then
  perform doorstep_private.refresh_rating_for_job(old.job_id);
 end if;
 perform doorstep_private.refresh_rating_for_job(new.job_id); return new;
end $$;
drop trigger if exists refresh_driver_rating on public.reviews;
create trigger refresh_driver_rating after insert or delete or update of rating,is_hidden,job_id
 on public.reviews for each row execute function doorstep_private.on_review_rating_change();
create or replace function doorstep_private.on_job_rating_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 if exists(select 1 from public.reviews where job_id=new.id) then
  perform doorstep_private.refresh_driver_rating(old.driver_id,
   case when old.vehicle_type='kabaza' then 'motorbike' else 'car_truck' end);
  perform doorstep_private.refresh_rating_for_job(new.id);
 end if;
 return new;
end $$;
drop trigger if exists refresh_job_rating on public.jobs;
create trigger refresh_job_rating after update of driver_id,vehicle_type,status on public.jobs
 for each row execute function doorstep_private.on_job_rating_change();
insert into public.driver_rating_stats(driver_id,rating_group,average_rating,review_count)
select j.driver_id,case when j.vehicle_type='kabaza' then 'motorbike' else 'car_truck' end,
 round(avg(r.rating)::numeric,2),count(*)
from public.reviews r join public.jobs j on j.id=r.job_id
where not r.is_hidden and j.status='completed'
group by j.driver_id,case when j.vehicle_type='kabaza' then 'motorbike' else 'car_truck' end
on conflict(driver_id,rating_group) do update set average_rating=excluded.average_rating,
 review_count=excluded.review_count,updated_at=now();
revoke all on function doorstep_private.sync_public_card(),
 doorstep_private.refresh_driver_rating(uuid,text),doorstep_private.refresh_rating_for_job(uuid),
 doorstep_private.on_review_rating_change(),doorstep_private.on_job_rating_change() from public,anon,authenticated;

create or replace view public.public_profiles with (security_invoker=true,security_barrier=true) as
 select id,full_name,avatar_url,home_area,is_verified from public.public_profile_cards;
create or replace view public.driver_rating_summary with (security_invoker=true,security_barrier=true) as
 select driver_id,rating_group,average_rating,review_count from public.driver_rating_stats;
grant select on public.public_profiles,public.driver_rating_summary to anon,authenticated;
