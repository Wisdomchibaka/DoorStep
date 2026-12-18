-- Index every referencing FK unless an existing non-partial index already covers its leading columns.
do $$ declare r record; cols text; begin
 for r in select c.oid,c.conname,c.conrelid,c.conkey,cl.relname
 from pg_catalog.pg_constraint c join pg_catalog.pg_class cl on cl.oid=c.conrelid
 join pg_catalog.pg_namespace n on n.oid=cl.relnamespace
 where c.contype='f' and n.nspname='public'
 loop
  if not exists(select 1 from pg_catalog.pg_index i where i.indrelid=r.conrelid
   and i.indisvalid and i.indpred is null and i.indnkeyatts>=cardinality(r.conkey)
   and array(select k from unnest(i.indkey::smallint[]) with ordinality x(k,n)
     where n<=cardinality(r.conkey) order by n)=r.conkey) then
   select string_agg(quote_ident(a.attname),',' order by x.n) into cols
   from unnest(r.conkey) with ordinality x(k,n)
   join pg_catalog.pg_attribute a on a.attrelid=r.conrelid and a.attnum=x.k;
   execute format('create index if not exists %I on public.%I (%s)',
    'fkidx_'||substr(md5(r.relname||r.conname),1,20),r.relname,cols);
  end if;
 end loop;
end $$;
create index if not exists products_shop_category_idx on public.products(shop_id,category_id,status);
create index if not exists promotions_active_idx on public.promotions(shop_id,product_id,ends_at) where is_active;
create index if not exists product_reviews_product_idx on public.product_reviews(product_id) where not is_hidden;
do $$ declare ext_schema text; begin
 select n.nspname into strict ext_schema from pg_catalog.pg_extension e
 join pg_catalog.pg_namespace n on n.oid=e.extnamespace where e.extname='pg_trgm';
 execute format('create index if not exists products_title_trgm_idx on public.products using gin(title %I.gin_trgm_ops)',ext_schema);
end $$;
create index if not exists listings_browse_idx on public.listings(status,vehicle_type,origin_rank,departure_at);
create index if not exists requests_browse_idx on public.requests(status,request_type,needed_at);
create index if not exists orders_buyer_created_idx on public.orders(buyer_id,created_at desc);
create index if not exists orders_shop_created_idx on public.orders(shop_id,created_at desc);
create index if not exists notifications_user_created_idx on public.notifications(user_id,created_at desc);
create index if not exists payments_entitlement_idx on public.payments(user_id,purpose,target_profile_id,expires_at) where status='paid';
create index if not exists jobs_listing_status_idx on public.jobs(listing_id,status);

-- Start from deny-by-default, including Supabase projects with permissive default grants.
do $$ declare t text; begin
 foreach t in array array['profiles','shops','shop_staff','categories','products','product_photos',
 'product_variants','promotions','product_reviews','follows','saved_items','cart_items','orders','order_items','shipments',
 'shipment_events','vehicles','listings','requests','jobs','reviews','payments','notifications','app_settings']
 loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public, anon, authenticated',t);
  execute format('grant all on table public.%I to service_role',t);
 end loop;
end $$;

-- Drop only the policies managed by this migration when rerunning it.
do $$ declare p record; begin
 for p in select schemaname,tablename,policyname from pg_catalog.pg_policies
 where schemaname='public' and policyname like 'doorstep_%'
 loop execute format('drop policy %I on %I.%I',p.policyname,p.schemaname,p.tablename); end loop;
end $$;

grant select on public.shops,public.categories,public.products,public.product_photos,public.product_variants,
 public.vehicles,public.listings,public.requests,public.reviews,public.product_reviews,
 public.promotions,public.app_settings to anon,authenticated;
create policy doorstep_shops_read on public.shops for select to anon,authenticated using(true);
create policy doorstep_categories_read on public.categories for select to anon,authenticated using(true);
create policy doorstep_products_read on public.products for select to anon,authenticated using(status='active');
create policy doorstep_photos_read on public.product_photos for select to anon,authenticated
 using(exists(select 1 from public.products p where p.id=product_id and p.status='active'));
create policy doorstep_variants_read on public.product_variants for select to anon,authenticated
 using(exists(select 1 from public.products p where p.id=product_id and p.status='active'));
create policy doorstep_listings_read on public.listings for select to anon,authenticated
 using(status='active' and (listing_mode='standing_rank' or departure_at>now()));
create policy doorstep_vehicles_read on public.vehicles for select to anon,authenticated
 using(exists(select 1 from public.listings l where l.vehicle_id=vehicles.id and l.status='active'
 and (l.listing_mode='standing_rank' or l.departure_at>now())));
create policy doorstep_requests_read on public.requests for select to anon,authenticated using(status='open');
create policy doorstep_reviews_read on public.reviews for select to anon,authenticated using(not is_hidden);
create policy doorstep_product_reviews_read on public.product_reviews for select to anon,authenticated
 using(not is_hidden and exists(select 1 from public.products p where p.id=product_id and p.status='active'));
create policy doorstep_promotions_read on public.promotions for select to anon,authenticated
 using(is_active and starts_at<=now() and ends_at>now());
create policy doorstep_settings_read on public.app_settings for select to anon,authenticated using(true);

-- Owners manage catalog content; protected columns are absent from client grants.
grant select on public.profiles,public.shop_staff,public.follows,public.saved_items,public.cart_items,
 public.orders,public.order_items,public.shipments,public.shipment_events,public.jobs,public.payments,
 public.notifications to authenticated;
grant update(full_name,avatar_url,home_area) on public.profiles to authenticated;
create policy doorstep_profile_read on public.profiles for select to authenticated
 using(id=(select auth.uid()) or (select doorstep_private.is_admin()));
create policy doorstep_profile_update on public.profiles for update to authenticated
 using(id=(select auth.uid())) with check(id=(select auth.uid()));
grant insert(owner_id,name,slug,story,logo_url,cover_url,location),
 update(name,slug,story,logo_url,cover_url,location),delete on public.shops to authenticated;
create policy doorstep_shop_insert on public.shops for insert to authenticated with check(owner_id=(select auth.uid()));
create policy doorstep_shop_update on public.shops for update to authenticated
 using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy doorstep_shop_delete on public.shops for delete to authenticated using(owner_id=(select auth.uid()));
grant insert(shop_id,user_id),delete on public.shop_staff to authenticated;
create policy doorstep_staff_read on public.shop_staff for select to authenticated
 using(user_id=(select auth.uid()) or doorstep_private.owns_shop(shop_id));
create policy doorstep_staff_insert on public.shop_staff for insert to authenticated with check(doorstep_private.owns_shop(shop_id));
create policy doorstep_staff_delete on public.shop_staff for delete to authenticated using(doorstep_private.owns_shop(shop_id));
grant insert(shop_id,name,sort_order),update(name,sort_order),delete on public.categories to authenticated;
create policy doorstep_category_write on public.categories for all to authenticated
 using(doorstep_private.owns_shop(shop_id)) with check(doorstep_private.owns_shop(shop_id));
grant insert(shop_id,category_id,title,description,price_mwk,stock,status),
 update(category_id,title,description,price_mwk,stock,status),delete on public.products to authenticated;
create policy doorstep_product_owner on public.products for all to authenticated
 using(doorstep_private.owns_shop(shop_id)) with check(doorstep_private.owns_shop(shop_id));
grant insert(product_id,url,sort_order),update(url,sort_order),delete on public.product_photos to authenticated;
create policy doorstep_photo_owner on public.product_photos for all to authenticated
 using(doorstep_private.owns_product(product_id)) with check(doorstep_private.owns_product(product_id));
grant insert(product_id,label,price_mwk,stock),update(label,price_mwk,stock),delete on public.product_variants to authenticated;
create policy doorstep_variant_owner on public.product_variants for all to authenticated
 using(doorstep_private.owns_product(product_id)) with check(doorstep_private.owns_product(product_id));
grant insert(shop_id,product_id,title,discount_pct,starts_at,ends_at,is_active),
 update(product_id,title,discount_pct,starts_at,ends_at,is_active),delete on public.promotions to authenticated;
create policy doorstep_promotion_owner on public.promotions for all to authenticated
 using(doorstep_private.owns_shop(shop_id)) with check(doorstep_private.owns_shop(shop_id));
grant insert(user_id,shop_id),delete on public.follows to authenticated;
create policy doorstep_follow_own on public.follows for all to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
grant insert(user_id,product_id),delete on public.saved_items to authenticated;
create policy doorstep_saved_own on public.saved_items for all to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
grant insert(user_id,product_id,variant_id,qty),update(qty),delete on public.cart_items to authenticated;
create policy doorstep_cart_own on public.cart_items for all to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

-- Financial and workflow records have no direct client write grants.
create policy doorstep_order_read on public.orders for select to authenticated using(doorstep_private.order_access(id));
create policy doorstep_order_items_read on public.order_items for select to authenticated
 using(doorstep_private.order_access(order_id));
create policy doorstep_shipment_read on public.shipments for select to authenticated
 using(doorstep_private.order_access(order_id));
create policy doorstep_event_read on public.shipment_events for select to authenticated
 using(doorstep_private.shipment_access(shipment_id));
create policy doorstep_job_read on public.jobs for select to authenticated
 using(customer_id=(select auth.uid()) or driver_id=(select auth.uid()) or (select doorstep_private.is_admin()));
create policy doorstep_payment_read on public.payments for select to authenticated
 using(user_id=(select auth.uid()) or (select doorstep_private.is_admin()));
create policy doorstep_notification_read on public.notifications for select to authenticated using(user_id=(select auth.uid()));
grant update(read_at) on public.notifications to authenticated;
create policy doorstep_notification_update on public.notifications for update to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
grant insert(owner_id,vehicle_type,plate,photo_url,capacity,capacity_note),
 update(plate,photo_url,capacity,capacity_note),delete on public.vehicles to authenticated;
create policy doorstep_vehicle_owner on public.vehicles for all to authenticated
 using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
grant insert(vehicle_id,vehicle_type,listing_mode,origin_rank,destination,departure_at,price_mwk,is_negotiable,status),
 update(listing_mode,origin_rank,destination,departure_at,price_mwk,is_negotiable,status),delete on public.listings to authenticated;
create policy doorstep_listing_owner on public.listings for all to authenticated
 using(doorstep_private.owns_vehicle(vehicle_id)) with check(doorstep_private.owns_vehicle(vehicle_id));
grant insert(user_id,request_type,origin,destination,needed_at,details,offer_price_mwk),
 update(request_type,origin,destination,needed_at,details,offer_price_mwk,status),delete on public.requests to authenticated;
create policy doorstep_request_insert on public.requests for insert to authenticated with check(user_id=(select auth.uid()) and status='open');
create policy doorstep_request_update on public.requests for update to authenticated
 using(user_id=(select auth.uid()) and status='open') with check(user_id=(select auth.uid()) and status in ('open','cancelled'));
create policy doorstep_request_delete on public.requests for delete to authenticated using(user_id=(select auth.uid()) and status='open');
create policy doorstep_request_own_read on public.requests for select to authenticated using(user_id=(select auth.uid()));
