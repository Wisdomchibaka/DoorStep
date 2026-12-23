begin;

create table if not exists public.shop_reviews (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_id,buyer_id)
);

create index if not exists shop_reviews_shop_created_idx
  on public.shop_reviews(shop_id,created_at desc);

alter table public.shop_reviews enable row level security;
revoke all on table public.shop_reviews from public,anon,authenticated;
grant all on table public.shop_reviews to service_role;
grant select(shop_id,buyer_id,rating,comment,created_at,updated_at)
  on public.shop_reviews to authenticated;

drop policy if exists doorstep_shop_review_read_own on public.shop_reviews;
create policy doorstep_shop_review_read_own on public.shop_reviews
  for select to authenticated using (buyer_id=(select auth.uid()));

create or replace function public.submit_shop_review(p_shop uuid,p_rating smallint,p_comment text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid:=(select auth.uid()); rid uuid;
begin
  if u is null then raise exception 'Authentication required'; end if;
  if exists(select 1 from public.shops where id=p_shop and owner_id=u) then
    raise exception 'Shop owners cannot review their own shop';
  end if;
  if not exists(
    select 1 from public.orders
    where shop_id=p_shop and buyer_id=u and status='received'
  ) then
    raise exception 'Only customers with a received order may review this shop';
  end if;

  insert into public.shop_reviews(shop_id,buyer_id,rating,comment)
    values(p_shop,u,p_rating,coalesce(p_comment,''))
    on conflict(shop_id,buyer_id) do update
      set rating=excluded.rating,comment=excluded.comment,updated_at=now()
    returning id into rid;
  return rid;
end $$;
revoke all on function public.submit_shop_review(uuid,smallint,text) from public,anon;
grant execute on function public.submit_shop_review(uuid,smallint,text) to authenticated;

create or replace function doorstep_private.guard_shop_review_contact_text()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if doorstep_private.contains_contact_details(new.comment) then
    raise exception using
      errcode='23514',
      message='Shop reviews cannot contain phone numbers, email addresses, or external contact links.';
  end if;
  return new;
end $$;

revoke all on function doorstep_private.guard_shop_review_contact_text() from public,anon,authenticated;
drop trigger if exists guard_shop_review_contact_text on public.shop_reviews;
create trigger guard_shop_review_contact_text before insert or update of comment
  on public.shop_reviews for each row execute function doorstep_private.guard_shop_review_contact_text();

create or replace view public.shop_reviews_public with (security_barrier=true) as
  select r.id,r.shop_id,r.rating,doorstep_private.public_text(r.comment) as comment,r.created_at
  from public.shop_reviews r
  join doorstep_private.shop_public_directory d on d.id=r.shop_id;
revoke all on public.shop_reviews_public from public,anon,authenticated;
grant select on public.shop_reviews_public to anon,authenticated;

create or replace view public.shop_review_summary with (security_barrier=true) as
  select r.shop_id,round(avg(r.rating)::numeric,2) as average_rating,count(*)::integer as review_count
  from public.shop_reviews r
  join doorstep_private.shop_public_directory d on d.id=r.shop_id
  group by r.shop_id;
revoke all on public.shop_review_summary from public,anon,authenticated;
grant select on public.shop_review_summary to anon,authenticated;

commit;
